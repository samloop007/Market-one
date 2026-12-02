import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Lock,
  Package,
  ShieldCheck,
  ShieldX,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { Header, Footer } from "@/components/storefront/header";
import {
  money,
  ORDER_STATUSES,
  STATUS_LABELS,
  type Order,
  type OrderItem,
  type OrderStatus,
  type Product,
  type Profile,
} from "@/lib/store";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

type RetailerRef = {
  id: string;
  business_name: string | null;
  email: string | null;
  display_name: string | null;
};

type AdminOrder = Order & { retailer?: RetailerRef };

type AdminOrderWithItems = {
  order: AdminOrder;
  items: (OrderItem & {
    product?: {
      id: string;
      sku: string;
      name: string;
      units_per_case: number;
    };
  })[];
};

function orderStatusBadge(status: OrderStatus) {
  switch (status) {
    case "delivered":
      return <Badge className="bg-success/15 text-success">{STATUS_LABELS[status]}</Badge>;
    case "cancelled":
      return <Badge variant="destructive">{STATUS_LABELS[status]}</Badge>;
    case "shipped":
    case "picking":
      return <Badge className="bg-brand text-brand-foreground">{STATUS_LABELS[status]}</Badge>;
    case "invoiced":
    case "confirmed":
      return <Badge variant="outline">{STATUS_LABELS[status]}</Badge>;
    default:
      return <Badge variant="secondary">{STATUS_LABELS[status]}</Badge>;
  }
}

