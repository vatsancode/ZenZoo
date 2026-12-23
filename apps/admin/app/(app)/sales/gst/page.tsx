import type { Metadata } from "next";
import GstReportView from "../../../../features/sales/GstReportView";

export const metadata: Metadata = {
  title: "GST report - ZenZoo Admin",
};

export default function GstReportPage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <GstReportView />
    </main>
  );
}
