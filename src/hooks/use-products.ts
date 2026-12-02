import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Product } from "@/lib/store";

const CLOTHING_CATEGORIES = new Set([
  "Men",
  "Women",
  "Kids",
  "Girls",
  "Boys",
  "Unstitched",
]);

export const CLOTHING_FALLBACK: Product[] = [
  { id: "cloth-kurta", sku: "PK-KRT-001", name: "Cotton Kurta — Solid Colors", category: "Men", description: "Easy-care cotton kurtas for daily wear. Assorted sizes S to XL.", image_key: "mens", units_per_case: 12, cases_per_pallet: 24, min_cases: 2, stock_cases: 180, case_weight_kg: 8, price_1_5: 1800, price_6_20: 1650, price_21_plus: 1500, suggested_retail: 2400, is_active: true, created_at: "", updated_at: "" },
  { id: "cloth-kameez", sku: "PK-LWN-002", name: "Lawn 3-Piece Suit", category: "Women", description: "Printed lawn shirt, dupatta and trousers. Ready for the summer season.", image_key: "women", units_per_case: 8, cases_per_pallet: 20, min_cases: 2, stock_cases: 140, case_weight_kg: 10, price_1_5: 4200, price_6_20: 3900, price_21_plus: 3600, suggested_retail: 5200, is_active: true, created_at: "", updated_at: "" },
  { id: "cloth-shalwar", sku: "PK-SWK-003", name: "Premium Shalwar Kameez", category: "Men", description: "Classic wash-and-wear shalwar kameez in a balanced wholesale color mix.", image_key: "shalwar", units_per_case: 10, cases_per_pallet: 20, min_cases: 2, stock_cases: 220, case_weight_kg: 9, price_1_5: 2600, price_6_20: 2400, price_21_plus: 2200, suggested_retail: 3300, is_active: true, created_at: "", updated_at: "" },
  { id: "cloth-unstitched", sku: "PK-UNS-004", name: "Embroidered Unstitched Collection", category: "Unstitched", description: "Three-piece embroidered fabric sets with seasonal print options.", image_key: "unstitched", units_per_case: 6, cases_per_pallet: 18, min_cases: 2, stock_cases: 96, case_weight_kg: 12, price_1_5: 6200, price_6_20: 5750, price_21_plus: 5300, suggested_retail: 7500, is_active: true, created_at: "", updated_at: "" },
  { id: "cloth-kids-boys", sku: "PK-BYS-005", name: "Boys Cotton Kurta Sets", category: "Boys", description: "Comfortable kurta and pajama sets for boys aged 4 to 12.", image_key: "kids", units_per_case: 12, cases_per_pallet: 28, min_cases: 2, stock_cases: 156, case_weight_kg: 7, price_1_5: 1350, price_6_20: 1250, price_21_plus: 1150, suggested_retail: 1800, is_active: true, created_at: "", updated_at: "" },
  { id: "cloth-kids-girls", sku: "PK-GRL-006", name: "Girls 2-Piece Eid Collection", category: "Girls", description: "Girls' embroidered tops with matching trousers in festive colors.", image_key: "kids", units_per_case: 12, cases_per_pallet: 28, min_cases: 2, stock_cases: 132, case_weight_kg: 7, price_1_5: 1450, price_6_20: 1350, price_21_plus: 1250, suggested_retail: 1950, is_active: true, created_at: "", updated_at: "" },
];

export function useProducts() {
  const { data, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      const { data: products, error } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      const clothing = (products as Product[]).filter((product) =>
        CLOTHING_CATEGORIES.has(product.category),
      );
      return clothing.length > 0 ? clothing : CLOTHING_FALLBACK;
    },
  });

  const categories = useMemo(() => {
    const set = new Set((data ?? []).map((p) => p.category));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data]);

  return {
    products: data ?? [],
    categories,
    isLoading,
    isRefetching,
    error,
    refetch,
  };
}