function addressText(addr: unknown): string {
  if (!addr || typeof addr !== "object") return "No address on file.";
  const a = addr as Record<string, string | null | undefined>;
  const parts = [a["business_name"], a["contact_name"], a["address1"], a["address2"], a["city"], a["state"], a["zip"]]
    .map((part) => (part ?? "").trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "No address on file.";
}

function StatCard({
  icon,
  label,
  value,
  detail,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="truncate text-lg font-bold tabular-nums">{value}</p>
          <p className="truncate text-xs text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function ProductCard({
  product,
  busy,
  onSave,
}: {
  product: Product;
  busy: boolean;
  onSave: (patch: {
    stock_cases: number;
    price_1_5: number;
    price_6_20: number;
    price_21_plus: number;
    is_active: boolean;
  }) => Promise<void>;
}) {
  const [stock, setStock] = useState(String(product.stock_cases));
  const [p1, setP1] = useState(String(product.price_1_5));
  const [p2, setP2] = useState(String(product.price_6_20));
  const [p3, setP3] = useState(String(product.price_21_plus));
  const [active, setActive] = useState(product.is_active);

  const parsed = {
    stock_cases: Number(stock),
    price_1_5: Number(p1),
    price_6_20: Number(p2),
    price_21_plus: Number(p3),
    is_active: active,
  };
  const dirty =
    parsed.stock_cases !== product.stock_cases ||
    parsed.price_1_5 !== Number(product.price_1_5) ||
    parsed.price_6_20 !== Number(product.price_6_20) ||
    parsed.price_21_plus !== Number(product.price_21_plus) ||
    active !== product.is_active;
  const valid =
    Number.isInteger(parsed.stock_cases) &&
    parsed.stock_cases >= 0 &&
    parsed.price_1_5 > 0 &&
    parsed.price_6_20 > 0 &&
    parsed.price_21_plus > 0;

  const onSaveClick = async () => {
    if (!valid) {
      toast.error("Stock must be a whole number and prices must be positive.");
      return;
    }
    await onSave(parsed);
  };

  return (
    <Card className={active ? "" : "opacity-70"}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
        <div className="min-w-0 pr-3">
          <CardTitle className="truncate text-base">{product.name}</CardTitle>
          <CardDescription>
            <span className="font-mono text-xs">{product.sku}</span> · {product.category} ·{" "}
            {product.units_per_case} / case · {product.cases_per_pallet} cases / pallet
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Label htmlFor={`active-${product.id}`} className="text-xs text-muted-foreground">
            Live
          </Label>
          <Switch
            id={`active-${product.id}`}
            checked={active}
            onCheckedChange={setActive}
            aria-label={`${product.name} visible in catalog`}
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor={`stock-${product.id}`} className="text-xs">
              Stock (cases)
            </Label>
            <Input
              id={`stock-${product.id}`}
              inputMode="numeric"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              aria-label={`${product.name} stock in cases`}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`p1-${product.id}`} className="text-xs">
              $ / case (1–5)
            </Label>
            <Input
              id={`p1-${product.id}`}
              inputMode="decimal"
              value={p1}
              onChange={(e) => setP1(e.target.value)}
              aria-label={`${product.name} price 1 to 5 cases`}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`p2-${product.id}`} className="text-xs">
              $ / case (6–20)
            </Label>
            <Input
              id={`p2-${product.id}`}
              inputMode="decimal"
              value={p2}
              onChange={(e) => setP2(e.target.value)}
              aria-label={`${product.name} price 6 to 20 cases`}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`p3-${product.id}`} className="text-xs">
              $ / case (21+)
            </Label>
            <Input
              id={`p3-${product.id}`}
              inputMode="decimal"
              value={p3}
              onChange={(e) => setP3(e.target.value)}
              aria-label={`${product.name} price 21 plus cases`}
            />
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Suggested retail {money(product.suggested_retail)} / case
          </p>
          <Button size="sm" disabled={!dirty || busy || !valid} onClick={() => void onSaveClick()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function AdminPage() {
  const { user } = useSession();
  const { profile, isAdmin, loading } = useProfile();
  const queryClient = useQueryClient();

  const [openOrderId, setOpenOrderId] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ["admin", "orders"],
    enabled: isAdmin,
    queryFn: async (): Promise<AdminOrderWithItems[]> => {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("*, retailer:profiles(id, business_name, email, display_name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = (orders ?? []) as AdminOrder[];
      if (list.length === 0) return [];
      const ids = list.map((o) => o.id);
      const { data: items, error: itemsError } = await supabase
        .from("order_items")
        .select("*, product:products(id, sku, name, units_per_case)")
        .in("order_id", ids);
      if (itemsError) throw itemsError;
      return list.map((order) => ({
        order,
        items: (items ?? []).filter((item) => item.order_id === order.id),
      }));
    },
  });

  const retailersQuery = useQuery({
    queryKey: ["admin", "profiles"],
    enabled: isAdmin,
    queryFn: async (): Promise<Profile[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });

  const productsQuery = useQuery({
    queryKey: ["admin", "products"],
    enabled: isAdmin,
    queryFn: async (): Promise<Product[]> => {
      const { data, error } = await supabase.from("products").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as Product[];
    },
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin"] });

  const setOrderStatus = useMutation({
    mutationFn: async ({ orderId, status }: { orderId: string; status: OrderStatus }) => {
      const { error } = await supabase.rpc("admin_update_order_status", {
        p_order_id: orderId,
        p_status: status,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, vars) => {
      toast.success(`Order ${vars.orderId.slice(0, 8).toUpperCase()} marked ${STATUS_LABELS[vars.status].toLowerCase()}`);
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  const setRetailerStatus = useMutation({
    mutationFn: async ({
      profileId,
      status,
    }: {
      profileId: string;
      status: "approved" | "rejected";
    }) => {
      const { error } = await supabase.rpc("approve_retailer", {
        p_profile_id: profileId,
        p_status: status,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.status === "approved" ? "Retailer verified" : "Application declined",
      );
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  const saveProduct = useMutation({
    mutationFn: async (patch: {
      id: string;
      stock_cases: number;
      price_1_5: number;
      price_6_20: number;
      price_21_plus: number;
      is_active: boolean;
    }) => {
      const { error } = await supabase
        .from("products")
        .update({
          stock_cases: patch.stock_cases,
          price_1_5: patch.price_1_5,
          price_6_20: patch.price_6_20,
          price_21_plus: patch.price_21_plus,
          is_active: patch.is_active,
        })
        .eq("id", patch.id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Product saved");
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main
          id="main"
          className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center"
        >
          <Lock className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">Admin sign-in required</h1>
          <p className="text-sm text-muted-foreground">
            The store dashboard is limited to {`Woleslare`} owner accounts.
          </p>
          <Button asChild>
            <Link to="/admin-login">Admin sign in</Link>
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  if (loading || !profile) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          <Skeleton className="h-10 w-56" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <Skeleton className="h-96 w-full" />
        </main>
        <Footer />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main
          id="main"
          className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center"
        >
          <ShieldX className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">This area is for store owners</h1>
          <p className="text-sm text-muted-foreground">
            Your account is a retailer account. Your orders and trade details live in your
            account page.
          </p>
          <Button asChild>
            <Link to="/account">Go to my account</Link>
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  const orders = ordersQuery.data ?? [];
  const retailers = retailersQuery.data ?? [];
  const products = productsQuery.data ?? [];
  const openOrders = orders.filter((entry) =>
    ["submitted", "confirmed", "invoiced", "picking", "shipped"].includes(entry.order.status),
  );
  const pendingRetailers = retailers.filter((r) => r.status === "pending");
  const totalStock = products.reduce((sum, p) => sum + (p.is_active ? p.stock_cases : 0), 0);
  const openOrder = openOrderId
    ? orders.find((entry) => entry.order.id === openOrderId)
    : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Boxes className="size-5" aria-hidden />
            Store dashboard
          </h1>
          <Badge className="bg-brand text-brand-foreground">Store owner</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            icon={<ClipboardList className="size-5" aria-hidden />}
            label="Open orders"
            value={String(openOrders.length)}
            detail={`${orders.length} total on file`}
          />
          <StatCard
            icon={<Store className="size-5" aria-hidden />}
            label="Retailers pending review"
            value={String(pendingRetailers.length)}
            detail={`${retailers.length} accounts registered`}
          />
          <StatCard
            icon={<Package className="size-5" aria-hidden />}
            label="Cases in stock"
            value={totalStock.toLocaleString("en-US")}
            detail={`${products.filter((p) => p.is_active).length} products live in catalog`}
          />
        </div>

        <Tabs defaultValue="orders">
          <TabsList>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="retailers">Retailers</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
          </TabsList>

          <TabsContent value="orders" className="space-y-4">
            {ordersQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : ordersQuery.isError ? (
              <Card>
                <CardContent className="p-6 text-sm text-destructive">
                  Orders could not be loaded. Refresh the page to try again.
                </CardContent>
              </Card>
            ) : orders.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
                  <Truck className="size-8 text-muted-foreground/40" aria-hidden />
                  <p className="font-medium">No orders yet</p>
                  <p className="text-sm text-muted-foreground">
                    Wholesale orders submitted by retailers will appear here.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Order</TableHead>
                          <TableHead>Retailer</TableHead>
                          <TableHead className="text-right">Cases</TableHead>
                          <TableHead className="text-right">Subtotal</TableHead>
                          <TableHead>Payment</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map(({ order }) => (
                          <TableRow key={order.id} className="cursor-pointer" onClick={() => setOpenOrderId(order.id)}>
                            <TableCell>
                              <span className="font-mono text-xs font-medium">
                                {order.id.slice(0, 8).toUpperCase()}
                              </span>
                              <p className="text-xs text-muted-foreground">
                                {format(new Date(order.created_at), "MMM d, yyyy · h:mm a")}
                              </p>
                            </TableCell>
                            <TableCell>
                              <p className="text-sm">
                                {order.retailer?.business_name ||
                                  order.retailer?.display_name ||
                                  "Retailer"}
                              </p>
                              {order.retailer?.email ? (
                                <p className="text-xs text-muted-foreground">{order.retailer.email}</p>
                              ) : null}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{order.total_cases}</TableCell>
                            <TableCell className="text-right font-medium tabular-nums">
                              {money(Number(order.subtotal))}
                            </TableCell>
                            <TableCell className="text-xs uppercase tracking-wide text-muted-foreground">
                              {order.payment_option}
                            </TableCell>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              <Select
                                value={order.status}
                                onValueChange={(value) =>
                                  setOrderStatus.mutate({
                                    orderId: order.id,
                                    status: value as OrderStatus,
                                  })
                                }
                              >
                                <SelectTrigger aria-label={`Status for order ${order.id.slice(0, 8).toUpperCase()}`} className="h-8 w-36">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {ORDER_STATUSES.map((status) => (
                                    <SelectItem key={status} value={status}>
                                      {STATUS_LABELS[status]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="retailers" className="space-y-4">
            {retailersQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : retailersQuery.isError ? (
              <Card>
                <CardContent className="p-6 text-sm text-destructive">
                  Retailer accounts could not be loaded. Refresh the page to try again.
                </CardContent>
              </Card>
            ) : retailers.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
                  <Store className="size-8 text-muted-foreground/40" aria-hidden />
                  <p className="font-medium">No retailer accounts yet</p>
                  <p className="text-sm text-muted-foreground">
                    Accounts opened through the sign-up form appear here for verification.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Business</TableHead>
                          <TableHead>Contact</TableHead>
                          <TableHead>Store type</TableHead>
                          <TableHead>Joined</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {retailers.map((retailer) => (
                          <TableRow key={retailer.id}>
                            <TableCell>
                              <p className="text-sm font-medium">
                                {retailer.business_name || retailer.display_name || "—"}
                              </p>
                              <p className="font-mono text-xs text-muted-foreground">
                                {retailer.resale_tax_id ? `Tax ID ${retailer.resale_tax_id}` : "No tax ID"}
                              </p>
                            </TableCell>
                            <TableCell>
                              <p className="text-xs">{retailer.email}</p>
                              <p className="text-xs text-muted-foreground">{retailer.business_phone}</p>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {retailer.store_type || "—"}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {format(new Date(retailer.created_at), "MMM d, yyyy")}
                            </TableCell>
                            <TableCell>
                              {retailer.status === "approved" ? (
                                <Badge className="bg-success/15 text-success">
                                  <ShieldCheck className="mr-1 size-3" aria-hidden />
                                  Verified
                                </Badge>
                              ) : retailer.status === "rejected" ? (
                                <Badge variant="destructive">
                                  <ShieldX className="mr-1 size-3" aria-hidden />
                                  Declined
                                </Badge>
                              ) : (
                                <Badge className="bg-amber-500/15 text-amber-600">
                                  <Clock3 className="mr-1 size-3" aria-hidden />
                                  Pending
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                {retailer.status !== "approved" ? (
                                  <Button
                                    size="sm"
                                    disabled={setRetailerStatus.isPending}
                                    onClick={() =>
                                      setRetailerStatus.mutate({
                                        profileId: retailer.id,
                                        status: "approved",
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="mr-1 size-3.5" aria-hidden />
                                    Verify
                                  </Button>
                                ) : null}
                                {retailer.status !== "rejected" ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={setRetailerStatus.isPending}
                                    onClick={() =>
                                      setRetailerStatus.mutate({
                                        profileId: retailer.id,
                                        status: "rejected",
                                      })
                                    }
                                  >
                                    <XCircle className="mr-1 size-3.5" aria-hidden />
                                    Decline
                                  </Button>
                                ) : null}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="inventory" className="space-y-4">
            {productsQuery.isLoading ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Skeleton className="h-52" />
                <Skeleton className="h-52" />
              </div>
            ) : productsQuery.isError ? (
              <Card>
                <CardContent className="p-6 text-sm text-destructive">
                  Inventory could not be loaded. Refresh the page to try again.
                </CardContent>
              </Card>
            ) : products.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 p-10 text-center">
                  <Package className="size-8 text-muted-foreground/40" aria-hidden />
                  <p className="font-medium">No products yet</p>
                  <p className="text-sm text-muted-foreground">
                    Products you add to the catalog will appear here for stock and pricing.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    busy={saveProduct.isPending}
                    onSave={async (patch) => {
                      await saveProduct.mutateAsync({ id: product.id, ...patch });
                    }}
                  />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <Footer />

      <Dialog open={Boolean(openOrder)} onOpenChange={(open) => setOpenOrderId(open ? openOrder?.order.id ?? null : null)}>
        {openOrder ? (
          <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm">{openOrder.order.id.slice(0, 8).toUpperCase()}</span>
                {orderStatusBadge(openOrder.order.status as OrderStatus)}
              </DialogTitle>
              <p className="text-xs text-muted-foreground">
                {format(new Date(openOrder.order.created_at), "EEEE, MMMM d, yyyy · h:mm a")} ·{" "}
                {openOrder.order.retailer?.business_name ||
                  openOrder.order.retailer?.display_name ||
                  "Retailer"}
                {openOrder.order.retailer?.email ? ` · ${openOrder.order.retailer.email}` : ""}
              </p>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Freight</p>
                  <p className="font-medium">{openOrder.order.shipping_method === "ltl_liftgate" ? "Express city delivery" : "Standard nationwide delivery"}</p>
                  <p className="text-xs text-muted-foreground">
                    Quote {openOrder.order.freight_quote_status} · {money(Number(openOrder.order.freight_amount))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Payment</p>
                  <p className="font-medium uppercase tracking-wide">{openOrder.order.payment_option}</p>
                  <p className="text-xs text-muted-foreground">{openOrder.order.payment_status.replace(/_/g, " ")}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Load</p>
                  <p className="font-medium">
                    {openOrder.order.total_cases} cases · {openOrder.order.total_pallets} pallets
                  </p>
                  <p className="text-xs text-muted-foreground">{Number(openOrder.order.total_weight_kg).toLocaleString("en-US")} kg</p>
                </div>
              </div>

              <div className="rounded-lg border p-3 text-sm">
                <p className="text-xs text-muted-foreground">Delivery address</p>
                <p className="mt-1">{addressText(openOrder.order.delivery_address)}</p>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Line items
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-right">Cases</TableHead>
                        <TableHead className="text-right">$ / case</TableHead>
                        <TableHead className="text-right">Line total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {openOrder.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <p className="text-sm">{item.product?.name ?? "Product"}</p>
                            <p className="font-mono text-xs text-muted-foreground">{item.product?.sku}</p>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{item.quantity_cases}</TableCell>
                          <TableCell className="text-right tabular-nums">{money(Number(item.case_price))}</TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{money(Number(item.line_total))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="mt-2 flex justify-end text-sm">
                  <span className="text-muted-foreground">Subtotal </span>
                  <span className="ml-2 font-semibold tabular-nums">{money(Number(openOrder.order.subtotal))}</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Update status to move this order through fulfillment.
                </p>
                <Select
                  value={openOrder.order.status}
                  onValueChange={(value) =>
                    setOrderStatus.mutate({
                      orderId: openOrder.order.id,
                      status: value as OrderStatus,
                    })
                  }
                >
                  <SelectTrigger aria-label="Update order status" className="h-9 w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORDER_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
