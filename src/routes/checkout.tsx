import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, Lock, Package, Truck } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/components/storefront/session-provider";
import { useProfile } from "@/hooks/use-profile";
import { useCart } from "@/components/storefront/cart-provider";
import { openAuthModal } from "@/components/storefront/auth-modal";
import { Header, Footer } from "@/components/storefront/header";
import { casePrice, summarizeCart } from "@/lib/wholesale";
import { productImage } from "@/lib/product-images";
import {
  BRAND,
  FREIGHT_OPTIONS,
  money,
  PAYMENT_OPTIONS,
  type FreightOption,
  type PaymentOption,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/checkout")({
  component: CheckoutPage,
});

type DeliveryForm = {
  business_name: string;
  contact_name: string;
  contact_phone: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  notes: string;
};

function CheckoutPage() {
  const { user } = useSession();
  const { profile, isAdmin, loading } = useProfile();
  const { lines, clear, count } = useCart();
  const [freight, setFreight] = useState<FreightOption>("ltl_freight");
  const [payment, setPayment] = useState<PaymentOption>("invoice");
  const [form, setForm] = useState<DeliveryForm>({
    business_name: profile?.business_name ?? "",
    contact_name: "",
    contact_phone: profile?.business_phone ?? "",
    address1: "",
    address2: "",
    city: "",
    state: "",
    zip: "",
    notes: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof DeliveryForm, string>>>({});
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  const summary = summarizeCart(lines);
  const ready = summary.subtotal >= 25000 && summary.cases > 0;
  const canOrder = Boolean(user && (isAdmin || profile?.status === "approved"));

  const submit = useMutation({
    mutationFn: async () => {
      const items = lines.map((line) => ({
        product_id: line.product.id,
        cases: line.cases,
      }));
      const deliveryAddress = {
        business_name: form.business_name.trim(),
        contact_name: form.contact_name.trim(),
        contact_phone: form.contact_phone.trim(),
        address1: form.address1.trim(),
        address2: form.address2.trim(),
        city: form.city.trim(),
        state: form.state.trim().toUpperCase(),
        zip: form.zip.trim(),
        notes: form.notes.trim(),
      };
      const { data, error } = await supabase.rpc("submit_bulk_order", {
        p_items: items,
        p_shipping_method: freight,
        p_payment_method: payment,
        p_delivery_address: deliveryAddress,
      });
      if (error) throw new Error(error.message);
      return data as string;
    },
    onSuccess: (orderId) => {
      setPlacedOrderId(orderId);
      clear();
      toast.success("Order submitted");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const set = (key: keyof DeliveryForm, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const validate = (): boolean => {
    const errors: Partial<Record<keyof DeliveryForm, string>> = {};
    if (!form.address1.trim()) errors.address1 = "Street address is required";
    if (!form.city.trim()) errors.city = "City is required";
    if (!form.state.trim()) errors.state = "Province is required";
    if (!form.zip.trim()) errors.zip = "Postal code is required";
    if (!form.contact_phone.trim()) errors.contact_phone = "Phone for the delivery contact is required";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error("Check the highlighted delivery fields");
      return;
    }
    submit.mutate();
  };

  if (placedOrderId) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-success/15">
            <CheckCircle2 className="size-7 text-success" aria-hidden />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">Order submitted</h1>
          <p className="text-sm text-muted-foreground">
            Order <span className="font-mono font-medium text-foreground">{placedOrderId.slice(0, 8).toUpperCase()}</span>{" "}
            is in the queue. {BRAND.name} confirms every order, requests a freight quote, and
            follows up on your {PAYMENT_OPTIONS.find((p) => p.value === payment)?.label.toLowerCase()} payment.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/account">View order history</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link to="/" search={{ q: undefined }}>
                Keep shopping
              </Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
          <Lock className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">Sign in to check out</h1>
          <p className="text-sm text-muted-foreground">
            Wholesale checkout is for verified trade accounts. Your cart is saved for this device.
          </p>
          <Button onClick={() => openAuthModal("signin")}>Sign in</Button>
        </main>
        <Footer />
      </div>
    );
  }

  if (!loading && !canOrder) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
          <Lock className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">
            {profile?.status === "rejected" ? "Trade application declined" : "Your trade account is being verified"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {profile?.status === "rejected"
              ? "You cannot place wholesale orders. Contact the store team if you believe this is a mistake."
              : "Complete your trade details and Woleslare will verify your resale account. Checkout unlocks the moment you are approved."}
          </p>
          <Button asChild>
            <Link to="/account">Trade account details</Link>
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  if (count === 0) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Header />
        <main id="main" className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-24 text-center">
          <Package className="size-10 text-muted-foreground/50" aria-hidden />
          <h1 className="text-xl font-bold">Nothing to check out</h1>
          <p className="text-sm text-muted-foreground">
            Add cases to your order in the catalog or the quick order pad first.
          </p>
          <Button asChild>
            <Link to="/" search={{ q: undefined }}>
              Browse the catalog
            </Link>
          </Button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">Checkout</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review your {count}-case order, choose freight and payment terms, and send it to {BRAND.name}.
          </p>
        </div>

        <form onSubmit={onSubmit} className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            {/* 1 — load */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">1 · Your load</CardTitle>
                <CardDescription>
                  {summary.cases} cases · {Math.ceil(summary.pallets)} pallets ·{" "}
                  {summary.weightKg.toLocaleString("en-US", { maximumFractionDigits: 0 })} kg estimated.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {lines.map(({ product, cases }) => (
                    <li key={product.id} className="flex items-center gap-3 py-3">
                      <img
                        src={productImage(product.image_key)}
                        alt=""
                        className="size-12 shrink-0 rounded-md border object-cover"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{product.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{product.sku}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {cases >= 21 ? (
                          <Badge className="bg-success/15 text-success">21+</Badge>
                        ) : cases >= 6 ? (
                          <Badge variant="secondary">6–20</Badge>
                        ) : (
                          <Badge variant="secondary">1–5</Badge>
                        )}
                        <p className="w-24 text-right text-sm tabular-nums">
                          {cases} × {money(casePrice(product, cases))}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* 2 — freight + address */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">2 · Delivery</CardTitle>
                <CardDescription>
                  Nationwide road or courier delivery. The carrier and final charge are confirmed after your order is accepted.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <RadioGroup value={freight} onValueChange={(v) => setFreight(v as FreightOption)} className="grid gap-3 sm:grid-cols-2">
                  {FREIGHT_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-muted`}
                    >
                      <span className="flex items-center gap-2">
                        <RadioGroupItem value={option.value} id={`freight-${option.value}`} />
                        <Truck className="size-4" aria-hidden />
                        <span className="font-medium">{option.label}</span>
                      </span>
                      <span className="pl-6 text-xs text-muted-foreground">{option.detail}</span>
                    </label>
                  ))}
                </RadioGroup>

                <Separator />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="co-business">Business name</Label>
                    <Input
                      id="co-business"
                      value={form.business_name}
                      onChange={(e) => set("business_name", e.target.value)}
                      placeholder="Name of your shop or warehouse"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="co-address1">Street address</Label>
                    <Input
                      id="co-address1"
                      value={form.address1}
                      onChange={(e) => set("address1", e.target.value)}
                      className={fieldErrors.address1 ? "border-destructive" : ""}
                      aria-invalid={Boolean(fieldErrors.address1)}
                    />
                    {fieldErrors.address1 && (
                      <p className="text-xs text-destructive">{fieldErrors.address1}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="co-address2">Area / shop number (optional)</Label>
                    <Input
                      id="co-address2"
                      value={form.address2}
                      onChange={(e) => set("address2", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="co-city">City</Label>
                    <Input
                      id="co-city"
                      value={form.city}
                      onChange={(e) => set("city", e.target.value)}
                      className={fieldErrors.city ? "border-destructive" : ""}
                      aria-invalid={Boolean(fieldErrors.city)}
                    />
                    {fieldErrors.city && <p className="text-xs text-destructive">{fieldErrors.city}</p>}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="co-state">Province</Label>
                      <Input
                        id="co-state"
                        value={form.state}
                        onChange={(e) => set("state", e.target.value)}
                        className={fieldErrors.state ? "border-destructive" : ""}
                        aria-invalid={Boolean(fieldErrors.state)}
                      />
                      {fieldErrors.state && (
                        <p className="text-xs text-destructive">{fieldErrors.state}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="co-zip">Postal code</Label>
                      <Input
                        id="co-zip"
                        value={form.zip}
                        onChange={(e) => set("zip", e.target.value)}
                        className={fieldErrors.zip ? "border-destructive" : ""}
                        aria-invalid={Boolean(fieldErrors.zip)}
                      />
                      {fieldErrors.zip && <p className="text-xs text-destructive">{fieldErrors.zip}</p>}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="co-contact-name">Delivery contact</Label>
                    <Input
                      id="co-contact-name"
                      value={form.contact_name}
                      onChange={(e) => set("contact_name", e.target.value)}
                      placeholder="Who receives the truck"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="co-contact-phone">Contact phone</Label>
                    <Input
                      id="co-contact-phone"
                      type="tel"
                      value={form.contact_phone}
                      onChange={(e) => set("contact_phone", e.target.value)}
                      className={fieldErrors.contact_phone ? "border-destructive" : ""}
                      aria-invalid={Boolean(fieldErrors.contact_phone)}
                    />
                    {fieldErrors.contact_phone && (
                      <p className="text-xs text-destructive">{fieldErrors.contact_phone}</p>
                    )}
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="co-notes">Delivery notes (optional)</Label>
                    <Textarea
                      id="co-notes"
                      rows={2}
                      value={form.notes}
                      onChange={(e) => set("notes", e.target.value)}
                      placeholder="Shop hours, landmark, delivery instructions, …"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 3 — payment */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">3 · Payment</CardTitle>
                <CardDescription>
                  B2B payment options for verified Pakistani retailers.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RadioGroup value={payment} onValueChange={(v) => setPayment(v as PaymentOption)} className="grid gap-3 sm:grid-cols-2">
                  {PAYMENT_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand-muted"
                    >
                      <RadioGroupItem value={option.value} id={`payment-${option.value}`} />
                      <CreditCard className="size-4" aria-hidden />
                      <span className="font-medium">{option.label}</span>
                    </label>
                  ))}
                </RadioGroup>
                {payment === "card" && (
                  <p className="mt-3 rounded-lg bg-secondary/60 p-3 text-xs leading-relaxed text-muted-foreground">
                    Card orders are marked <em>card payment pending</em>. {BRAND.name} will send a
                    secure card payment link for the order total once the order is confirmed — the
                    card processor is connected on the store side.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Summary rail */}
          <aside className="lg:sticky lg:top-40">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Order summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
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
                    <dd className="tabular-nums font-medium">
                      {summary.weightKg.toLocaleString("en-US", { maximumFractionDigits: 0 })} kg
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Freight</dt>
                    <dd className="text-xs text-muted-foreground">Quoted on confirmation</dd>
                  </div>
                  <div className="flex justify-between border-t pt-2 text-base font-semibold">
                    <dt>Merchandise</dt>
                    <dd className="tabular-nums">{money(summary.subtotal)}</dd>
                  </div>
                </dl>

                {!ready && (
                  <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700">
                    This order is {money(25000 - summary.subtotal)} under the {money(25000)} wholesale
                    minimum. Add more cases before submitting.
                  </p>
                )}

                <Button type="submit" size="lg" className="w-full" disabled={!ready || submit.isPending}>
                  {submit.isPending ? "Submitting order…" : `Submit order · ${money(summary.subtotal)}`}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Submitting reserves your stock at tiered prices. {BRAND.name} confirms the order
                  and sends your freight quote.
                </p>
              </CardContent>
            </Card>
          </aside>
        </form>
      </main>
      <Footer />
    </div>
  );
}
