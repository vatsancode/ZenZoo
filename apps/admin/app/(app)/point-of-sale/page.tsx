import type { Metadata } from "next";
import PosLayoutHost from "../../../features/point-of-sale/PosLayoutHost";

export const metadata: Metadata = {
  title: "Point of Sale - ZenZoo Admin",
};

export default function PointOfSalePage() {
  return (
    <main style={{ padding: "var(--page-padding)" }}>
      <PosLayoutHost />
    </main>
  );
}
