import { notFound } from "next/navigation";
import type { ReactNode } from "react";

export default function StyleGuideLayout({ children }: { children: ReactNode }) {
  // Style guide is hidden for now. Remove this line to bring the page back.
  notFound();
  return children;
}
