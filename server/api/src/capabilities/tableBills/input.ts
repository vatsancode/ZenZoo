import { z } from "zod";
import { heldSeconds, kitchenId, kitchenText } from "../kitchen/input";

/** As many as one sale can have. */
const MAX_LINES = 200;

const lineSchema = z.object({
  id: kitchenId,
  itemId: kitchenId,
  variantId: kitchenId,
  name: kitchenText(300).refine((value) => value !== ""),
  /** Whole paise. The counter checks it against its own catalogue before charging. */
  unitPrice: z.number().int().min(0).max(1_000_000_000_00),
  quantity: z.number().int().min(1).max(999_999),
  note: kitchenText(500).default(""),
});
export type TableBillLine = z.infer<typeof lineSchema>;

const lines = z
  .array(lineSchema)
  .max(MAX_LINES)
  .refine((all) => new Set(all.map((line) => line.id)).size === all.length);
const version = z.number().int().min(1).max(1_000_000);
const name = kitchenText(100).refine((value) => value !== "");

export const tableBillSchema = z.object({
  version,
  name,
  heldSeconds,
  lines: lines.refine((all) => all.length > 0),
});
export type TableBillInput = z.infer<typeof tableBillSchema>;

export const takeBackSchema = z.object({ version });

/** The counter may have cancelled every dish, so there can be no lines left. */
export const sendBackSchema = z.object({ version, name, lines });
export type SendBackInput = z.infer<typeof sendBackSchema>;

export const closeSchema = z.object({
  version,
  outcome: z.enum(["paid", "voided"]),
  reason: kitchenText(200).optional(),
});
export type CloseInput = z.infer<typeof closeSchema>;
