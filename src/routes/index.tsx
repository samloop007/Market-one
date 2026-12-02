import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PackageSearch, RefreshCw, SlidersHorizontal } from "lucide-react";

import { useProducts } from "@/hooks/use-products";
import { useCatalogSearch } from "@/hooks/use-catalog-search";
import {
  DEFAULT_FILTERS,
  FilterSidebar,
  filtersActive,
  type CatalogFilters,
} from "@/components/storefront/filter-sidebar";
import { ProductCard, ProductCardSkeleton } from "@/components/storefront/product-card";
import { BulkBanner } from "@/components/storefront/bulk-banner";
import { OrderDock } from "@/components/storefront/order-dock";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { Header, Footer } from "@/components/storefront/header";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Product } from "@/lib/store";

export const Route = createFileRoute("/")({
  component: StorefrontPage,
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? (search["q"] as string) : undefined,
  }),
});

type SortKey = "featured" | "name" | "price-asc" | "price-desc" | "stock";

function sortProducts(products: Product[], sort: SortKey): Product[] {
  const list = [...products];
  switch (sort) {
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name));
    case "price-asc":
      return list.sort((a, b) => Number(a.price_21_plus) - Number(b.price_21_plus));
    case "price-desc":
      return list.sort((a, b) => Number(b.price_21_plus) - Number(a.price_21_plus));
    case "stock":
      return list.sort((a, b) => b.stock_cases - a.stock_cases);
    default:
      return list;
  }
}

function StorefrontPage() {
  const q = useCatalogSearch();
  const { products, categories, isLoading, error, refetch, isRefetching } = useProducts();
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<SortKey>("featured");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const query = q?.trim().toLowerCase();
    let list = products;
    if (query) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(query) ||
          p.sku.toLowerCase().includes(query) ||
          p.category.toLowerCase().includes(query),
      );
    }
    if (filters.category) list = list.filter((p) => p.category === filters.category);
    if (filters.inStockOnly) list = list.filter((p) => p.stock_cases > 0);
    if (filters.minCases > 1) list = list.filter((p) => p.stock_cases >= filters.minCases);
    if (filters.packaging === "pallet") list = list.filter((p) => p.cases_per_pallet <= 50);
    return sortProducts(list, sort);
  }, [products, q, filters, sort]);

  const update = (patch: Partial<CatalogFilters>) =>
    setFilters((prev) => ({ ...prev, ...patch }));

  const clearAll = () => {
    setFilters(DEFAULT_FILTERS);
    if (q) navigate({ to: "/", search: {} } as never);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <BulkBanner />

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-32 pt-6 sm:px-6">
        {/* Page head */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Pakistani clothing wholesale</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Buy seasonal clothing by the carton. Prices drop at 6 and 21 cartons —
              add quantity to see your tier.
            </p>
          </div>
          <div className="w-44">
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger aria-label="Sort products">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="featured">Sort: Featured</SelectItem>
                <SelectItem value="name">Sort: Name A–Z</SelectItem>
                <SelectItem value="price-asc">Sort: Price, low to high</SelectItem>
                <SelectItem value="price-desc">Sort: Price, high to low</SelectItem>
                <SelectItem value="stock">Sort: Most in stock</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mb-4 flex gap-2 lg:hidden">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => setMobileFiltersOpen(true)}>
            <SlidersHorizontal aria-hidden />
            Filters{filtersActive(filters) ? " ·" : ""}
          </Button>
        </div>
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-36 rounded-xl border bg-card p-4">
              <FilterSidebar
                categories={categories}
                filters={filters}
                onChange={update}
                onClear={clearAll}
                resultCount={filtered.length}
              />
            </div>
          </aside>

          <section aria-label="Product catalog">
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 9 }, (_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center">
                <PackageSearch className="size-10 text-muted-foreground/60" aria-hidden />
                <p className="font-medium">We could not load the catalog</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Check your connection and try again. Product and pricing data loads from the
                  wholesale database.
                </p>
                <Button variant="secondary" onClick={() => void refetch()}>
                  <RefreshCw aria-hidden />
                  Try again
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center">
                <PackageSearch className="size-10 text-muted-foreground/60" aria-hidden />
                <p className="font-medium">No products match</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  {q
                    ? `Nothing in the catalog matches “${q}”.`
                    : "Nothing matches the current filters."}{" "}
                  Try widening the filters.
                </p>
                <Button variant="secondary" onClick={clearAll}>
                  Clear search & filters
                </Button>
              </div>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">
                  {filtered.length} {filtered.length === 1 ? "product" : "products"}
                  {q ? (
                    <>
                      {" "}for “<span className="font-medium text-foreground">{q}</span>”
                    </>
                  ) : null}
                  {isRefetching ? " · updating…" : ""}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <Footer />
      <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <SheetContent side="left" className="w-80 overflow-y-auto p-0">
          <SheetHeader className="border-b px-4 py-3">
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <div className="p-4">
            <FilterSidebar
              categories={categories}
              filters={filters}
              onChange={update}
              onClear={clearAll}
              resultCount={filtered.length}
            />
            <Button className="mt-5 w-full" onClick={() => setMobileFiltersOpen(false)}>
              Show {filtered.length} products
            </Button>
          </div>
        </SheetContent>
      </Sheet>
      <OrderDock />
      <CartDrawer />
    </div>
  );
}
