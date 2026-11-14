/**
 * The one place the POS talks to a receipt printer from. Screens never open a connection
 * themselves - they call `printer`, so Wi-Fi, Bluetooth and USB can each be added behind this
 * seam later without touching a single screen.
 *
 * Today `printer` is a pretend printer (UI stage): it waits a moment and says it worked, so the
 * Settings screen and the Print buttons can be built and tried. The real transports (a TCP socket
 * to IP:9100, Bluetooth, USB - all sending the same ESC/POS bytes) need a native module and a
 * development build, and replace `fakePrinter` below.
 */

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
  /** Send plain-text lines to the printer; it adds the blank lines and the cut itself. */
  print(target: PrinterTarget, lines: string[]): Promise<PrinterResult>;
}

/** Whether the target has what its connection needs, so there is somewhere to print to. */
export function isConfigured(target: PrinterTarget): boolean {
  return target.connection === "wifi" ? target.host.trim() !== "" : target.deviceId !== "";
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

// What the pretend printer "finds". Replaced by a real scan.
const FAKE_DEVICES: Record<Connection, PrinterDevice[]> = {
  wifi: [
    { id: "wifi-1", name: "Epson TM-T82", address: "192.168.1.50" },
    { id: "wifi-2", name: "Kitchen printer", address: "192.168.1.62" },
  ],
  bluetooth: [
    { id: "bt-1", name: "TVS RP 3160 Gold" },
    { id: "bt-2", name: "Epson TM-m30" },
  ],
  usb: [{ id: "usb-1", name: "Xprinter XP-80C" }],
};

const fakePrinter: PrinterService = {
  async scan(connection) {
    await wait(1200);
    return FAKE_DEVICES[connection];
  },

  async print(target, lines) {
    await wait(900);
    if (target.connection === "wifi") {
      const match = IPV4.exec(target.host.trim());
      if (!match || match.slice(1).some((part) => Number(part) > 255)) {
        return { ok: false, error: "That isn't a valid IP address, like 192.168.1.50." };
      }
      // Stands in for "nothing answered at that address", so the error state can be tried.
      if (target.host.trim().endsWith(".99")) {
        return { ok: false, error: "Couldn't reach the printer. Check it is on and on the same Wi-Fi." };
      }
    } else if (target.deviceId === "") {
      return { ok: false, error: "Choose a printer first." };
    }
    if (lines.length === 0) return { ok: false, error: "There is nothing to print." };
    return { ok: true };
  },
};

export const printer: PrinterService = fakePrinter;
