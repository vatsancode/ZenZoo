import { spacing } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { Suspense } from "react";
import TransactionsTable from "../../../features/transactions/TransactionsTable";

export const metadata: Metadata = {
  title: "Transactions - ZenZoo Admin",
};

export default function TransactionsPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <h1 style={{ ...textStyle("title1"), marginBottom: spacing[6] }}>Transactions</h1>
      {/* The list reads its filters and page from the address. */}
      <Suspense>
        <TransactionsTable />
      </Suspense>
    </main>
  );
}
