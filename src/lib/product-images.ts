import cleaning from "@/assets/cleaning-supplies.jpg";
import tape from "@/assets/packaging-tape.jpg";
import retail from "@/assets/retail-supplies.jpg";
import crates from "@/assets/storage-crates.jpg";

const productImages: Record<string, string> = {
  cleaning,
  tape,
  retail,
  crates,
};

export function productImage(imageKey: string): string {
  return productImages[imageKey] ?? retail;
}