import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import { useProducts } from "@/hooks/use-products";
import { parseCartQuantities, type CartLine, type CartQuantities } from "@/lib/wholesale";

type CartContextValue = {
  /** True once the provider has run on the client. Cart counts must not render before this. */
  mounted: boolean;
  quantities: CartQuantities;
  lines: CartLine[];
  count: number;
  add: (productId: string, cases?: number) => void;
  setCases: (productId: string, cases: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { products } = useProducts();
  const [mounted, setMounted] = useState(false);
  const [quantities, setQuantities] = useState<CartQuantities>({});
  const dirtyRef = useRef(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load the signed-in retailer's saved cart; a local cart wins while it is dirty.
  const { data: savedCart } = useQuery({
    queryKey: ["cart", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("carts")
        .select("items")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return parseCartQuantities(JSON.stringify(data?.items ?? []));
    },
  });

  useEffect(() => {
    if (!savedCart) return;
    if (!dirtyRef.current) setQuantities(savedCart);
  }, [savedCart]);

  // Persist local changes for signed-in retailers.
  const saveCart = useMutation({
    mutationFn: async (items: CartQuantities) => {
      const { error } = await supabase
        .from("carts")
        .upsert({ user_id: user!.id, items }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      dirtyRef.current = false;
    },
  });

  useEffect(() => {
    if (!mounted || !user) return;
    if (!dirtyRef.current) return;
    const timer = window.setTimeout(() => void saveCart.mutate(quantities), 700);
    return () => window.clearTimeout(timer);
  }, [mounted, user, quantities, saveCart]);

  // Signing out clears the local cart; the saved cart stays in the database.
  useEffect(() => {
    if (!user) {
      dirtyRef.current = false;
      setQuantities({});
    }
  }, [user]);

  const clamp = useCallback(
    (productId: string, cases: number): number => {
      const product = products.find((p) => p.id === productId);
      if (!product) return 0;
      const rounded = Math.floor(cases);
      if (rounded <= 0) return 0;
      return Math.min(rounded, product.stock_cases);
    },
    [products],
  );

  const add = useCallback(
    (productId: string, cases = 1) => {
      dirtyRef.current = true;
      setQuantities((prev) => {
        const next = clamp(productId, (prev[productId] ?? 0) + cases);
        return next === 0 ? prev : { ...prev, [productId]: next };
      });
    },
    [clamp],
  );

  const setCases = useCallback(
    (productId: string, cases: number) => {
      const next = clamp(productId, cases);
      setQuantities((prev) => {
        if (prev[productId] === next) return prev;
        dirtyRef.current = true;
        if (next === 0) {
          const { [productId]: _removed, ...rest } = prev;
          return rest;
        }
        return { ...prev, [productId]: next };
      });
    },
    [clamp],
  );

  const remove = useCallback((productId: string) => setCases(productId, 0), [setCases]);

  const clear = useCallback(() => {
    dirtyRef.current = true;
    setQuantities({});
  }, []);

  useEffect(() => {
    if (saveCart.isSuccess) {
      dirtyRef.current = false;
      void queryClient.invalidateQueries({ queryKey: ["cart"] });
    }
  }, [saveCart.isSuccess, queryClient]);

  const lines = useMemo<CartLine[]>(() => {
    return Object.entries(quantities)
      .map(([productId, cases]) => {
        const product = products.find((p) => p.id === productId);
        return product ? { product, cases } : undefined;
      })
      .filter((line): line is CartLine => Boolean(line));
  }, [quantities, products]);

  const value = useMemo<CartContextValue>(
    () => ({
      mounted,
      quantities,
      lines,
      count: lines.reduce((sum, line) => sum + line.cases, 0),
      add,
      setCases,
      remove,
      clear,
    }),
    [mounted, quantities, lines, add, setCases, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
