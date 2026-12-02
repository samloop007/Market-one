import { CheckCircle2, Package, Scale, Truck } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

import { useCart } from "@/components/storefront/cart-provider";
import { useCartDrawer } from "@/components/storefront/chrome-state";
import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { openAuthModal } from "@/components/storefront/auth-modal";
import { summarizeCart, minimumOrderProgress } from "@/lib/wholesale";
import { money } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

export function OrderDock() {
  const { lines, count, mounted } = useCart();
  const { openDrawer } = useCartDrawer();
  const { user } = useSession();
  const { profile, isAdmin } = useProfile();
  const navigate = useNavigate();

  const summary = summarizeCart(lines);
  const ready = summary.subtotal >= 25000 && summary.cases > 0;
  const canOrder = Boolean(user && (isAdmin || profile?.status === "approved"));

  if (!mounted || summary.cases === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.25)] backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={openDrawer}
          className="flex items-center gap-2 text-left text-sm font-semibold hover:underline underline-offset-2"
        >
          <Package className="size-4 text-muted-foreground" aria-hidden />
          <span>
            {summary.cases} cartons · {Math.ceil(summary.pallets)} pallets
          </span>
        </button>
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
          <Scale className="size-3.5" aria-hidden />
          {summary.weightKg.toLocaleString("en-US", { maximumFractionDigits: 0 })} kg est.
        </span>
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Truck className="size-3.5" aria-hidden />
          Freight quoted at checkout
        </span>

        <div className="ml-auto flex min-w-0 flex-1 items-center gap-3 sm:flex-none sm:basis-72">
          <div className="flex-1 sm:flex-none sm:w-44">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>{ready ? "Minimum met" : `Min order ${money(25000)}`}</span>
              {summary.subtotal < 25000 && (
                <span>{money(25000 - summary.subtotal)} to go</span>
              )}
            </div>
            <Progress value={minimumOrderProgress(summary.subtotal)} className="mt-1 h-1.5" aria-hidden />
          </div>
        </div>

        <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:basis-auto">
          <p className="text-lg font-bold tabular-nums">{money(summary.subtotal)}</p>
          {user && canOrder ? (
            <Button size="lg" disabled={!ready} onClick={() => navigate({ to: "/checkout" } as never)}>
              {ready ? "Review order" : `Add ${money(25000 - summary.subtotal)} more`}
            </Button>
          ) : user ? (
            <Button size="lg" variant="secondary" disabled>
              <CheckCircle2 className="size-4 text-amber-500" aria-hidden />
              Verification pending
            </Button>
          ) : (
            <Button size="lg" onClick={() => openAuthModal("signin")}>
              Sign in to review
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
