"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Skeleton } from "@zenzoo/ui-web";

/**
 * Shown in the page area the moment a link or row is clicked, until the next page is ready.
 * Roughly a page's shape (a title, then its content) so the real page drops into place.
 */
export default function Loading() {
  const { spacing } = useTheme();
  return (
    <main style={{ padding: spacing[10] }}>
      <Skeleton text="title1" width="28%" style={{ marginBottom: spacing[6] }} />
      <Skeleton variant="block" height={spacing[16] * 4} />
    </main>
  );
}
