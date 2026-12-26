/**
 * The one place the POS talks to a receipt printer from. Screens never open a connection
 * themselves - they call `printer`.
 *
 * Receipts go out as ESC/POS bytes (escpos.ts) through the app's own native module
 * (modules/zenzoo-devices): a socket to IP:9100 on Wi-Fi, classic Bluetooth, or USB. The link to
 * the printer stays open between receipts, so the next one prints without connecting again. Expo
 * Go and the web preview have no native module: there printing says it needs the ZenZoo POS app.
 */

import { Platform } from "react-native";
import { devices, type LinkKind } from "../../modules/zenzoo-devices";
import { encodeReceipt, toBase64, type PrintLine } from "./escpos";

export { toPrintable, type PrintLine } from "./escpos";

export type Connection = "wifi" | "bluetooth" | "usb";

export const CONNECTION_LABEL: Record<Connection, string> = {
  wifi: "Wi-Fi",
  bluetooth: "Bluetooth",
  usb: "USB cable",
};

/**
 * How much of the line the receipt may use, as characters per line at normal text size. People
 * are never asked the paper size: they print a test receipt and widen or narrow this until it fits.
 * It starts narrow (safe on both small and standard rolls) so nothing is cut off the first time.
 */
export const DEFAULT_AREA = 32;
export const MIN_AREA = 24;
export const MAX_AREA = 64;
export const AREA_STEP = 2;

export type TextSize = "small" | "normal" | "large";

export const TEXT_SIZE_LABEL: Record<TextSize, string> = {
  small: "Small",
  normal: "Normal",
  large: "Large",
};

/**
 * Characters per line once the text size is applied: small text fits more on a line (the printer's
 * smaller font), large text fits fewer (double width). The receipt is laid out to this many
 * characters, so the preview and the printout always agree.
 */
export function effectiveColumns(area: number, textSize: TextSize): number {
  if (textSize === "small") return Math.round((area * 4) / 3);
  if (textSize === "large") return Math.max(Math.floor(area / 2), 12);
  return area;
}

export const DEFAULT_PORT = 9100;

/** A printer found by scanning (Bluetooth or USB). */
export interface PrinterDevice {
  id: string;
  name: string;
  /** Wi-Fi: where it was found on the shop network, e.g. 192.168.1.50. */
  address?: string;
}

/** Where to reach the printer. Which fields matter depends on `connection`. */
export interface PrinterTarget {
  connection: Connection;
  /** Wi-Fi: the printer's address on the shop network, e.g. 192.168.1.50. */
  host: string;
  port: number;
  /** Bluetooth / USB: the device chosen from a scan. */
  deviceId: string;
  deviceName: string;
  /** The print area: characters per line at normal text size. */
  columns: number;
  textSize: TextSize;
}

export type PrinterResult = { ok: true } | { ok: false; error: string };

export interface PrinterService {
  /**
   * Look for printers. Wi-Fi looks across the shop network for anything answering on the printer
   * port; Bluetooth lists paired printers; USB lists plugged-in ones. A printer on another network,
   * or one with its port switched off, is not found - the address can still be typed in by hand.
   */
  scan(connection: Connection): Promise<PrinterDevice[]>;
  /** Send receipt lines to the printer; it adds the blank lines and the cut itself. */
  print(target: PrinterTarget, lines: PrintLine[]): Promise<PrinterResult>;
}

/** Whether the target has what its connection needs, so there is somewhere to print to. */
export function isConfigured(target: PrinterTarget): boolean {
  return target.connection === "wifi" ? target.host.trim() !== "" : target.deviceId !== "";
}

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export const NEEDS_APP =
  "Printing needs the ZenZoo POS app on this tablet. It doesn't work in Expo Go or a browser.";

/** Bluetooth printers drop data sent faster than they print, so it goes in small pieces. */
const BLUETOOTH_CHUNK = 512;
const BLUETOOTH_PAUSE_MS = 15;
const CONNECT_TIMEOUT_MS = 4000;
const STATUS_TIMEOUT_MS = 500;
const SCAN_TIMEOUT_MS = 400;

const LINK: Record<Connection, LinkKind> = { wifi: "tcp", bluetooth: "bluetooth", usb: "usb" };

function linkOf(target: PrinterTarget): { kind: LinkKind; address: string; port: number } {
  return target.connection === "wifi"
    ? { kind: "tcp", address: target.host.trim(), port: target.port || DEFAULT_PORT }
    : { kind: LINK[target.connection], address: target.deviceId, port: 0 };
}

