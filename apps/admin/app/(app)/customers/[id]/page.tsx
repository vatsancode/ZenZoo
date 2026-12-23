import type { Metadata } from "next";
import CustomerDetail from "../../../../features/customers/CustomerDetail";

export const metadata: Metadata = {
  title: "Customer - ZenZoo Admin",
};

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <CustomerDetail customerId={decodeURIComponent(id)} />
    </main>
  );
}
