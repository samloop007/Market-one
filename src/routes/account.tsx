import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  CheckCircle2,
  Clock3,
  Package,
  ShieldCheck,
  ShieldX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { useOrders } from "@/hooks/use-orders";
import { openAuthModal, TRADE_TYPES } from "@/components/storefront/auth-modal";
import { Header, Footer } from "@/components/storefront/header";
import { money, STATUS_LABELS, type Order, type OrderItem, type OrderStatus } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/account")({
  component: AccountPage,
});

function statusBadge(order: Order) {
  const status = order.status as OrderStatus;
  switch (status) {
    case "delivered":
      return <Badge className="bg-success/15 text-success">{STATUS_LABELS[status]}</Badge>;
    case "cancelled":
      return <Badge variant="destructive">{STATUS_LABELS[status]}</Badge>;
    case "shipped":
    case "picking":
      return <Badge className="bg-brand text-brand-foreground">{STATUS_LABELS[status]}</Badge>;
    default:
      return <Badge variant="secondary">{STATUS_LABELS[status] ?? status}</Badge>;
  }
}

function OrderRow({
  order,
  items,
  onOpen,
}: {
  order: Order;
  items: OrderItem[];
  onOpen: () => void;
}) {
  return (
    <TableRow>
      <TableCell>
        <button
          type="button"
          onClick={onOpen}
          className="font-mono text-xs underline-offset-2 hover:underline"
        >
          {order.id.slice(0, 8).toUpperCase()}
        </button>
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
        {format(new Date(order.created_at), "MMM d, yyyy")}
      </TableCell>
      <TableCell className="text-sm">{order.total_cases} cases</TableCell>
      <TableCell className="text-right font-medium tabular-nums">{money(Number(order.subtotal))}</TableCell>
      <TableCell className="text-right">{statusBadge(order)}</TableCell>
    </TableRow>
  );
}

