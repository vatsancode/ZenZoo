// UI-stage mock of orders customers placed by scanning the table QR code.
// Replaced by orders pulled from the server (and pushed live while online).

export interface QrOrderLine {
  itemId: string;
  /** May be left out only for an item with a single variant. */
  variantId?: string;
  quantity: number;
  note: string;
}

export interface QrOrder {
  id: string;
  table: string;
  customerName: string;
  placedMinutesAgo: number;
  lines: QrOrderLine[];
}

export const MOCK_QR_ORDERS: QrOrder[] = [
  {
    id: "qr-1",
    table: "Table 4",
    customerName: "Kavya",
    placedMinutesAgo: 1,
    lines: [
      { itemId: "h3", quantity: 2, note: "" },
      { itemId: "s4", quantity: 1, note: "no onions" },
    ],
  },
  {
    id: "qr-2",
    table: "Table 7",
    customerName: "Arjun",
    placedMinutesAgo: 4,
    lines: [
      { itemId: "m1", quantity: 2, note: "" },
      { itemId: "c4", quantity: 2, note: "less sugar" },
      { itemId: "d2", quantity: 1, note: "" },
    ],
  },
  {
    id: "qr-3",
    table: "Table 2",
    customerName: "Nisha",
    placedMinutesAgo: 9,
    lines: [
      { itemId: "h1", quantity: 3, note: "" },
      { itemId: "s1", quantity: 3, note: "" },
    ],
  },
];
