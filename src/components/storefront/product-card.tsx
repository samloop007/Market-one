import { Minus, Plus, Scale, Store } from "lucide-react";

import { useCart } from "@/components/storefront/cart-provider";
import { useCartDrawer } from "@/components/storefront/chrome-state";
import { casePrice } from "@/lib/wholesale";
import { productImage } from "@/lib/product-images";
import { money, type Product } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TIERS = [
  { label: "1–5", pick: (p: Product) => p.price_1_5, min: 1, max: 5 },
  { label: "6–20", pick: (p: Product) => p.price_6_20, min: 6, max: 20 },
  { label: "21+", pick: (p: Product) => p.price_21_plus, min: 21, max: Infinity },
] as const;

export function ProductCard({ product }: { product: Product }) {
  const { quantities, add, setCases } = useCart();
  const { openDrawer } = useCartDrawer();
  const inCart = quantities[product.id] ?? 0;

  const lowStock = product.stock_cases > 0 && product.stock_cases < 20;

  const activeTier = inCart === 0 ? null : TIERS.find((t) => inCart >= t.min && inCart <= t.max);

  const onAdd = () => {
    if (inCart === 0) {
      add(product.id, product.min_cases);
      openDrawer();
    } else {
      openDrawer();
    }
  };

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md",
        inCart > 0 && "ring-1 ring-brand/40",
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <img
          src={productImage(product.image_key)}
          alt={product.name}
          className="size-full object-cover"
          loading="lazy"
        />
        <div className="absolute left-2 top-2 flex gap-1.5">
          <Badge variant="secondary" className="backdrop-blur">
            {product.category}
          </Badge>
          {lowStock && <Badge variant="destructive">Low stock</Badge>}
        </div>
        {product.stock_cases === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
            <span className="rounded-md bg-card px-3 py-1 text-sm font-semibold">Out of stock</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold" title={product.name}>
            {product.name}
          </h3>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{product.sku}</p>
        </div>

        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {product.description}
        </p>

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border text-center text-xs">
          <div className="bg-secondary/60 px-1 py-1.5">
            <dt className="text-muted-foreground">Case</dt>
            <dd className="font-semibold tabular-nums">{product.units_per_case} u</dd>
          </div>
          <div className="bg-secondary/60 px-1 py-1.5">
            <dt className="text-muted-foreground">Pallet</dt>
            <dd className="font-semibold tabular-nums">{product.cases_per_pallet} cs</dd>
          </div>
          <div className="bg-secondary/60 px-1 py-1.5">
            <dt className="text-muted-foreground">Min</dt>
            <dd className="font-semibold tabular-nums">{product.min_cases} cs</dd>
          </div>
        </dl>

        {/* Tiered price table */}
        <div className="grid grid-cols-3 gap-1.5" aria-label="Tiered case pricing">
          {TIERS.map((tier) => {
            const active = activeTier?.label === tier.label;
            return (
              <div
                key={tier.label}
                className={cn(
                  "rounded-md border px-1.5 py-1 text-center",
                  active ? "border-brand bg-brand text-brand-foreground" : "bg-secondary/50",
                )}
              >
                <p className={cn("text-[10px] uppercase tracking-wide", active ? "text-brand-foreground/80" : "text-muted-foreground")}>
                  {tier.label} cases
                </p>
                <p className="text-xs font-bold tabular-nums">{money(tier.pick(product))}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-auto space-y-2.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Store className="size-3.5" aria-hidden />
              {product.stock_cases.toLocaleString()} cases in stock
            </span>
            <span className="flex items-center gap-1" title="Case weight">
              <Scale className="size-3.5" aria-hidden />
              {Number(product.case_weight_kg).toFixed(1)} kg/case
            </span>
          </div>

          <div className="flex items-center gap-2">
            {inCart === 0 ? (
              <Button size="sm" className="flex-1" disabled={product.stock_cases === 0} onClick={onAdd}>
                <Plus aria-hidden />
                Add {product.min_cases} case{product.min_cases > 1 ? "s" : ""}
              </Button>
            ) : (
              <>
                <div className="inline-flex flex-1 items-center justify-between rounded-lg border bg-secondary/50 px-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label="Decrease cases"
                    disabled={inCart <= product.min_cases}
                    onClick={() => setCases(product.id, inCart - 1)}
                  >
                    <Minus aria-hidden />
                  </Button>
                  <span className="text-sm font-semibold tabular-nums">
                    {inCart} <span className="text-xs font-normal text-muted-foreground">cases</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label="Increase cases"
                    disabled={inCart >= product.stock_cases}
                    onClick={() => setCases(product.id, inCart + 1)}
                  >
                    <Plus aria-hidden />
                  </Button>
                </div>
                <Button size="sm" variant="secondary" className="w-24" onClick={openDrawer}>
                  {money(casePrice(product, inCart) * inCart)}
                </Button>
              </>
            )}
          </div>

          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Store className="size-3" aria-hidden />
            Suggested retail {money(product.suggested_retail)}/case
          </p>
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <div className="aspect-[4/3] animate-pulse bg-muted" />
      <div className="space-y-3 p-4">
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
        <div className="h-10 animate-pulse rounded bg-muted" />
        <div className="h-8 animate-pulse rounded bg-muted" />
        <div className="h-8 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}
