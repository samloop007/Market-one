import { SlidersHorizontal, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type CatalogFilters = {
  category: string | null;
  inStockOnly: boolean;
  minCases: number;
  packaging: "any" | "case" | "pallet";
};

export const DEFAULT_FILTERS: CatalogFilters = {
  category: null,
  inStockOnly: false,
  minCases: 1,
  packaging: "any",
};

export function filtersActive(filters: CatalogFilters): boolean {
  return (
    filters.category !== null ||
    filters.inStockOnly ||
    filters.minCases > 1 ||
    filters.packaging !== "any"
  );
}

type SidebarProps = {
  categories: string[];
  filters: CatalogFilters;
  onChange: (next: Partial<CatalogFilters>) => void;
  onClear: () => void;
  resultCount: number;
};

export function FilterSidebar({ categories, filters, onChange, onClear, resultCount }: SidebarProps) {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters
        </h2>
        {filtersActive(filters) && (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={onClear}>
            <X aria-hidden />
            Clear all
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {resultCount} {resultCount === 1 ? "product" : "products"} match
      </p>

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Category
        </legend>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => onChange({ category: null })}
            className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm ${
              filters.category === null
                ? "bg-brand-muted font-medium text-secondary-foreground"
                : "hover:bg-secondary"
            }`}
          >
            All categories
          </button>
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onChange({ category })}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm ${
                filters.category === category
                  ? "bg-brand-muted font-medium text-secondary-foreground"
                  : "hover:bg-secondary"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Stock
        </legend>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox
            checked={filters.inStockOnly}
            onCheckedChange={(checked) => onChange({ inStockOnly: checked === true })}
            aria-label="In stock only"
          />
          In stock only
        </label>
      </fieldset>

      <fieldset>
        <legend className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span>Order from</span>
          <Badge variant="secondary" className="normal-case">
            {filters.minCases}+ cases
          </Badge>
        </legend>
        <Slider
          value={[filters.minCases]}
          min={1}
          max={50}
          step={1}
          onValueChange={(value) => {
            const v = value[0];
            if (typeof v === "number") onChange({ minCases: v });
          }}
          aria-label="Minimum order size in cases"
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          Show products you can order {filters.minCases} cases or more of in one line.
        </p>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Packaging
        </legend>
        <Select
          value={filters.packaging}
          onValueChange={(v) => onChange({ packaging: v as CatalogFilters["packaging"] })}
        >
          <SelectTrigger aria-label="Packaging type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Case or pallet</SelectItem>
            <SelectItem value="case">Case quantities</SelectItem>
            <SelectItem value="pallet">Pallet-friendly loads</SelectItem>
          </SelectContent>
        </Select>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Pallet-friendly shows products that fill a pallet in reasonable case runs.
        </p>
      </fieldset>
    </div>
  );
}
