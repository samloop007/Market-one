CREATE TYPE public.wholesale_role AS ENUM ('retailer', 'admin');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.wholesale_role NOT NULL DEFAULT 'retailer',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
GRANT USAGE ON TYPE public.wholesale_role TO authenticated;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_store_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'admin'::public.wholesale_role
  );
$$;
REVOKE ALL ON FUNCTION public.is_store_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_store_admin() TO anon, authenticated;
CREATE POLICY user_roles_select_self_or_admin ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_store_admin());

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  business_name text,
  resale_tax_id text,
  store_type text,
  business_phone text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (business_name, resale_tax_id, store_type, business_phone) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_self_or_admin ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_store_admin());
CREATE POLICY profiles_update_self_or_admin ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_store_admin()) WITH CHECK (id = auth.uid() OR public.is_store_admin());

CREATE TABLE public.store_admin_allowlist (
  email text PRIMARY KEY CHECK (email = lower(email)),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.store_admin_allowlist TO service_role;
ALTER TABLE public.store_admin_allowlist ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  image_key text NOT NULL,
  units_per_case integer NOT NULL CHECK (units_per_case > 0),
  cases_per_pallet integer NOT NULL CHECK (cases_per_pallet > 0),
  min_cases integer NOT NULL DEFAULT 1 CHECK (min_cases > 0),
  stock_cases integer NOT NULL DEFAULT 0 CHECK (stock_cases >= 0),
  case_weight_kg numeric(8,2) NOT NULL CHECK (case_weight_kg > 0),
  price_1_5 numeric(10,2) NOT NULL CHECK (price_1_5 > 0),
  price_6_20 numeric(10,2) NOT NULL CHECK (price_6_20 > 0),
  price_21_plus numeric(10,2) NOT NULL CHECK (price_21_plus > 0),
  suggested_retail numeric(10,2) NOT NULL CHECK (suggested_retail > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT UPDATE (stock_cases, price_1_5, price_6_20, price_21_plus, is_active) ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY products_read_active_or_admin ON public.products FOR SELECT TO anon, authenticated USING (is_active OR public.is_store_admin());
CREATE POLICY products_update_admin_only ON public.products FOR UPDATE TO authenticated USING (public.is_store_admin()) WITH CHECK (public.is_store_admin());
CREATE INDEX products_category_active_idx ON public.products(category, is_active);

CREATE TABLE public.carts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.carts TO authenticated;
GRANT INSERT (user_id, items) ON public.carts TO authenticated;
GRANT UPDATE (items, updated_at) ON public.carts TO authenticated;
GRANT ALL ON public.carts TO service_role;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
CREATE POLICY carts_select_own ON public.carts FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY carts_insert_own ON public.carts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY carts_update_own ON public.carts FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.sample_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'sent', 'declined')),
  message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.sample_requests TO authenticated;
