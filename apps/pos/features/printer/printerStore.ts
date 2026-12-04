import { useSyncExternalStore } from "react";
import { readDeviceSetting, saveDeviceSetting } from "../../services/local-db";
import {
  DEFAULT_AREA,
  DEFAULT_PORT,
  forgetPrinterLinks,
  isConfigured,
  MAX_AREA,
  MIN_AREA,
  type Connection,
  type PrinterTarget,
  type TextSize,
} from "../../services/printer";

// The printer chosen for THIS device (a till picks its own printer; it is not a store setting).
// Saved on the tablet, so it survives closing the app and app updates.

export interface PrinterSettings extends PrinterTarget {
  /** Print the receipt as soon as a sale completes. */
  autoPrint: boolean;
  /** Kick the cash drawer plugged into the printer when a cash sale's receipt prints. */
  openDrawer: boolean;
}

const SETTING_KEY = "printer";

const DEFAULTS: PrinterSettings = {
  connection: "wifi",
  host: "",
  port: DEFAULT_PORT,
  deviceId: "",
  deviceName: "",
  columns: DEFAULT_AREA,
  textSize: "normal",
  autoPrint: false,
  openDrawer: false,
};

let settings: PrinterSettings = DEFAULTS;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => settings;

const CONNECTIONS: Connection[] = ["wifi", "bluetooth", "usb"];
const SIZES: TextSize[] = ["small", "normal", "large"];

/** Saved settings from an older app version may miss fields or hold bad values: fill and fix them. */
export function cleanPrinterSettings(saved: Partial<PrinterSettings> | null): PrinterSettings {
  if (!saved || typeof saved !== "object") return DEFAULTS;
  const text = (value: unknown, fallback: string) => (typeof value === "string" ? value : fallback);
  const columns = Number(saved.columns);
  const port = Number(saved.port);
  return {
    connection: CONNECTIONS.includes(saved.connection as Connection) ? (saved.connection as Connection) : DEFAULTS.connection,
    host: text(saved.host, ""),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT,
    deviceId: text(saved.deviceId, ""),
    deviceName: text(saved.deviceName, ""),
    columns: Number.isInteger(columns) ? Math.min(Math.max(columns, MIN_AREA), MAX_AREA) : DEFAULT_AREA,
    textSize: SIZES.includes(saved.textSize as TextSize) ? (saved.textSize as TextSize) : "normal",
    autoPrint: saved.autoPrint === true,
    openDrawer: saved.openDrawer === true,
  };
}

let loading: Promise<void> | null = null;

/** Reads the saved printer once, when the app opens. */
export function loadPrinterSettings(): Promise<void> {
  loading ??= readDeviceSetting<Partial<PrinterSettings>>(SETTING_KEY)
    .then((saved) => {
      settings = cleanPrinterSettings(saved);
      listeners.forEach((listener) => listener());
    })
    .catch((error) => console.error("[printer] couldn't read saved printer:", error));
  return loading;
}

export function getPrinterSettings(): PrinterSettings {
  return settings;
}

export function updatePrinterSettings(patch: Partial<PrinterSettings>) {
  const before = settings;
  settings = { ...settings, ...patch };
  listeners.forEach((listener) => listener());
  // A different printer: close the link kept open to the old one.
  if (
    before.connection !== settings.connection ||
    before.host !== settings.host ||
    before.port !== settings.port ||
    before.deviceId !== settings.deviceId
  ) {
    forgetPrinterLinks().catch(() => undefined);
  }
  saveDeviceSetting(SETTING_KEY, settings).catch((error) =>
    console.error("[printer] couldn't save printer settings:", error),
  );
}

export function usePrinterSettings(): PrinterSettings & { configured: boolean } {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { ...current, configured: isConfigured(current) };
}
