import type { Tables } from "@/integrations/supabase/types";

export type WholesaleProduct = Tables<"products">;

export type CartLine = {
  product: WholesaleProduct;
  cases: number;
};

export type CartSummary = {
  cases: number;
  units: number;
  pallets: number;
  weightKg: number;
  subtotal: number;
};

export type CartQuantities = Record<string, number>;

export const MINIMUM_ORDER_VALUE = 25000;
export const CART_STORAGE_KEY = "woleslare-pakistan-cart-v1";

export function casePrice(product: WholesaleProduct, cases: number): number {
  if (cases >= 21) return product.price_21_plus;
  if (cases >= 6) return product.price_6_20;
  return product.price_1_5;
}

export function summarizeCart(lines: CartLine[]): CartSummary {
  return lines.reduce<CartSummary>(
    (summary, line) => {
      const count = Math.max(0, Math.floor(line.cases));
      return {
        cases: summary.cases + count,
        units: summary.units + count * line.product.units_per_case,
        pallets: summary.pallets + Math.ceil(count / line.product.cases_per_pallet),
        weightKg: summary.weightKg + count * line.product.case_weight_kg,
        subtotal: summary.subtotal + casePrice(line.product, count) * count,
      };
    },
    { cases: 0, units: 0, pallets: 0, weightKg: 0, subtotal: 0 },
  );
}

export function meetsMinimumOrder(subtotal: number): boolean {
  return subtotal >= MINIMUM_ORDER_VALUE;
}

export function minimumOrderProgress(subtotal: number): number {
  return Math.min(100, Math.max(0, (subtotal / MINIMUM_ORDER_VALUE) * 100));
}

export type QuickOrderIssue = { line: string; reason: string };
export type QuickOrderParse = { matches: CartLine[]; issues: QuickOrderIssue[] };

export function parseQuickOrder(input: string, products: WholesaleProduct[]): QuickOrderParse {
  const productBySku = new Map(products.map((product) => [product.sku.toUpperCase(), product]));
  const requested = new Map<string, { product: WholesaleProduct; cases: number; line: string }>();
  const issues: QuickOrderIssue[] = [];

  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const parts = line.split(/[\s,;\t]+/).filter(Boolean);
    const sku = parts[0]?.toUpperCase();
    const quantity = parts[1] ? Number(parts[1]) : Number.NaN;
    const product = sku ? productBySku.get(sku) : undefined;

    if (!product) {
      issues.push({ line, reason: "SKU not found" });
      continue;
    }
    if (parts.length !== 2 || !Number.isInteger(quantity) || quantity <= 0) {
      issues.push({ line, reason: "Enter a SKU and a positive whole case quantity" });
      continue;
    }

    const current = requested.get(product.id);
    const combinedCases = (current?.cases ?? 0) + quantity;
    if (combinedCases < product.min_cases) {
      issues.push({ line, reason: `Minimum is ${product.min_cases} cases` });
      continue;
    }
    if (combinedCases > product.stock_cases) {
      issues.push({ line, reason: `Only ${product.stock_cases} cases are in stock` });
      continue;
    }
    requested.set(product.id, { product, cases: combinedCases, line });
  }

  return {
    matches: Array.from(requested.values(), ({ product, cases }) => ({ product, cases })),
    issues,
  };
}

export function parseCartQuantities(value: string | null): CartQuantities {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: CartQuantities = {};
    for (const [productId, count] of Object.entries(parsed)) {
      if (typeof count === "number" && Number.isInteger(count) && count > 0) {
        result[productId] = count;
      }
    }
    return result;
  } catch {
    return {};
  }
}