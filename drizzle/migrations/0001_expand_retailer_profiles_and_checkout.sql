ALTER TABLE public.profiles
  ADD COLUMN username text,
  ADD COLUMN display_name text,
  ADD COLUMN avatar_url text,
  ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format_check
  CHECK (username IS NULL OR username ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$'),
  ADD CONSTRAINT profiles_preferences_object_check
  CHECK (jsonb_typeof(preferences) = 'object');

CREATE UNIQUE INDEX profiles_username_casefold_idx
  ON public.profiles (lower(btrim(username)))
  WHERE username IS NOT NULL AND btrim(username) <> '';

GRANT UPDATE (business_name, resale_tax_id, store_type, business_phone, username, display_name, avatar_url, preferences)
  ON public.profiles TO authenticated;

ALTER TABLE public.orders
  ADD COLUMN payment_option text NOT NULL DEFAULT 'invoice';
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_option_check
  CHECK (payment_option IN ('invoice', 'net30', 'wire', 'card'));

ALTER TABLE public.orders DROP CONSTRAINT orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('submitted', 'confirmed', 'invoiced', 'picking', 'shipped', 'delivered', 'cancelled'));

CREATE OR REPLACE FUNCTION public.ensure_retail_account()
RETURNS TABLE(profile_id uuid, email text, business_name text, resale_tax_id text, store_type text, business_phone text, status text, is_admin boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_auth_user auth.users%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to open a retailer account';
  END IF;

  SELECT * INTO v_auth_user FROM auth.users WHERE id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Signed-in account was not found';
  END IF;

  INSERT INTO public.profiles (id, email, username, display_name, avatar_url, preferences, business_name, resale_tax_id, store_type, business_phone)
  VALUES (
    v_user_id,
    v_auth_user.email,
    NULLIF(v_auth_user.raw_user_meta_data ->> 'username', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'display_name', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'avatar_url', ''),
    CASE
      WHEN jsonb_typeof(v_auth_user.raw_user_meta_data -> 'preferences') = 'object'
        THEN v_auth_user.raw_user_meta_data -> 'preferences'
      ELSE '{}'::jsonb
    END,
    NULLIF(v_auth_user.raw_user_meta_data ->> 'business_name', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'resale_tax_id', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'store_type', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'business_phone', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    username = COALESCE(EXCLUDED.username, public.profiles.username),
    display_name = COALESCE(EXCLUDED.display_name, public.profiles.display_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    preferences = CASE WHEN EXCLUDED.preferences = '{}'::jsonb THEN public.profiles.preferences ELSE EXCLUDED.preferences END,
    business_name = COALESCE(EXCLUDED.business_name, public.profiles.business_name),
    resale_tax_id = COALESCE(EXCLUDED.resale_tax_id, public.profiles.resale_tax_id),
    store_type = COALESCE(EXCLUDED.store_type, public.profiles.store_type),
    business_phone = COALESCE(EXCLUDED.business_phone, public.profiles.business_phone);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'retailer'::public.wholesale_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  IF v_auth_user.email IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.store_admin_allowlist WHERE email = lower(v_auth_user.email)
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_user_id, 'admin'::public.wholesale_role)
    ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.profiles SET status = 'approved', updated_at = now() WHERE id = v_user_id;
  END IF;

  RETURN QUERY
  SELECT p.id, p.email, p.business_name, p.resale_tax_id, p.store_type, p.business_phone, p.status, public.is_store_admin()
  FROM public.profiles p WHERE p.id = v_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_retail_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_retail_account() TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_bulk_order(
  p_items jsonb,
  p_shipping_method text,
  p_payment_method text,
  p_delivery_address jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product public.products%ROWTYPE;
  v_product_id uuid;
  v_cases integer;
  v_case_price numeric(10,2);
  v_subtotal numeric(12,2) := 0;
  v_total_cases integer := 0;
  v_total_units integer := 0;
  v_total_pallets integer := 0;
  v_total_weight numeric(12,2) := 0;
  v_order_id uuid := gen_random_uuid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in before placing an order';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Order items must be a list';
  END IF;
  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one product to your order';
  END IF;
  IF jsonb_array_length(p_items) > 40 THEN
    RAISE EXCEPTION 'An order can contain up to 40 product lines';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS entry(value)
    GROUP BY entry.value ->> 'product_id' HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'A product can appear only once in an order';
  END IF;
  IF p_shipping_method IS NULL OR p_shipping_method NOT IN ('ltl_freight', 'ltl_liftgate') THEN
    RAISE EXCEPTION 'Choose a supported freight option';
  END IF;
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('invoice', 'net30', 'wire', 'card') THEN
    RAISE EXCEPTION 'Choose a supported payment option';
  END IF;
  IF NOT public.is_store_admin() AND NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_user_id AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'A verified retailer account is required to place an order';
  END IF;

  FOR v_item IN
    SELECT entry.value FROM jsonb_array_elements(p_items) AS entry(value)
    ORDER BY entry.value ->> 'product_id'
  LOOP
    BEGIN
      v_product_id := (v_item ->> 'product_id')::uuid;
      v_cases := (v_item ->> 'cases')::integer;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'A product or case quantity is invalid';
    END;
    IF v_product_id IS NULL OR v_cases IS NULL OR v_cases <= 0 THEN
      RAISE EXCEPTION 'Case quantities must be positive whole numbers';
    END IF;
    SELECT * INTO v_product FROM public.products WHERE id = v_product_id AND is_active FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product is no longer available';
    END IF;
    IF v_cases < v_product.min_cases THEN
      RAISE EXCEPTION 'The order is below a product minimum';
    END IF;
    IF v_cases > v_product.stock_cases THEN
      RAISE EXCEPTION 'A product does not have enough cases in stock';
    END IF;
    v_case_price := CASE
      WHEN v_cases >= 21 THEN v_product.price_21_plus
      WHEN v_cases >= 6 THEN v_product.price_6_20
      ELSE v_product.price_1_5
    END;
    v_subtotal := v_subtotal + (v_case_price * v_cases);
    v_total_cases := v_total_cases + v_cases;
    v_total_units := v_total_units + (v_cases * v_product.units_per_case);
    v_total_pallets := v_total_pallets + CEIL(v_cases::numeric / v_product.cases_per_pallet)::integer;
    v_total_weight := v_total_weight + (v_product.case_weight_kg * v_cases);
  END LOOP;

  IF v_total_cases = 0 OR v_subtotal < 500 THEN
    RAISE EXCEPTION 'The minimum merchandise order is $500';
  END IF;

  INSERT INTO public.orders (
    id, retailer_id, payment_method, payment_option, payment_status, shipping_method, delivery_address,
    subtotal, total_cases, total_units, total_pallets, total_weight_kg
  ) VALUES (
    v_order_id, v_user_id,
    CASE WHEN p_payment_method = 'card' THEN 'card' ELSE 'invoice' END,
    p_payment_method,
    CASE WHEN p_payment_method = 'card' THEN 'card_provider_pending' ELSE 'invoice_requested' END,
    p_shipping_method, COALESCE(p_delivery_address, '{}'::jsonb),
    v_subtotal, v_total_cases, v_total_units, v_total_pallets, v_total_weight
  );

  FOR v_item IN
    SELECT entry.value FROM jsonb_array_elements(p_items) AS entry(value)
    ORDER BY entry.value ->> 'product_id'
  LOOP
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_cases := (v_item ->> 'cases')::integer;
    SELECT * INTO v_product FROM public.products WHERE id = v_product_id AND is_active FOR UPDATE;
    UPDATE public.products SET stock_cases = stock_cases - v_cases, updated_at = now()
    WHERE id = v_product_id AND stock_cases >= v_cases;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product does not have enough cases in stock';
    END IF;
    v_case_price := CASE
      WHEN v_cases >= 21 THEN v_product.price_21_plus
      WHEN v_cases >= 6 THEN v_product.price_6_20
      ELSE v_product.price_1_5
    END;
    INSERT INTO public.order_items (order_id, product_id, quantity_cases, case_price, line_total)
    VALUES (v_order_id, v_product_id, v_cases, v_case_price, v_case_price * v_cases);
  END LOOP;

  RETURN v_order_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_bulk_order(jsonb, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_bulk_order(jsonb, text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_order_status(p_order_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_status text;
  v_line record;
BEGIN
  IF NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Only the store owner can update order status';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('submitted', 'confirmed', 'invoiced', 'picking', 'shipped', 'delivered', 'cancelled') THEN
    RAISE EXCEPTION 'Choose a valid order status';
  END IF;
  SELECT status INTO v_current_status FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF p_status = 'cancelled' AND v_current_status NOT IN ('submitted', 'confirmed') THEN
    RAISE EXCEPTION 'Only submitted or confirmed orders can be cancelled';
  END IF;
  IF p_status = 'cancelled' AND v_current_status <> 'cancelled' THEN
    FOR v_line IN SELECT product_id, quantity_cases FROM public.order_items WHERE order_id = p_order_id LOOP
      UPDATE public.products SET stock_cases = stock_cases + v_line.quantity_cases, updated_at = now()
      WHERE id = v_line.product_id;
    END LOOP;
  END IF;
  UPDATE public.orders SET status = p_status, updated_at = now() WHERE id = p_order_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_update_order_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid, text) TO authenticated;