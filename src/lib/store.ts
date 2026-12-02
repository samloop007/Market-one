import type { Tables } from "@/integrations/supabase/types";

export const BRAND = {
  name: "Woleslare Pakistan",
  tagline: "Wholesale fashion for Pakistani retailers",
} as const;

export type Product = Tables<"products">;
export type Order = Tables<"orders">;
export type OrderItem = Tables<"order_items">;
export type Profile = Tables<"profiles">;
export type SampleRequest = Tables<"sample_requests">;

export type CartLine = {
  product: Product;
  cases: number;
};

export type CartQuantities = Record<string, number>;

export const MINIMUM_ORDER_VALUE = 25000;

export const FREIGHT_OPTIONS = [
  {
    value: "ltl_freight",
    label: "Standard intercity delivery",
    detail: "Delivery by road courier to your shop or warehouse.",
  },
  {
    value: "ltl_liftgate",
    label: "Express city delivery",
    detail: "Priority delivery within major cities, subject to availability.",
  },
] as const;

export type FreightOption = (typeof FREIGHT_OPTIONS)[number]["value"];

export const PAYMENT_OPTIONS = [
  { value: "invoice", label: "Cash on delivery" },
  { value: "net30", label: "Advance invoice — 7 day terms" },
  { value: "wire", label: "Bank transfer" },
  { value: "card", label: "Credit card" },
] as const;

export type PaymentOption = (typeof PAYMENT_OPTIONS)[number]["value"];

export const ORDER_STATUSES = [
  "submitted",
  "confirmed",
  "invoiced",
  "picking",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  submitted: "Submitted",
  confirmed: "Confirmed",
  invoiced: "Invoiced",
  picking: "Picking",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export function money(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

export function plural(n: number, one: string, many?: string): string {
  return n === 1 ? one : (many ?? `${one}s`);
}