GRANT UPDATE (status) ON public.sample_requests TO authenticated;
GRANT ALL ON public.sample_requests TO service_role;
ALTER TABLE public.sample_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY sample_requests_select_owner_or_admin ON public.sample_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_store_admin());
CREATE POLICY sample_requests_insert_owner ON public.sample_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY sample_requests_update_admin ON public.sample_requests FOR UPDATE TO authenticated USING (public.is_store_admin()) WITH CHECK (public.is_store_admin());
CREATE INDEX sample_requests_owner_created_idx ON public.sample_requests(user_id, created_at DESC);

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  retailer_id uuid NOT NULL REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled')),
  payment_method text NOT NULL CHECK (payment_method IN ('invoice', 'card')),
  payment_status text NOT NULL CHECK (payment_status IN ('invoice_requested', 'card_provider_pending', 'paid')),
  shipping_method text NOT NULL CHECK (shipping_method IN ('ltl_freight', 'ltl_liftgate')),
  freight_quote_status text NOT NULL DEFAULT 'requested' CHECK (freight_quote_status IN ('requested', 'quoted')),
  delivery_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  freight_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (freight_amount >= 0),
  total_cases integer NOT NULL CHECK (total_cases > 0),
  total_units integer NOT NULL CHECK (total_units > 0),
  total_pallets integer NOT NULL CHECK (total_pallets > 0),
  total_weight_kg numeric(12,2) NOT NULL CHECK (total_weight_kg > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY orders_select_owner_or_admin ON public.orders FOR SELECT TO authenticated USING (retailer_id = auth.uid() OR public.is_store_admin());
CREATE INDEX orders_owner_created_idx ON public.orders(retailer_id, created_at DESC);

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  quantity_cases integer NOT NULL CHECK (quantity_cases > 0),
  case_price numeric(10,2) NOT NULL CHECK (case_price > 0),
  line_total numeric(12,2) NOT NULL CHECK (line_total > 0)
);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY order_items_select_parent_owner_or_admin ON public.order_items FOR SELECT TO authenticated USING (
  public.is_store_admin() OR EXISTS (
    SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.retailer_id = auth.uid()
  )
);
CREATE INDEX order_items_order_id_idx ON public.order_items(order_id);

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

  INSERT INTO public.profiles (id, email, business_name, resale_tax_id, store_type, business_phone)
  VALUES (
    v_user_id,
    v_auth_user.email,
    NULLIF(v_auth_user.raw_user_meta_data ->> 'business_name', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'resale_tax_id', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'store_type', ''),
    NULLIF(v_auth_user.raw_user_meta_data ->> 'business_phone', '')
  )
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;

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
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('invoice', 'card') THEN
    RAISE EXCEPTION 'Choose invoice terms or card payment';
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
    id, retailer_id, payment_method, payment_status, shipping_method, delivery_address,
    subtotal, total_cases, total_units, total_pallets, total_weight_kg
  ) VALUES (
    v_order_id, v_user_id, p_payment_method,
    CASE WHEN p_payment_method = 'invoice' THEN 'invoice_requested' ELSE 'card_provider_pending' END,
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
  IF p_status IS NULL OR p_status NOT IN ('submitted', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled') THEN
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

CREATE OR REPLACE FUNCTION public.approve_retailer(p_profile_id uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Only the store owner can review retailer accounts';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('pending', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Choose a valid retailer status';
  END IF;
  UPDATE public.profiles SET status = p_status, updated_at = now() WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Retailer account not found';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.approve_retailer(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_retailer(uuid, text) TO authenticated;

INSERT INTO public.products (
  sku, name, category, description, image_key, units_per_case, cases_per_pallet, min_cases,
  stock_cases, case_weight_kg, price_1_5, price_6_20, price_21_plus, suggested_retail
) VALUES
  ('STR-CR-024', 'Heavy-duty storage crates', 'Storage', 'Nestable commercial crates with reinforced handles and ribbed walls.', 'crates', 24, 32, 2, 412, 4.80, 120, 98, 82, 199.00),
  ('PKG-TP-048', 'Commercial packaging tape', 'Packing & shipping', 'Clear carton-sealing tape supplied in a case of 48 rolls.', 'tape', 48, 50, 1, 286, 11.50, 108, 89, 74, 3.99),
  ('PKG-BOX-025', 'Shipping cartons, 25 pack', 'Packing & shipping', 'Double-wall cartons for repeat dispatch and shelf replenishment.', 'retail', 25, 40, 4, 220, 8.60, 39, 34, 29, 2.49),
  ('CLN-MF-012', 'Microfiber cloths, case of 12', 'Cleaning', 'Reusable commercial cloths for daily shop and home cleaning.', 'cleaning', 12, 72, 2, 174, 3.40, 28, 22, 18, 5.99),
  ('CLN-SP-006', 'Multi-surface cleaner, 6 × 1 L', 'Cleaning', 'Ready-to-use cleaner in a six-bottle wholesale carton.', 'cleaning', 6, 48, 2, 198, 7.80, 24, 20, 17, 5.49),
  ('CLN-MP-004', 'Replacement mop heads, case of 4', 'Cleaning', 'Absorbent replacement heads with universal threaded fit.', 'cleaning', 4, 48, 1, 116, 5.20, 38, 32, 27, 11.99),
  ('RET-TB-020', 'Reusable canvas totes, case of 20', 'Bags & retail', 'Durable plain-finish carry totes for checkout and resale.', 'retail', 20, 36, 2, 142, 6.00, 54, 44, 38, 6.99),
  ('RET-BG-100', 'Kraft shopping bags, 100 pack', 'Bags & retail', 'Flat-base kraft paper bags with reinforced handles.', 'retail', 100, 30, 2, 205, 9.40, 42, 36, 31, 1.49),
  ('OFF-NB-024', 'Kraft-cover notebooks, case of 24', 'Office', 'A5 lined notebooks with durable kraft covers and stitched binding.', 'retail', 24, 48, 1, 126, 8.20, 72, 64, 56, 5.99),
  ('OFF-PN-060', 'Everyday pen assortment, 60 pack', 'Office', 'A balanced black, blue, and red ballpoint assortment for resale.', 'retail', 60, 40, 2, 163, 7.10, 30, 25, 21, 1.29),
  ('PAN-SN-036', 'Shelf-ready snack boxes, 36 count', 'Pantry', 'Mixed individually wrapped snack packs in a shelf-ready carton.', 'retail', 36, 28, 2, 104, 7.60, 44, 38, 33, 2.49),
  ('HSE-GL-050', 'Nitrile gloves, 50 pair case', 'Housewares', 'Powder-free nitrile gloves packed for janitorial and retail use.', 'cleaning', 50, 48, 2, 188, 6.40, 28, 23, 19, 1.49),
  ('HSE-TW-012', 'Cotton hand towels, case of 12', 'Housewares', 'Soft neutral cotton towels for guest rooms, gyms, or resale.', 'retail', 12, 40, 2, 96, 7.80, 72, 64, 56, 9.99),
  ('GAR-PT-012', 'Terracotta planters, case of 12', 'Garden', 'Lightweight textured planters with integrated drainage trays.', 'retail', 12, 36, 2, 88, 10.50, 48, 40, 34, 8.99),
  ('PET-BW-024', 'Stackable pet bowls, case of 24', 'Pet supplies', 'Easy-clean bowls in an assorted neutral color range.', 'retail', 24, 32, 1, 73, 8.40, 60, 52, 45, 4.49);
