// A store's GST details and the checks on them, shared so Admin and the server refuse exactly the
// same things (docs/gst-plan.md).

export const GST_NAME_MAX = 200;
export const GST_ADDRESS_MAX = 300;

export interface GstDetails {
  enabled: boolean;
  gstin: string;
  businessName: string;
  /** The typed registered address. Used on bills only while addressSame is off. */
  address: string;
  /** "Same as store address": bills carry the store's own address, and follow it when it changes. */
  addressSame: boolean;
}

export type GstErrors = Partial<Record<"gstin" | "businessName" | "address", string>>;

const STATES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

/** The state a GSTIN belongs to, from its first two digits, once they are typed. */
export function gstState(gstin: string): string | null {
  return STATES[gstin.slice(0, 2)] ?? null;
}

/** A state's name from its GST code ("33" is Tamil Nadu), or null for a code that isn't one. */
export function stateName(code: string): string | null {
  return STATES[code] ?? null;
}

/** Every state, by name, for a dropdown. The code is what gets saved. */
export const STATE_OPTIONS: { code: string; name: string }[] = Object.entries(STATES)
  .map(([code, name]) => ({ code, name }))
  .sort((a, b) => a.name.localeCompare(b.name));

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th character, worked out from the first 14. */
function checkCharacter(first14: string): string {
  let sum = 0;
  [...first14].forEach((char, index) => {
    const product = ALPHABET.indexOf(char) * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  });
  return ALPHABET[(36 - (sum % 36)) % 36]!;
}

function gstinProblem(gstin: string): string | null {
  if (gstin.length !== 15) return "A GSTIN has 15 characters.";
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) || !gstState(gstin)) {
    return "This isn't a GSTIN. Check it against the certificate.";
  }
  if (checkCharacter(gstin.slice(0, 14)) !== gstin[14]) {
    return "A character is wrong somewhere. Check it against the certificate.";
  }
  return null;
}

/**
 * Everything is needed while GST is on. While it is off, only a GSTIN that was typed is checked.
 * With "same as store address" on, the typed address isn't needed; checkGstForStore() checks that
 * the store has one instead.
 */
export function checkGst(details: GstDetails): GstErrors {
  const errors: GstErrors = {};
  const gstin = details.gstin.trim();
  const businessName = details.businessName.trim();
  const address = details.address.trim();

  if (gstin) {
    const problem = gstinProblem(gstin);
    if (problem) errors.gstin = problem;
  } else if (details.enabled) {
    errors.gstin = "Enter the GSTIN.";
  }

  if (businessName.length > GST_NAME_MAX) {
    errors.businessName = `Keep the name to ${GST_NAME_MAX} characters.`;
  } else if (details.enabled && !businessName) {
    errors.businessName = "Enter the registered business name.";
  }

  if (address.length > GST_ADDRESS_MAX) {
    errors.address = `Keep the address to ${GST_ADDRESS_MAX} characters.`;
  } else if (details.enabled && !details.addressSame && !address) {
    errors.address = "Enter the address.";
  }
  return errors;
}

// GST on an item (docs/gst-plan.md): a rate per variant, an HSN code per product.

/** Why this isn't a usable GST rate, or null: 0 to 100, with up to two decimals. */
export function gstRateProblem(rate: unknown): string | null {
  if (typeof rate !== "number" || !Number.isFinite(rate)) return "Enter the GST rate.";
  if (rate < 0 || rate > 100) return "GST must be between 0 and 100%.";
  if (Number(rate.toFixed(2)) !== rate) return "GST can have two decimals at most.";
  return null;
}

/** Why this isn't an HSN code, or null. Empty is fine: the code is optional. */
export function hsnProblem(code: string): string | null {
  const value = code.trim();
  return value === "" || /^(\d{4}|\d{6}|\d{8})$/.test(value)
    ? null
    : "An HSN code has 4, 6 or 8 digits.";
}
