import type { Metadata } from "next";
import PrintBillPage from "../../../../features/sales/bill/PrintBillPage";

export const metadata: Metadata = {
  title: "Bill - ZenZoo Admin",
};

/** A sale's printable bill, outside the app's sidebar and header so only the bill prints. */
export default async function SaleBillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ auto?: string }>;
}) {
  const { id } = await params;
  const { auto } = await searchParams;
  return <PrintBillPage saleId={decodeURIComponent(id)} auto={auto === "1"} />;
}
