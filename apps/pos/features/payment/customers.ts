import type { Paise } from "@zenzoo/pricing";

// UI-stage mock of the store's customers. Replaced by the customers pulled onto the till.

export interface PosCustomer {
  id: string;
  name: string;
  phone: string;
  /** What they already owe on account. */
  owes: Paise;
}

export const WALK_IN_ID = "walk-in";
export const WALK_IN_NAME = "Walk-in customer";

export const MOCK_CUSTOMERS: PosCustomer[] = [
  { id: "c1", name: "Ravi K.", phone: "98450 11223", owes: 0 },
  { id: "c2", name: "Priya S.", phone: "98860 44551", owes: 45000 },
  { id: "c3", name: "Meena Traders", phone: "99000 77881", owes: 0 },
  { id: "c4", name: "Kavya R.", phone: "90080 33210", owes: 0 },
];
