// Orders customers place by scanning the table QR code. None reach the till yet: they will be
// pulled from the server (and pushed live while online).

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
