import type { Metadata } from "next";
import { Suspense } from "react";
import DashboardScreen from "../../components/DashboardScreen";

export const metadata: Metadata = {
  title: "Dashboard - ZenZoo Admin",
};

export default function HomePage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      {/* The dashboard reads its tab and dates from the address. */}
      <Suspense>
        <DashboardScreen />
      </Suspense>
    </main>
  );
}
