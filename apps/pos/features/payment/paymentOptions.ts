// UI-stage mock with the same shape as the admin till's options (apps/admin/lib/till.ts,
// TillPaymentOptions): the active payment methods and this store's accounts. Replaced by the
// values pulled from the server (and cached on the till for offline use).

export interface PaymentMethod {
  id: string;
  code: string;
  name: string;
}

export interface PaymentAccount {
  id: string;
  code: string;
  name: string;
}

export interface PaymentOptions {
  methods: PaymentMethod[];
  accounts: PaymentAccount[];
}

export const CASH = "CASH";
/** A part of the bill left unpaid, to collect from a known customer later. */
export const ON_ACCOUNT = "ON_ACCOUNT";

export const MOCK_PAYMENT_OPTIONS: PaymentOptions = {
  methods: [
    { id: "pm1", code: CASH, name: "Cash" },
    { id: "pm2", code: "UPI", name: "UPI" },
    { id: "pm3", code: "CARD", name: "Card" },
    { id: "pm4", code: "BANK_TRANSFER", name: "Bank" },
  ],
  accounts: [
    { id: "pa1", code: "CASH_DRAWER", name: "Cash drawer" },
    { id: "pa2", code: "HDFC_CURRENT", name: "HDFC Current Account" },
    { id: "pa3", code: "ICICI_SAVINGS", name: "ICICI Savings Account" },
  ],
};
