import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import type { Order, OrderItem } from "@/lib/store";

export type OrderWithItems = {
  order: Order;
  items: (OrderItem & {
    product?: {
      id: string;
      sku: string;
      name: string;
      units_per_case: number;
    };
  })[];
};

export function useOrders() {
  const { user } = useSession();

  return useQuery({
    queryKey: ["orders", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("*")
        .eq("retailer_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (!orders || orders.length === 0) return [] as OrderWithItems[];

      const ids = orders.map((o) => o.id);
      const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("*, product:products(id, sku, name, units_per_case)")
        .in("order_id", ids);
      if (itemsError) throw itemsError;

      return orders.map((order) => ({
        order,
        items: (items ?? []).filter((item) => item.order_id === order.id),
      }));
    },
  });
}
