import type { BadgeTone } from "@zenzoo/ui-web";

/** How far a bill or purchase has been paid, as the server works it out. */
export type PaymentStatus = "pending" | "partly_paid" | "paid";

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "To pay",
  partly_paid: "Partly paid",
  paid: "Paid",
};

export const PAYMENT_TONES: Record<PaymentStatus, BadgeTone> = {
  pending: "warning",
  partly_paid: "warning",
  paid: "success",
};
