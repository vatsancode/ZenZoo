import {
  checkStoreDetails,
  cleanStoreDetails,
  EMPTY_STORE_DETAILS,
  type StoreDetails,
} from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";

/** What a request may carry for a store's address, phone and email. Anything missing counts as empty. */
export type StoreDetailsInput = Partial<Record<keyof StoreDetails, unknown>>;

/** Reads, tidies and checks the details; throws the first problem as a sentence for the person. */
export function cleanedStoreDetails(input: StoreDetailsInput): StoreDetails {
  const raw = { ...EMPTY_STORE_DETAILS };
  for (const key of Object.keys(raw) as (keyof StoreDetails)[]) {
    const value = input[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string") throw new UserFacingError("The store details aren't valid.");
    raw[key] = value;
  }
  const details = cleanStoreDetails(raw);
  const problem = Object.values(checkStoreDetails(details))[0];
  if (problem) throw new UserFacingError(problem);
  return details;
}

/** The database columns for a store's details. Empty optional fields are stored as nothing. */
export function detailsColumns(details: StoreDetails) {
  return {
    address_line1: details.addressLine1,
    address_line2: details.addressLine2 || null,
    city: details.city,
    state_code: details.stateCode,
    pin_code: details.pinCode,
    phone: details.phone || null,
    email: details.email || null,
  };
}

/** The columns as they come back from the database, as a StoreDetails (empty for a store with none). */
export function detailsFromRow(row: {
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state_code: string | null;
  pin_code: string | null;
  phone: string | null;
  email: string | null;
}): StoreDetails {
  return {
    addressLine1: row.address_line1 ?? "",
    addressLine2: row.address_line2 ?? "",
    city: row.city ?? "",
    stateCode: row.state_code ?? "",
    pinCode: row.pin_code ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
  };
}

export const DETAILS_SELECT = {
  address_line1: true,
  address_line2: true,
  city: true,
  state_code: true,
  pin_code: true,
  phone: true,
  email: true,
} as const;
