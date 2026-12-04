import { spacing } from "@zenzoo/design-tokens";
import type { Metadata } from "next";
import SaleAttention from "../../../../features/sales/SaleAttention";

export const metadata: Metadata = {
  title: "Needs attention - ZenZoo Admin",
};

export default function SaleAttentionPage() {
  return (
    <main style={{ padding: spacing[10] }}>
      <SaleAttention />
    </main>
  );
}
