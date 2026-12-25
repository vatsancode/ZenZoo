import { useToast } from "@zenzoo/ui-native";
import { useRef } from "react";
import { cleanCode, findByCode, type MenuItem, type MenuVariant } from "./menu";

/** The same code read again this soon is the scanner repeating itself, not a second item. */
const CAMERA_REPEAT_MS = 1500;

/**
 * What a barcode does on billing: the item with that SKU goes on the bill, or a short message says
 * why not. Used by the hardware scanner, the camera and an exact code typed in the search box.
 */
export function useScan(add: (item: MenuItem, variant?: MenuVariant) => boolean) {
  const toast = useToast();
  const last = useRef<{ code: string; at: number } | null>(null);

  /** Returns true when the code was an item's. `fromCamera` ignores the same code read twice in a row. */
  function scan(code: string, options?: { fromCamera?: boolean; quiet?: boolean }): boolean {
    const clean = cleanCode(code);
    if (clean === "") return false;
    if (options?.fromCamera) {
      const now = Date.now();
      if (last.current && last.current.code === clean && now - last.current.at < CAMERA_REPEAT_MS) return false;
      last.current = { code: clean, at: now };
    }
    const match = findByCode(clean);
    if (match.kind === "found") {
      // Refused (no new bills right now): whoever refused has said why.
      if (!add(match.item, match.variant)) return true;
      toast.show(`Added ${match.item.variants.length > 1 ? `${match.item.name} (${match.variant.name})` : match.item.name}`, {
        tone: "success",
      });
      return true;
    }
    if (options?.quiet) return false;
    toast.show(
      match.kind === "off" ? `${match.name} is switched off.` : `No item with barcode ${clean}.`,
      { tone: "error" },
    );
    return false;
  }

  return scan;
}
