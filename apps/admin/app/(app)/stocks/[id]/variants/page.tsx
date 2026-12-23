import type { Metadata } from "next";
import VariantsTable from "../../../../../features/stocks/VariantsTable";

export const metadata: Metadata = {
  title: "Variants - ZenZoo Admin",
};

export default async function VariantsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <VariantsTable productId={decodeURIComponent(id)} />
    </main>
  );
}
