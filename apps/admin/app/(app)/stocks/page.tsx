import { spacing } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { Suspense } from "react";
import StocksTable from "../../../features/stocks/StocksTable";

export const metadata: Metadata = {
  title: "Stocks - ZenZoo Admin",
};

export default function StocksPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <h1 style={{ ...textStyle("title1"), marginBottom: spacing[6] }}>Stocks</h1>
      {/* The list reads its search and page from the address. */}
      <Suspense>
        <StocksTable />
      </Suspense>
    </main>
  );
}
