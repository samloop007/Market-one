import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, ClipboardList, Copy, Download, TriangleAlert } from "lucide-react";

import { useProducts } from "@/hooks/use-products";
import { useCart } from "@/components/storefront/cart-provider";
import { parseQuickOrder } from "@/lib/wholesale";
import { money } from "@/lib/store";
import { Header, Footer } from "@/components/storefront/header";
import { OrderDock } from "@/components/storefront/order-dock";
import { CartDrawer } from "@/components/storefront/cart-drawer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/quick-order")({
  component: QuickOrderPage,
});

function QuickOrderPage() {
  const { products, isLoading } = useProducts();
  const { add, quantities } = useCart();
  const [input, setInput] = useState("");
  const [applied, setApplied] = useState<{ added: number; skipped: number } | null>(null);

  const example = useMemo(() => {
    const lines = products.slice(0, 3).map((p) => `${p.sku} ${p.min_cases}`);
    return lines.join("\n");
  }, [products]);

  const preview = useMemo(() => parseQuickOrder(input, products), [input, products]);

  const apply = () => {
    const added = preview.matches.length;
    const skipped = preview.issues.length;
    for (const match of preview.matches) {
      add(match.product.id, match.cases);
    }
    setApplied({ added, skipped });
    if (added > 0) toast.success(`${added} ${added === 1 ? "line" : "lines"} added to your order`);
  };

  const loadExample = () => {
    setInput(example);
    setApplied(null);
  };

  const copySkus = async () => {
    try {
      await navigator.clipboard.writeText(products.map((p) => p.sku).join("\n"));
      toast.success("All SKUs copied");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-6 sm:px-6">
        <div className="mb-6">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <ClipboardList className="size-5" aria-hidden />
            Quick order pad
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Reordering stock? Paste <code className="rounded bg-secondary px-1 py-0.5 font-mono text-xs">SKU cases</code> per
            line — one line per product. Quantities merge with your cart and price by volume tier.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Paste your reorder list</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  aria-label="Quick order lines, one SKU and quantity per line"
                  rows={7}
                  placeholder={"PKG-TP-048 12\nCLN-MF-012 6\nSTR-CR-024 3"}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setApplied(null);
                  }}
                  className="font-mono text-sm"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={apply} disabled={isLoading || preview.matches.length === 0}>
                    Add {preview.matches.length > 0 ? preview.matches.length : ""}{" "}
                    {preview.matches.length === 1 ? "line" : "lines"} to order
                  </Button>
                  <Button variant="outline" size="sm" onClick={loadExample} disabled={isLoading}>
                    Load example
                  </Button>
                  {input.trim() && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setInput("");
                        setApplied(null);
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>
                {applied && (
                  <p className="text-sm text-muted-foreground">
                    {applied.added} line{applied.added === 1 ? "" : "s"} added
                    {applied.skipped > 0 ? `, ${applied.skipped} skipped (see issues)` : ""}. Your order cart updated below.
                  </p>
                )}
              </CardContent>
            </Card>

            {preview.issues.length > 0 && (
              <Alert variant="destructive">
                <TriangleAlert className="size-4" aria-hidden />
                <AlertTitle>{preview.issues.length} line{preview.issues.length === 1 ? "" : "s"} need attention</AlertTitle>
                <AlertDescription>
                  <ul className="mt-1 list-inside list-disc space-y-0.5 font-mono text-xs">
                    {preview.issues.map((issue, i) => (
                      <li key={i}>
                        {issue.line} — {issue.reason}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {preview.matches.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Will be added</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>SKU</TableHead>
                        <TableHead className="text-right">Cases</TableHead>
                        <TableHead className="text-right">Tier price</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.matches.map(({ product, cases }) => (
                        <TableRow key={product.id}>
                          <TableCell className="font-medium">{product.name}</TableCell>
                          <TableCell className="font-mono text-xs">{product.sku}</TableCell>
                          <TableCell className="text-right tabular-nums">{cases}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(
                              cases >= 21
                                ? Number(product.price_21_plus)
                                : cases >= 6
                                  ? Number(product.price_6_20)
                                  : Number(product.price_1_5),
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </div>

          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">All SKUs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {isLoading
                    ? Array.from({ length: 8 }, (_, i) => (
                        <span key={i} className="h-5 w-20 animate-pulse rounded bg-muted" />
                      ))
                    : products.map((p) => (
                        <Badge
                          key={p.id}
                          variant={quantities[p.id] ? "default" : "secondary"}
                          className="font-mono"
                        >
                          {p.sku}
                        </Badge>
                      ))}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => void copySkus()} disabled={isLoading}>
                    <Copy aria-hidden />
                    Copy all SKUs
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <a
                      href={
                        "data:text/plain;charset=utf-8," +
                        encodeURIComponent(products.map((p) => `${p.sku} ${p.min_cases}`).join("\n"))
                      }
                      download="woleslare-skus.txt"
                    >
                      <Download aria-hidden />
                      Download
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
            <div className="rounded-lg border bg-secondary/40 p-3 text-xs leading-relaxed text-muted-foreground">
              <p className="flex items-center gap-1.5 font-medium text-foreground">
                <CheckCircle2 className="size-3.5 text-success" aria-hidden />
                Format
              </p>
              <p className="mt-1">
                Each line: <code className="font-mono">SKU</code> then case count, separated by a space or comma.
                Duplicates are merged. Lines under a product minimum or over stock are flagged, not added.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
      <OrderDock />
      <CartDrawer />
    </div>
  );
}
