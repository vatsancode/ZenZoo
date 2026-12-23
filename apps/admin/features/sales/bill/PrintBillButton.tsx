"use client";

import { Button, useToast, type ButtonProps } from "@zenzoo/ui-web";
import { useSingleFlight } from "../../../lib/useSingleFlight";
import { printSaleBill } from "./printBill";

interface PrintBillButtonProps {
  saleId: string;
  variant?: ButtonProps["variant"];
  style?: ButtonProps["style"];
}

/** Opens the browser's print box with the sale's bill, laid out for the store's paper. */
export default function PrintBillButton({
  saleId,
  variant = "secondary",
  style,
}: PrintBillButtonProps) {
  const toast = useToast();
  const { busy, run } = useSingleFlight();
  return (
    <Button
      type="button"
      variant={variant}
      style={style}
      loading={busy}
      onClick={() =>
        run(async () => {
          try {
            await printSaleBill(saleId);
          } catch (error) {
            toast.show(error instanceof Error ? error.message : "Couldn't open the bill.", {
              tone: "error",
            });
          }
        })
      }
    >
      Print bill
    </Button>
  );
}
