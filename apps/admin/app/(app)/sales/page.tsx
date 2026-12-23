import { spacing } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { Suspense } from "react";
import SalesTable from "../../../features/sales/SalesTable";

export const metadata: Metadata = {
  title: "Sales - ZenZoo Admin",
};

export default function SalesPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <h1 style={{ ...textStyle("title1"), marginBottom: spacing[6] }}>Sales</h1>
      {/* The list reads its search and page from the address. */}
      <Suspense>
        <SalesTable />
      </Suspense>
    </main>
  );
}
