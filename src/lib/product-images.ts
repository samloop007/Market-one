import cleaning from "@/assets/cleaning-supplies.jpg";
import tape from "@/assets/packaging-tape.jpg";
import retail from "@/assets/retail-supplies.jpg";
import crates from "@/assets/storage-crates.jpg";
import mens from "@/assets/mens-clothing.svg";
import women from "@/assets/womens-clothing.svg";
import shalwar from "@/assets/shalwar-kameez.svg";
import unstitched from "@/assets/unstitched-clothing.svg";
import kids from "@/assets/kids-clothing.svg";

const productImages: Record<string, string> = {
  cleaning,
  tape,
  retail,
  crates,
  mens,
  women,
  shalwar,
  unstitched,
  kids,
};

export function productImage(imageKey: string): string {
  return productImages[imageKey] ?? retail;
}