// A store's address, phone and email, and the checks on them, shared so Admin and the server
// refuse exactly the same things (docs/store-address-plan.md).

import { GST_ADDRESS_MAX, checkGst, stateName, type GstDetails, type GstErrors } from "./gst";

export const ADDRESS_LINE_MAX = 100;
export const CITY_MAX = 60;
export const EMAIL_MAX = 200;

export interface StoreDetails {
  addressLine1: string;
  addressLine2: string;
  city: string;
  /** The state's GST code, e.g. "33" for Tamil Nadu. Words come from stateName(). */
  stateCode: string;
  pinCode: string;
  /** Optional, any country. */
  phone: string;
  /** Optional. */
  email: string;
}

export type StoreDetailsErrors = Partial<Record<keyof StoreDetails, string>>;

export const EMPTY_STORE_DETAILS: StoreDetails = {
  addressLine1: "",
  addressLine2: "",
  city: "",
  stateCode: "",
  pinCode: "",
  phone: "",
  email: "",
};

const tidy = (value: string) =>
  value
    .replaceAll("\u0000", "")
    .trim()
    .replace(/\s+/g, " ");

/**
 * What gets saved: spaces tidied, and a phone number stripped to its digits (with a leading +
 * kept). Run this before checking, and save what it returns.
 */
export function cleanStoreDetails(raw: StoreDetails): StoreDetails {
  const phone = raw.phone.trim();
  const digits = phone.replace(/\D/g, "");
  return {
    addressLine1: tidy(raw.addressLine1),
    addressLine2: tidy(raw.addressLine2),
    city: tidy(raw.city),
    stateCode: raw.stateCode.trim(),
    pinCode: raw.pinCode.replace(/\s/g, ""),
    phone: digits ? (phone.startsWith("+") ? `+${digits}` : digits) : "",
    email: raw.email.trim().toLowerCase(),
  };
}

/** The address is needed; phone and email only when typed. Checks cleaned details. */
export function checkStoreDetails(details: StoreDetails): StoreDetailsErrors {
  const errors: StoreDetailsErrors = {};

  if (!details.addressLine1) errors.addressLine1 = "Enter the address.";
  else if ([...details.addressLine1].length > ADDRESS_LINE_MAX) {
    errors.addressLine1 = `Keep the address to ${ADDRESS_LINE_MAX} characters.`;
  }
  if ([...details.addressLine2].length > ADDRESS_LINE_MAX) {
    errors.addressLine2 = `Keep this to ${ADDRESS_LINE_MAX} characters.`;
  }

  if (!details.city) errors.city = "Enter the city.";
  else if ([...details.city].length > CITY_MAX) {
    errors.city = `Keep the city to ${CITY_MAX} characters.`;
  }

  if (!details.stateCode) errors.stateCode = "Choose the state.";
  else if (!stateName(details.stateCode)) errors.stateCode = "Choose a state from the list.";

  if (!details.pinCode) errors.pinCode = "Enter the PIN code.";
  else if (!/^[1-9]\d{5}$/.test(details.pinCode)) {
    errors.pinCode = "A PIN code has 6 digits and doesn't start with 0.";
  }

  if (details.phone) {
    const digits = details.phone.replace(/\D/g, "").length;
    if (digits < 6 || digits > 15) errors.phone = "A phone number has 6 to 15 digits.";
  }

  if (details.email) {
    if (details.email.length > EMAIL_MAX) errors.email = `Keep the email to ${EMAIL_MAX} characters.`;
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email)) {
      errors.email = "This doesn't look like an email address.";
    }
  }
  return errors;
}

/** The address as bills print it, in up to two lines. Empty when there is no address. */
export function addressLines(details: StoreDetails): string[] {
  if (!details.addressLine1) return [];
  const first = [details.addressLine1, details.addressLine2].filter(Boolean).join(", ");
  const state = stateName(details.stateCode);
  const second = `${[details.city, state].filter(Boolean).join(", ")} ${details.pinCode}`.trim();
  return [first, second];
}

/**
 * The address a GST bill carries: the store's own address while "same as store address" is on,
 * otherwise the typed one. Empty when the chosen one is missing.
 */
export function gstBillAddress(gst: GstDetails, store: StoreDetails): string {
  if (!gst.addressSame) return gst.address.trim();
  return storeAddressText(store);
}

/**
 * The store's address as one line, as a sale keeps it. The sale's column holds GST_ADDRESS_MAX
 * characters; a full store address fits except at the very longest, where the end is cut rather
 * than the sale refused.
 */
export function storeAddressText(store: StoreDetails): string {
  return addressLines(store).join(", ").slice(0, GST_ADDRESS_MAX);
}

/** checkGst(), plus: "same as store address" needs the store to have an address. */
export function checkGstForStore(gst: GstDetails, store: StoreDetails): GstErrors {
  const errors = checkGst(gst);
  if (gst.enabled && gst.addressSame && !errors.address && !gstBillAddress(gst, store)) {
    errors.address = "This store has no address yet. Add it in Edit store, or type one here.";
  }
  return errors;
}
