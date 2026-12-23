import type { Metadata } from "next";
import DashboardScreen from "../../components/DashboardScreen";

export const metadata: Metadata = {
  title: "Dashboard - ZenZoo Admin",
};

export default function HomePage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <DashboardScreen />
    </main>
  );
}
