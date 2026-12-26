import { z } from "zod";

const MAX_ITEMS = 200;
const DAY_SECONDS = 24 * 60 * 60;

/** Text for the kitchen to read: cut to fit rather than refused, so a long note never stops food. */
export const kitchenText = (max: number) =>
  z.string().transform((value) => value.replaceAll("\u0000", "").trim().slice(0, max));
const filled = (max: number) => kitchenText(max).refine((value) => value !== "");

/** Any id in the usual shape, in lower case as the database gives it back. */
export const kitchenId = z.guid().transform((value) => value.toLowerCase());

/** How long a change waited on the tablet for a connection. Not a time: its clock may be wrong. */
export const heldSeconds = z
  .number()
  .default(0)
  .transform((value) => Math.min(Math.max(value, 0), DAY_SECONDS));

const itemSchema = z.object({
  id: kitchenId,
  variantId: kitchenId.optional(),
  /** What a kitchen screen filters by. */
  category: z.object({ id: kitchenId, name: filled(100) }).optional(),
  name: filled(300),
  quantity: z.number().min(0.001).max(999_999),
  note: kitchenText(500).default(""),
});

export const kitchenOrderSchema = z.object({
  id: kitchenId,
  billId: kitchenId,
  billName: filled(100),
  number: z.number().int().min(1).max(9999),
  heldSeconds,
  items: z
    .array(itemSchema)
    .min(1)
    .max(MAX_ITEMS)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length),
});
export type KitchenOrderInput = z.infer<typeof kitchenOrderSchema>;

export const kitchenTickSchema = z.object({ done: z.boolean() });

/** Which of an order's items a request is about. */
export const kitchenItemsSchema = z.object({
  itemIds: z.array(kitchenId).min(1).max(MAX_ITEMS),
});

export const kitchenBillSchema = z
  .object({ name: filled(100).optional(), paid: z.literal(true).optional() })
  .refine((bill) => bill.name !== undefined || bill.paid !== undefined);
