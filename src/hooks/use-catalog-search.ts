import { useRouterState } from "@tanstack/react-router";

/** Read the storefront `q` search param regardless of the active route. */
export function useCatalogSearch(): string {
  const search = useRouterState({
    select: (s) => s.location.search as Record<string, unknown>,
  });
  const value = search["q"];
  return typeof value === "string" ? value : "";
}

/** True when the given SKU is present in the current search query. */
export function skuMatches(sku: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q.length > 0 && sku.toLowerCase() === q;
}
