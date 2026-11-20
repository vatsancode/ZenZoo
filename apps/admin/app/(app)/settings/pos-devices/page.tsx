import { spacing } from "@zenzoo/design-tokens";
import type { Metadata } from "next";
import PosDevicesSettings from "../../../../features/settings/PosDevicesSettings";

export const metadata: Metadata = {
  title: "POS devices - ZenZoo Admin",
};

export default function PosDevicesPage() {
  return (
    <main style={{ padding: spacing[10] }}>
      <PosDevicesSettings />
    </main>
  );
}
