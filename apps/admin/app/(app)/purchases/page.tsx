import { spacing } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { Suspense } from "react";
import PurchasesTable from "../../../features/purchases/PurchasesTable";

export const metadata: Metadata = {
  title: "Purchases - ZenZoo Admin",
};

export default function PurchasesPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <h1 style={{ ...textStyle("title1"), marginBottom: spacing[6] }}>Purchases</h1>
      {/* The list reads its search and page from the address. */}
      <Suspense>
        <PurchasesTable />
      </Suspense>
    </main>
  );
}
