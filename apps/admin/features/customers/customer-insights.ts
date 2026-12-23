// The shapes of what a customer's page shows from their sales. The server works them out over
// every sale (server/api/src/capabilities/customers/salesInsights.ts).

export interface CreditEntry {
  date: string;
  kind: "issued" | "used";
  /** The return number for credit issued, the invoice number for credit used. */
  reference: string;
  detail: string;
  /** Signed: positive when credit is added to the account, negative when it is spent. */
  amount: number;
}

export interface Preferences {
  /** Where their money goes, biggest first, as a share of what they kept. */
  categories: { name: string; spend: number; share: number }[];
  /** What they buy most, by units kept. */
  items: { name: string; units: number }[];
  /** How they usually pay, most used first. */
  methods: { code: string; count: number; share: number }[];
  /** Discount they usually get, as a percentage of what they were charged before discounts. */
  discountPercent: number;
}
