import {
  Minus,
  PackageX,
  Plus,
  Scale,
  Trash2,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

import { useCart } from "@/components/storefront/cart-provider";
import { useCartDrawer } from "@/components/storefront/chrome-state";
import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { openAuthModal } from "@/components/storefront/auth-modal";
import { casePrice, summarizeCart, minimumOrderProgress } from "@/lib/wholesale";
import { productImage } from "@/lib/product-images";
import { money } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

function Stepper({
  productId,
  value,
  min,
  max,
}: {
  productId: string;
  value: number;
  min: number;
  max: number;
}) {
  const { setCases } = useCart();
  return (
    <div className="inline-flex items-center rounded-lg border" aria-label="Cases">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 rounded-r-none"
        aria-label="Decrease cases"
        disabled={value <= min}
        onClick={() => setCases(productId, value - 1)}
      >
        <Minus aria-hidden />
      </Button>
      <input
        type="number"
        aria-label="Number of cases"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) setCases(productId, parsed);
        }}
        className="h-8 w-12 border-x bg-transparent text-center text-sm tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 rounded-l-none"
        aria-label="Increase cases"
        disabled={value >= max}
        onClick={() => setCases(productId, value + 1)}
      >
        <Plus aria-hidden />
      </Button>
    </div>
  );
}

export function CartDrawer() {
  const { lines, quantities, remove, clear, mounted } = useCart();
  const { open, closeDrawer } = useCartDrawer();
  const { user } = useSession();
  const { profile, isAdmin } = useProfile();
  const navigate = useNavigate();

  const summary = summarizeCart(lines);
  const ready = summary.subtotal >= 25000 && summary.cases > 0;
  const canOrder = Boolean(user && (isAdmin || profile?.status === "approved"));

  const goCheckout = () => {
    closeDrawer();
    navigate({ to: "/checkout" } as never);
  };

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? undefined : closeDrawer())}>
      <SheetContent side="right" className="flex w-full max-w-md flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="flex items-center justify-between">
            <span>Order cart</span>
            <span className="text-sm font-normal text-muted-foreground">
              {summary.cases} cartons · {Math.ceil(summary.pallets)} pallets
            </span>
          </SheetTitle>
          {lines.length > 0 && (
            <button
              type="button"
              onClick={clear}
              className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
            >
              Clear all
            </button>
          )}
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <PackageX className="size-10 text-muted-foreground/50" aria-hidden />
            <div>
              <p className="font-medium">No cartons in your order</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add clothing cartons from the catalog to build a wholesale order.
              </p>
            </div>
            <Button variant="secondary" onClick={closeDrawer}>
              Browse catalog
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y overflow-y-auto px-5">
              {lines.map(({ product, cases }) => {
                const price = casePrice(product, cases);
                return (
                  <li key={product.id} className="flex gap-3 py-4">
                    <img
                      src={productImage(product.image_key)}
                      alt=""
                      className="size-16 shrink-0 rounded-md border object-cover"
                      loading="lazy"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{product.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {product.sku} · {product.units_per_case} units/case
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="rounded p-1 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <Stepper
                          productId={product.id}
                          value={cases}
                          min={product.min_cases}
                          max={product.stock_cases}
                        />
                        <p className="text-sm font-semibold tabular-nums">
                          {money(price * cases)}
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                          @ {money(price)}/carton
                          </span>
                        </p>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {cases >= 21 ? (
                          <Badge className="bg-success/15 text-success">21+ tier</Badge>
                        ) : cases >= 6 ? (
                          <Badge className="bg-brand-muted text-secondary-foreground">6–20 tier</Badge>
                        ) : null}
                        {cases < product.min_cases && (
                          <Badge variant="destructive">Below {product.min_cases}-case min</Badge>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t bg-secondary/30 px-5 py-4">
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Cases</dt>
                  <dd className="tabular-nums font-medium">{summary.cases}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Pallets</dt>
                  <dd className="tabular-nums font-medium">{Math.ceil(summary.pallets)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Est. weight</dt>
                  <dd className="tabular-nums font-medium flex items-center gap-1">
                    <Scale className="size-3.5 text-muted-foreground" aria-hidden />
                    {summary.weightKg.toLocaleString("en-US", { maximumFractionDigits: 0 })} kg
                  </dd>
                </div>
                <div className="flex justify-between border-t pt-2 text-base font-semibold">
                  <dt>Subtotal</dt>
                  <dd className="tabular-nums">{money(summary.subtotal)}</dd>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <dt>Freight</dt>
                  <dd>Quoted at checkout</dd>
                </div>
              </dl>

              {!user ? (
                <Button className="mt-4 w-full" onClick={() => { closeDrawer(); openAuthModal("signin"); }}>
                  Sign in to review order
                </Button>
              ) : !canOrder ? (
                <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  <p className="font-medium">
                    {profile?.status === "rejected"
                      ? "Your trade application was declined."
                      : "Your trade account is being verified."}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    Wholesale checkout unlocks once Woleslare verifies your account.
                  </p>
                </div>
              ) : (
                <Button className="mt-4 w-full" size="lg" disabled={!ready} onClick={goCheckout}>
                  {ready
                    ? `Review order · ${money(summary.subtotal)}`
                    : `Add ${money(25000 - summary.subtotal)} more to order`}
                </Button>
              )}
              {mounted && !ready && user && canOrder && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Minimum wholesale order is {money(25000)}.
                </p>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
