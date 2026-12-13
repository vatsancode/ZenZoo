"use client";

import { DEFAULT_BILL_PAPER, type Bill, type BillPaper } from "@zenzoo/pricing";
import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { getCurrentStoreId, listMyStores } from "../../../lib/storeContext";
import { getSale } from "../sales";
import { billOfSale } from "./billOfSale";
import { BILL_FAILED, BILL_PRINTED } from "./printBill";
import PrintedBill from "./PrintedBill";

interface PrintBillPageProps {
  saleId: string;
  /** Open the print box as soon as the bill is ready (used by "Print bill"). */
  auto: boolean;
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; bill: Bill; paper: BillPaper }
  | { kind: "failed"; message: string };

/** Tells the screen that asked for the print (when there is one) how it went. */
function tell(message: { type: string; message?: string }) {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

/** A sale's bill on its own page, laid out for the store's paper. */
export default function PrintBillPage({ saleId, auto }: PrintBillPageProps) {
  const { colors, spacing } = useTheme();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: State;
      try {
        const [sale, stores] = await Promise.all([getSale(saleId), listMyStores()]);
        const storeId = getCurrentStoreId();
        const paper = stores.find((store) => store.id === storeId)?.billPaper ?? DEFAULT_BILL_PAPER;
        if (!sale) next = { kind: "failed", message: "That sale doesn't exist." };
        else if (sale.fromTill) {
          next = { kind: "failed", message: "Till sales are printed by the till." };
        } else next = { kind: "ready", bill: billOfSale(sale), paper };
      } catch {
        next = { kind: "failed", message: "Couldn't load the bill. Please try again." };
      }
      if (cancelled) return;
      setState(next);
      if (next.kind === "failed") tell({ type: BILL_FAILED, message: next.message });
    })();
    return () => {
      cancelled = true;
    };
  }, [saleId]);

  // Once the bill is on the page and its font has loaded, open the print box.
  useEffect(() => {
    if (!auto || state.kind !== "ready") return;
    const done = () => tell({ type: BILL_PRINTED });
    window.addEventListener("afterprint", done, { once: true });
    let opened = false;
    void document.fonts.ready.then(() => {
      if (opened) return;
      opened = true;
      window.print();
      // Some browsers return from print() without an afterprint event.
      setTimeout(done, 500);
    });
    return () => window.removeEventListener("afterprint", done);
  }, [auto, state]);

  if (state.kind === "ready") return <PrintedBill bill={state.bill} paper={state.paper} />;
  return (
    <main
      style={{
        ...textStyle("body"),
        padding: spacing[10],
        color: state.kind === "failed" ? colors.danger : colors.inkMuted,
      }}
      role={state.kind === "failed" ? "alert" : "status"}
    >
      {state.kind === "failed" ? state.message : "Loading the bill..."}
    </main>
  );
}
