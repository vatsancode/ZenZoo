import { useState } from "react";
import { useToast } from "../../components/Toast";
import { effectiveColumns, printer } from "../../services/printer";
import { getPrinterSettings, usePrinterSettings } from "../printer/printerStore";
import { DEFAULT_TEMPLATE, type ReceiptData } from "./receipt";
import { renderReceiptText } from "./receiptText";

/**
 * Prints a receipt on this till's printer and tells the cashier how it went. With no printer
 * set up it points to Settings instead of failing quietly.
 */
export function usePrint() {
  const settings = usePrinterSettings();
  const toast = useToast();
  const [printing, setPrinting] = useState(false);

  /** The receipt as lines at this printer's width - what the preview shows and the printer prints. */
  const linesFor = (data: ReceiptData) =>
    renderReceiptText(data, DEFAULT_TEMPLATE, effectiveColumns(settings.columns, settings.textSize));

  async function print(data: ReceiptData): Promise<boolean> {
    if (printing) return false;
    // Read the latest settings, in case auto-print fires right after they were changed.
    const target = getPrinterSettings();
    if (!settings.configured) {
      // No jump to Settings from here: this can be the "Sale complete" popup, and leaving it
      // would leave the finished bill on the till.
      toast.show("No printer set up yet. Add one in Settings, from the menu.", { tone: "error" });
      return false;
    }
    setPrinting(true);
    const result = await printer.print(target, renderReceiptText(data, DEFAULT_TEMPLATE, effectiveColumns(target.columns, target.textSize)));
    setPrinting(false);
    if (result.ok) {
      toast.show(`Receipt ${data.number} sent to the printer.`, { tone: "success" });
      return true;
    }
    toast.show(result.error, { tone: "error" });
    return false;
  }

  return {
    print,
    printing,
    linesFor,
    /** Characters per line after the text size is applied - what the lines are laid out to. */
    columns: effectiveColumns(settings.columns, settings.textSize),
    /** The print area, so the preview paper stays the same width while text size changes. */
    areaColumns: settings.columns,
    settings,
  };
}