function AccountPage() {
  const { user } = useSession();
  const { profile, isAdmin, loading, saveBusiness } = useProfile();
  const { data: orders, isLoading: ordersLoading } = useOrders();
  const [form, setForm] = useState({
    business_name: profile?.business_name ?? "",
    resale_tax_id: profile?.resale_tax_id ?? "",
    store_type: profile?.store_type ?? "",
    business_phone: profile?.business_phone ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [openOrder, setOpenOrder] = useState<Order | null>(null);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.business_name.trim()) {
      toast.error("Business name is required to verify your trade account.");
      return;
    }
    setSaving(true);
    try {
      await saveBusiness({
        business_name: form.business_name.trim(),
        resale_tax_id: form.resale_tax_id.trim(),
        store_type: form.store_type,
        business_phone: form.business_phone.trim(),
      });
      toast.success("Trade details saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save trade details");
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
          <ShieldCheck className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">Sign in to manage your trade account</h1>
          <p className="text-sm text-muted-foreground">
            Your trade verification, wholesale terms, and order history live here.
          </p>
          <Button onClick={() => openAuthModal("signin")}>Sign in</Button>
        </main>
        <Footer />
      </div>
    );
  }

  if (loading || !profile) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </main>
        <Footer />
      </div>
    );
  }

  const openItems = openOrder
    ? (orders ?? []).find((entry) => entry.order.id === openOrder.id)?.items ?? []
    : [];

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <main id="main" className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Building2 className="size-5" aria-hidden />
            Trade account
          </h1>
          {isAdmin ? (
            <Badge className="bg-brand text-brand-foreground">Store owner</Badge>
          ) : profile.status === "approved" ? (
            <Badge className="bg-success/15 text-success">
              <ShieldCheck className="mr-1 size-3" aria-hidden />
              Verified retailer
            </Badge>
          ) : profile.status === "rejected" ? (
            <Badge variant="destructive">
              <ShieldX className="mr-1 size-3" aria-hidden />
              Application declined
            </Badge>
          ) : (
            <Badge className="bg-amber-500/15 text-amber-600">
              <Clock3 className="mr-1 size-3" aria-hidden />
              Under review
            </Badge>
          )}
        </div>

        {profile.status !== "rejected" && (
          <div
            className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
              profile.status === "approved" || isAdmin
                ? "border-success/40 bg-success/10"
                : "border-amber-500/40 bg-amber-500/10"
            }`}
          >
            {profile.status === "approved" || isAdmin ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            ) : (
              <Clock3 className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            )}
            <div>
              <p className="font-medium">
                {profile.status === "approved" || isAdmin
                  ? "Your trade account is verified."
                  : "Your trade account is being verified."}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {profile.status === "approved" || isAdmin
                  ? "You can place wholesale orders up to current stock, with freight quoted at checkout."
                  : "Complete the details below and Woleslare will confirm your resale information. Checkout unlocks once approved."}
              </p>
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trade verification details</CardTitle>
            <CardDescription>
              Used to confirm resale eligibility and set up invoicing terms. You can update these any time.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void onSave(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="business-name">Business name</Label>
                <Input
                  id="business-name"
                  value={form.business_name}
                  onChange={(e) => setForm((f) => ({ ...f, business_name: e.target.value }))}
                  placeholder="e.g. Corner Market"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="store-type">Store type</Label>
                <Select
                  value={form.store_type || "unset"}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, store_type: v === "unset" ? "" : v }))
                  }
                >
                  <SelectTrigger id="store-type">
                    <SelectValue placeholder="Choose your store type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unset">Not set</SelectItem>
                    {TRADE_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="resale-tax-id">Resale tax ID</Label>
                <Input
                  id="resale-tax-id"
                  value={form.resale_tax_id}
                  onChange={(e) => setForm((f) => ({ ...f, resale_tax_id: e.target.value }))}
                  placeholder="Optional — speeds up verification"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="business-phone">Business phone</Label>
                <Input
                  id="business-phone"
                  type="tel"
                  value={form.business_phone}
                  onChange={(e) => setForm((f) => ({ ...f, business_phone: e.target.value }))}
                  placeholder="+1 (555) 010-2030"
                />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save trade details"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="size-4" aria-hidden />
              Order history
            </CardTitle>
            <CardDescription>Bulk orders you have placed, newest first.</CardDescription>
          </CardHeader>
          <CardContent>
            {ordersLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }, (_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : (orders ?? []).length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-12 text-center">
                <Package className="size-8 text-muted-foreground/50" aria-hidden />
                <p className="text-sm font-medium">No orders yet</p>
                <p className="text-sm text-muted-foreground">
                  Build a cart in the catalog or use the quick order pad to place your first bulk order.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Placed</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead className="text-right">Merchandise</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(orders ?? []).map(({ order, items }) => (
                    <OrderRow key={order.id} order={order} items={items} onOpen={() => setOpenOrder(order)} />
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>

      <Footer />

      <Dialog open={Boolean(openOrder)} onOpenChange={(next) => !next && setOpenOrder(null)}>
        <DialogContent className="max-w-lg">
          {openOrder && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between">
                  <span>Order {openOrder.id.slice(0, 8).toUpperCase()}</span>
                  {statusBadge(openOrder)}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 text-sm">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <dt className="text-muted-foreground">Placed</dt>
                  <dd className="text-right">
                    {format(new Date(openOrder.created_at), "MMM d, yyyy · h:mm a")}
                  </dd>
                  <dt className="text-muted-foreground">Payment</dt>
                  <dd className="text-right capitalize">{openOrder.payment_option.replace("_", " ")}</dd>
                  <dt className="text-muted-foreground">Freight</dt>
                  <dd className="text-right">
                    {openOrder.shipping_method === "ltl_liftgate" ? "Express city delivery" : "Standard nationwide delivery"}
                  </dd>
                  <dt className="text-muted-foreground">Load</dt>
                  <dd className="text-right">
                    {openOrder.total_cases} cases · {openOrder.total_pallets} pallets ·{" "}
                    {Number(openOrder.total_weight_kg).toLocaleString("en-US", { maximumFractionDigits: 0 })} kg
                  </dd>
                </dl>
                <div>
                  <h3 className="mb-2 font-semibold">Items</h3>
                  <ul className="divide-y rounded-lg border">
                    {openItems.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.product?.name ?? "Product"}</p>
                          <p className="font-mono text-xs text-muted-foreground">{item.product?.sku}</p>
                        </div>
                        <p className="shrink-0 text-right tabular-nums">
                          {item.quantity_cases} cs × {money(Number(item.case_price))}
                          <span className="block text-xs text-muted-foreground">
                            {money(Number(item.line_total))}
                          </span>
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center justify-between border-t pt-3 text-base font-semibold">
                  <span>Merchandise total</span>
                  <span className="tabular-nums">{money(Number(openOrder.subtotal))}</span>
                </div>
                {Number(openOrder.freight_amount) > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Freight</span>
                    <span className="tabular-nums">{money(Number(openOrder.freight_amount))}</span>
                  </div>
                )}
                {openOrder.status === "submitted" && (
                  <p className="flex items-center gap-1.5 rounded-lg bg-secondary/60 p-2.5 text-xs text-muted-foreground">
                    <XCircle className="size-3.5 shrink-0" aria-hidden />
                    Woleslare confirms submitted orders and requests a freight quote before picking begins.
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
