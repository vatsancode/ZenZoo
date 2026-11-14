import type { Paise } from "@zenzoo/pricing";

/** 123456 paise -> "₹1,234.56"; whole rupees drop the decimals. Indian digit grouping. */
export function formatRupees(paise: Paise): string {
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = String(Math.floor(abs / 100));
  const fraction = abs % 100;

  const grouped =
    rupees.length > 3
      ? `${rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${rupees.slice(-3)}`
      : rupees;

  return `${negative ? "-" : ""}₹${grouped}${fraction ? `.${String(fraction).padStart(2, "0")}` : ""}`;
}
