import { spacing } from "@zenzoo/design-tokens";
import type { Metadata } from "next";
import StoresSettings from "../../../../features/settings/StoresSettings";

export const metadata: Metadata = {
  title: "Stores - ZenZoo Admin",
};

export default function StoresPage() {
  return (
    <main style={{ padding: spacing[10] }}>
      <StoresSettings />
    </main>
  );
}
