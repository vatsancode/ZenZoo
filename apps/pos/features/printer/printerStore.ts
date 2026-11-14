import { useSyncExternalStore } from "react";
import {
  DEFAULT_AREA,
  DEFAULT_PORT,
  isConfigured,
  type PrinterTarget,
} from "../../services/printer";

// The printer chosen for THIS device (a till picks its own printer; it is not a store setting).
// UI stage: kept in memory. Later it is saved on the device so it survives closing the app.

export interface PrinterSettings extends PrinterTarget {
  /** Print the receipt as soon as a sale completes. */
  autoPrint: boolean;
}

let settings: PrinterSettings = {
  connection: "wifi",
  host: "",
  port: DEFAULT_PORT,
  deviceId: "",
  deviceName: "",
  columns: DEFAULT_AREA,
  textSize: "normal",
  autoPrint: false,
};
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => settings;

export function getPrinterSettings(): PrinterSettings {
  return settings;
}

export function updatePrinterSettings(patch: Partial<PrinterSettings>) {
  settings = { ...settings, ...patch };
  listeners.forEach((listener) => listener());
}

export function usePrinterSettings(): PrinterSettings & { configured: boolean } {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { ...current, configured: isConfigured(current) };
}
