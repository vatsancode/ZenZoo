import { ToastProvider } from "@zenzoo/ui-native";
import type { ReactNode } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The shared toast, kept clear of the status bar and notch on this device. */
export function PosToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ToastProvider topInset={insets.top}>{children}</ToastProvider>;
}
