import { Link } from "@tanstack/react-router";
import { CheckCircle2, Truck } from "lucide-react";

import { useCart } from "@/components/storefront/cart-provider";
import { useCartDrawer } from "@/components/storefront/chrome-state";
import { summarizeCart, minimumOrderProgress } from "@/lib/wholesale";
import { money } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export function BulkBanner() {
  const { lines, mounted } = useCart();
  const { openDrawer } = useCartDrawer();
  const summary = summarizeCart(lines);
  const progress = minimumOrderProgress(summary.subtotal);
  const ready = summary.subtotal >= 25000 && summary.cases > 0;

  return (
    <div className="border-b bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="min-w-0 flex-1">
            {summary.cases === 0 ? (
              <p className="text-sm font-medium">
                Minimum order {money(25000)} ·{" "}
                <span className="text-muted-foreground">Add cartons to start a clothing wholesale order</span>
              </p>
            ) : ready ? (
              <p className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
                Order ready — {money(summary.subtotal)} across {summary.cases} cases
              </p>
            ) : (
              <p className="text-sm font-medium">
                {money(25000 - summary.subtotal)} more to reach the {money(25000)} minimum
              </p>
            )}
            <div className="mt-1.5 flex items-center gap-3">
              <Progress value={progress} className="h-1.5" aria-label="Progress to minimum order value" />
              <span className={cn("text-xs tabular-nums", ready ? "text-success" : "text-muted-foreground")}>
                {Math.round(progress)}%
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <p className="hidden items-center gap-1.5 text-xs text-muted-foreground xl:flex">
            <Truck className="size-3.5" aria-hidden />
            Nationwide delivery · shop or warehouse
          </p>
          <Button size="sm" variant="secondary" onClick={openDrawer} className="hidden sm:inline-flex">
            Review order
          </Button>
          <Link to="/quick-order" className="text-sm font-semibold underline-offset-4 hover:underline">
            Quick order pad
          </Link>
        </div>
      </div>
    </div>
  );
}
