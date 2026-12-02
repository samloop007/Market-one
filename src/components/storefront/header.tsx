import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Boxes, LayoutGrid, Package, Search, ShieldCheck, ClipboardList, LogOut } from "lucide-react";

import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { useCatalogSearch } from "@/hooks/use-catalog-search";
import { useCart } from "@/components/storefront/cart-provider";
import { useCartDrawer } from "@/components/storefront/chrome-state";
import { openAuthModal } from "@/components/storefront/auth-modal";
import { summarizeCart } from "@/lib/wholesale";
import { BRAND, plural } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";

export function Header() {
  const { user, loading: sessionLoading, signOut } = useSession();
  const { profile, isAdmin, loading: profileLoading } = useProfile();
  const { lines, count, mounted } = useCart();
  const { openDrawer } = useCartDrawer();
  const searchQuery = useCatalogSearch();
  const [value, setValue] = useState(searchQuery);
  const routerNavigate = useNavigate();
  const debounceRef = useRef<number | undefined>(undefined);

  // Keep the field in sync when the URL changes (e.g. sidebar category clears a search).
  useEffect(() => {
    setValue(searchQuery);
  }, [searchQuery]);

  const onChange = (next: string) => {
    setValue(next);
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      if (next.trim() === searchQuery) return;
      routerNavigate({ to: "/", search: { q: next.trim() || undefined } });
    }, 250);
  };

  const summary = summarizeCart(lines);
  const status = profile?.status;

  const onSignOut = async () => {
    try {
      await signOut();
      toast.success("Signed out");
    } catch {
      toast.error("Could not sign out. Try again.");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      {/* Top strip: the trade line that tells a visitor this is a B2B catalog. */}
      <div className="bg-brand text-brand-foreground">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4 text-xs font-medium sm:px-6">
          <p className="truncate">
            Pakistani clothing wholesale · Nationwide delivery · {plural(summary.cases, "carton", "cartons")} for retailers
          </p>
          <p className="hidden sm:block shrink-0">
            Minimum order {new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", maximumFractionDigits: 0 }).format(25000)}
          </p>
        </div>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-5 sm:px-6">
        <Link to="/" search={{ q: undefined }} className="flex shrink-0 items-center gap-2.5" aria-label={`${BRAND.name} home`}>
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand text-brand-foreground">
            <Boxes className="size-5" aria-hidden />
          </span>
          <span className="leading-tight">
            <span className="block text-base font-bold tracking-tight">{BRAND.name}</span>
            <span className="hidden text-[11px] font-medium uppercase tracking-widest text-muted-foreground md:block">
              Wholesale
            </span>
          </span>
        </Link>

        <form
          role="search"
          className="relative hidden flex-1 md:block"
          onSubmit={(e) => e.preventDefault()}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search products or SKU"
            placeholder="Search clothing or SKU — e.g. PK-KRT-001"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pl-9"
          />
        </form>

        <nav className="ml-auto flex items-center gap-1.5 sm:gap-2" aria-label="Main">
          <Button variant="ghost" size="sm" className="hidden sm:inline-flex" asChild>
            <Link to="/quick-order">
              <ClipboardList aria-hidden />
              Quick order
            </Link>
          </Button>          <Button
            variant="secondary"
            size="sm"
            onClick={openDrawer}
            aria-label={`Open order cart, ${count} cases`}
            className="gap-2"
          >
            <Package aria-hidden />
            <span className="tabular-nums">
              {mounted ? `${count} ${plural(count, "case", "cases")}` : "Cart"}
            </span>
            <span className="hidden text-xs text-muted-foreground lg:inline">
              · {Math.ceil(summary.pallets)} {plural(Math.ceil(summary.pallets), "pallet")}
            </span>
          </Button>

          {sessionLoading || profileLoading ? null : user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2">
                  {status === "approved" || isAdmin ? (
                    <ShieldCheck className="text-success" aria-hidden />
                  ) : (
                    <span className="size-2 rounded-full bg-amber-500" aria-hidden />
                  )}
                  <span className="max-w-32 truncate">
                    {isAdmin ? "Store owner" : (profile?.business_name ?? user.email ?? "Account")}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>
                  <span className="block truncate text-sm font-medium">{user.email}</span>
                  <span className="mt-1 block">
                    {isAdmin ? (
                      <Badge className="bg-brand text-brand-foreground">Store owner</Badge>
                    ) : status === "approved" ? (
                      <Badge className="bg-success/15 text-success">Verified retailer</Badge>
                    ) : status === "rejected" ? (
                      <Badge variant="destructive">Application declined</Badge>
                    ) : (
                      <Badge className="bg-amber-500/15 text-amber-600">Trade review in progress</Badge>
                    )}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/account">My trade account</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/checkout">Order history & checkout</Link>
                </DropdownMenuItem>
                {isAdmin && (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">Admin dashboard</Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void onSignOut()}>
                  <LogOut aria-hidden />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" onClick={() => openAuthModal("signin")}>
              Sign in
            </Button>
          )}
        </nav>
      </div>

      {/* Mobile search row */}
      <div className="border-t px-4 pb-3 pt-2 md:hidden">
        <div role="search" className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search products or SKU"
            placeholder="Search clothing or SKU"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-12 border-t bg-card">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-brand-foreground">
              <Boxes className="size-4.5" aria-hidden />
            </span>
            <span className="text-base font-bold tracking-tight">{BRAND.name}</span>
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Pakistan's wholesale clothing catalog for retailers. Buy by the carton,
            compare tiered pricing, and arrange nationwide delivery.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Catalog</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link to="/" search={{ q: undefined }} className="hover:text-foreground">
                <LayoutGrid className="mr-1.5 inline size-3.5" aria-hidden />
                Browse all stock
              </Link>
            </li>
            <li>
              <Link to="/quick-order" className="hover:text-foreground">
                <ClipboardList className="mr-1.5 inline size-3.5" aria-hidden />
                Quick order pad
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Trading terms</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>Minimum order PKR 25,000</li>
            <li>Nationwide road and courier delivery</li>
            <li>COD, bank transfer, invoice, or card</li>
            <li>Verified trade accounts only</li>
          </ul>
        </div>
      </div>
      <div className="border-t py-4">
        <p className="mx-auto max-w-7xl px-4 text-xs text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} {BRAND.name} Wholesale. Prices are wholesale trade prices in PKR.
        </p>
      </div>
    </footer>
  );
}
