// "Print bill": opens the browser's print box for a saved sale without leaving the screen. The bill
// page loads in a hidden frame and prints itself (docs/admin-bill-printing-plan.md).

const FRAME_ID = "zenzoo-bill-print";
const GIVE_UP_MS = 30_000;

export const BILL_PRINTED = "zenzoo:bill-printed";
export const BILL_FAILED = "zenzoo:bill-failed";

/** The page that shows a sale's bill. With auto, it opens the print box as soon as it is ready. */
export function billPath(saleId: string, auto = false): string {
  return `/print/sales/${encodeURIComponent(saleId)}${auto ? "?auto=1" : ""}`;
}

/**
 * Opens the print box for a sale's bill. Resolves once the print box has closed (printed or
 * cancelled: the browser doesn't say which); rejects with a sentence for the person when the bill
 * couldn't be shown.
 */
export function printSaleBill(saleId: string): Promise<void> {
  document.getElementById(FRAME_ID)?.remove();
  const frame = document.createElement("iframe");
  frame.id = FRAME_ID;
  frame.title = "Bill";
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, {
    position: "fixed",
    right: "0",
    bottom: "0",
    width: "0",
    height: "0",
    border: "0",
  });

  return new Promise((resolve, reject) => {
    const finish = (error?: string) => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      // Left a moment, so the print box has fully let go of the frame.
      setTimeout(() => frame.remove(), 1000);
      if (error) reject(new Error(error));
      else resolve();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; message?: string } | null;
      if (data?.type === BILL_PRINTED) finish();
      if (data?.type === BILL_FAILED) finish(data.message ?? "Couldn't open the bill.");
    };
    const timer = setTimeout(
      () => finish("The bill took too long to open. Please try again."),
      GIVE_UP_MS,
    );
    window.addEventListener("message", onMessage);
    frame.src = billPath(saleId, true);
    document.body.appendChild(frame);
  });
}
