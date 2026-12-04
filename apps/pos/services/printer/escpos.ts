/**
 * Turns receipt lines into ESC/POS bytes: the command language almost every receipt printer speaks
 * (Epson TM, TVS, Xprinter, Rugtek, Everycom...). Pure code with no device in it, so it is tested
 * byte for byte (scripts in the build notes) without a printer.
 *
 * The lines are already laid out to the paper width (receiptText.ts), so this file never wraps or
 * centres: it only picks the font, bolds a few lines, feeds and cuts. What the preview shows is
 * what prints.
 */

export type PrintSize = "small" | "normal" | "large";

/** One receipt line. A plain string prints as normal text. */
export type PrintLine = string | { text: string; bold?: boolean };

export interface EncodeOptions {
  size: PrintSize;
  /** Blank lines fed before the cut, so the last line clears the cutter. Default 4. */
  feedLines?: number;
  /** Cut the paper at the end (printers without a cutter ignore it). Default true. */
  cut?: boolean;
  /** Kick the cash drawer plugged into the printer. Default false. */
  openDrawer?: boolean;
}

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

export const CMD = {
  /** Reset the printer to its own defaults, so nothing left from another app affects us. */
  init: [ESC, 0x40],
  /** Code page 0 (PC437): plain English letters, digits and punctuation look the same everywhere. */
  codePage: [ESC, 0x74, 0x00],
  boldOn: [ESC, 0x45, 0x01],
  boldOff: [ESC, 0x45, 0x00],
  /** Font A is the normal font; font B is the smaller one (more characters per line). */
  fontA: [ESC, 0x4d, 0x00],
  fontB: [ESC, 0x4d, 0x01],
  /** Character size: 0x00 normal, 0x11 double width and double height. */
  sizeNormal: [GS, 0x21, 0x00],
  sizeLarge: [GS, 0x21, 0x11],
  alignLeft: [ESC, 0x61, 0x00],
  /** Feed n lines then a partial cut (leaves a small tab, which most shops prefer). */
  cut: (feed: number) => [GS, 0x56, 0x42, Math.max(0, Math.min(feed, 255))],
  feed: (lines: number) => [ESC, 0x64, Math.max(0, Math.min(lines, 255))],
  /** Pulse on drawer pin 2: on 50 ms (25 x 2), off 250 ms. */
  drawer: [ESC, 0x70, 0x00, 0x19, 0xfa],
} as const;

/** Symbols printers' fonts lack, written the way a shop would write them by hand. */
const REPLACEMENTS: Record<string, string> = {
  "₹": "Rs",
  "‘": "'",
  "’": "'",
  "“": '"',
  "”": '"',
  "–": "-",
  "—": "-",
  "…": "...",
  "•": "*",
  "×": "x",
  " ": " ",
};

/**
 * Plain printable ASCII only. Accented letters lose their accent (é -> e); anything else a printer
 * can't show becomes "?", rather than printing as random symbols. The line keeps its length where
 * it can, so columns stay lined up.
 */
export function toPrintable(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x20 && code < 0x7f) {
      out += char;
      continue;
    }
    const replacement = REPLACEMENTS[char];
    if (replacement !== undefined) {
      out += replacement;
      continue;
    }
    const plain = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    out += plain.length > 0 && /^[\x20-\x7e]+$/.test(plain) ? plain : "?";
  }
  return out;
}

/** The receipt as one block of bytes, sent to the printer in a single write. */
export function encodeReceipt(lines: PrintLine[], options: EncodeOptions): Uint8Array {
  const bytes: number[] = [];
  const push = (part: readonly number[]) => {
    for (const byte of part) bytes.push(byte);
  };

  push(CMD.init);
  push(CMD.codePage);
  push(CMD.alignLeft);
  push(options.size === "small" ? CMD.fontB : CMD.fontA);
  push(options.size === "large" ? CMD.sizeLarge : CMD.sizeNormal);

  for (const line of lines) {
    const text = typeof line === "string" ? line : line.text;
    const bold = typeof line !== "string" && line.bold === true;
    if (bold) push(CMD.boldOn);
    for (const char of toPrintable(text)) bytes.push(char.charCodeAt(0));
    if (bold) push(CMD.boldOff);
    bytes.push(LF);
  }

  // Back to normal size before feeding, so the feed isn't double height on large text.
  push(CMD.sizeNormal);
  const feed = options.feedLines ?? 4;
  if (options.cut ?? true) push(CMD.cut(feed));
  else push(CMD.feed(feed));
  if (options.openDrawer) push(CMD.drawer);
  return Uint8Array.from(bytes);
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Bytes to base64, the way they cross to the native module (no Buffer in React Native). */
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += ALPHABET[(n >> 18) & 63]! + ALPHABET[(n >> 12) & 63]! + ALPHABET[(n >> 6) & 63]! + ALPHABET[n & 63]!;
  }
  const rest = bytes.length - i;
  if (rest === 1) {
    const n = bytes[i]! << 16;
    out += `${ALPHABET[(n >> 18) & 63]!}${ALPHABET[(n >> 12) & 63]!}==`;
  } else if (rest === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out += `${ALPHABET[(n >> 18) & 63]!}${ALPHABET[(n >> 12) & 63]!}${ALPHABET[(n >> 6) & 63]!}=`;
  }
  return out;
}
