import { spacing } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import type { Metadata } from "next";
import { Suspense } from "react";
import ExpensesTable from "../../../features/expenses/ExpensesTable";

export const metadata: Metadata = {
  title: "Expenses - ZenZoo Admin",
};

export default function ExpensesPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <h1 style={{ ...textStyle("title1"), marginBottom: spacing[6] }}>Expenses</h1>
      {/* The list reads its search, filters and page from the address. */}
      <Suspense>
        <ExpensesTable />
      </Suspense>
    </main>
  );
}