/** Whether `host` is a valid IPv4 address such as 192.168.1.50. */
export function isValidHost(host: string): boolean {
  const match = IPV4.exec(host.trim());
  return match !== null && match.slice(1).every((part) => Number(part) <= 255);
}

/** The cashier-facing reason, from the native module's error. */
export function reasonOf(error: unknown): string {
  const full = error instanceof Error ? error.message : String(error);
  // Expo puts "Call to function ... has been rejected. → Caused by: " in front of the reason.
  const message = full.split("Caused by: ").pop() ?? "";
  // Messages from ZenzooDevicesModule.kt are already written for the cashier.
  return message.trim() !== "" ? message : "The printer didn't answer. Check it and print again.";
}

/** What a status reply means for the cashier, or null when the printer is fine. */
export function statusProblem(state: {
  coverOpen: boolean;
  paperOut: boolean;
  error: boolean;
} | null): string | null {
  if (!state) return null;
  if (state.paperOut) return "The printer is out of paper. Load a roll and print again.";
  if (state.coverOpen) return "The printer's cover is open. Close it and print again.";
  if (state.error) return "The printer has a fault. Switch it off and on, then print again.";
  return null;
}

// One job at a time: a second receipt waits for the first, so two receipts never mix on the paper.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job);
  queue = next.catch(() => undefined);
  return next;
}

export interface PrintJob {
  lines: PrintLine[];
  /** Kick the cash drawer plugged into the printer. */
  openDrawer?: boolean;
}

const realPrinter: PrinterService = {
  async scan(connection) {
    if (!devices || Platform.OS === "web") throw new Error(NEEDS_APP);
    if (connection === "wifi") {
      const hosts = await devices.networkScan(DEFAULT_PORT, SCAN_TIMEOUT_MS);
      return hosts.map((host) => ({ id: host, name: `Printer at ${host}`, address: host }));
    }
    if (connection === "bluetooth") {
      if (!(await devices.hasBluetoothPermission()) && !(await devices.requestBluetoothPermission())) {
        throw new Error("Allow ZenZoo POS to use Bluetooth (Nearby devices) to find the printer.");
      }
      return devices.bondedBluetooth();
    }
    return devices.usbDevices();
  },

  print(target, lines) {
    return printJob(target, { lines });
  },
};

/** Prints one receipt. The sale is already saved, so a failure only needs "Print again". */
export function printJob(target: PrinterTarget, job: PrintJob): Promise<PrinterResult> {
  return oneAtATime(async (): Promise<PrinterResult> => {
    if (!devices || Platform.OS === "web") return { ok: false, error: NEEDS_APP };
    if (target.connection === "wifi" && !isValidHost(target.host)) {
      return { ok: false, error: "That isn't a valid IP address, like 192.168.1.50." };
    }
    if (target.connection !== "wifi" && target.deviceId === "") {
      return { ok: false, error: "Choose a printer first." };
    }
    if (job.lines.length === 0) return { ok: false, error: "There is nothing to print." };

    const link = linkOf(target);
    const bytes = encodeReceipt(job.lines, { size: target.textSize, openDrawer: job.openDrawer });
    const bluetooth = link.kind === "bluetooth";
    try {
      await devices.send(
        link.kind,
        link.address,
        link.port,
        toBase64(bytes),
        bluetooth ? BLUETOOTH_CHUNK : 0,
        bluetooth ? BLUETOOTH_PAUSE_MS : 0,
        CONNECT_TIMEOUT_MS,
      );
    } catch (error) {
      // A send that failed may leave the printer's state readable: say why, if it tells us.
      const problem = statusProblem(
        await devices.status(link.kind, link.address, link.port, STATUS_TIMEOUT_MS).catch(() => null),
      );
      return { ok: false, error: problem ?? reasonOf(error) };
    }
    // Printers take the bytes even with no paper, so ask afterwards (where they can answer).
    const problem = statusProblem(
      await devices.status(link.kind, link.address, link.port, STATUS_TIMEOUT_MS).catch(() => null),
    );
    return problem ? { ok: false, error: problem } : { ok: true };
  });
}

/** Closes kept-open printer links, e.g. after a different printer is chosen. */
export async function forgetPrinterLinks(): Promise<void> {
  await devices?.disconnectAll().catch(() => undefined);
}

export const printer: PrinterService = realPrinter;
