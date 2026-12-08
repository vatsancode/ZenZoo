// A store's GST details. UI stage: nothing is sent to the server - what is saved lives in memory
// until the page is refreshed. The real saving, with the same checks on the server, comes next
// (docs/gst-chunks.md).

/** The GST screens stay off real shops until bills can show tax (docs/gst-plan.md). */
export const SHOW_GST = process.env.NODE_ENV !== "production";

export const ADDRESS_MAX = 300;

export interface GstDetails {
  enabled: boolean;
  gstin: string;
  businessName: string;
  address: string;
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

/** Everything is needed while GST is on. While it is off, only a GSTIN that was typed is checked. */
export function checkGst(details: GstDetails): GstErrors {
  const errors: GstErrors = {};
  const gstin = details.gstin.trim();
  if (gstin) {
    const problem = gstinProblem(gstin);
    if (problem) errors.gstin = problem;
  } else if (details.enabled) {
    errors.gstin = "Enter the GSTIN.";
  }
  if (details.enabled && !details.businessName.trim()) {
    errors.businessName = "Enter the registered business name.";
  }
  if (details.enabled && !details.address.trim()) errors.address = "Enter the address.";
  return errors;
}

const saved = new Map<string, GstDetails>();

export function getGst(storeId: string): GstDetails | null {
  return saved.get(storeId) ?? null;
}

export function saveGst(storeId: string, details: GstDetails): void {
  saved.set(storeId, {
    enabled: details.enabled,
    gstin: details.gstin.trim(),
    businessName: details.businessName.trim(),
    address: details.address.trim(),
  });
}
