// What the seed put on sale (qa/seed.mjs): price, GST rate, included?, whole units only?
export const ITEMS = {
  RICE1: { store: "main", price: 60, rate: 5, included: false, whole: true },
  RICE5: { store: "main", price: 290, rate: 5, included: false, whole: true },
  NB100: { store: "main", price: 40, rate: 12, included: true, whole: true },
  PENB: { store: "main", price: 10, rate: 18, included: false, whole: true },
  PENK: { store: "main", price: 10, rate: 18, included: false, whole: true },
  BIS: { store: "main", price: 25, rate: 18, included: true, whole: true },
  MILK: { store: "main", price: 30, rate: 0, included: false, whole: true },
  SUGAR: { store: "main", price: 45, rate: 5, included: false, whole: false },
  SOAP: { store: "main", price: 35, rate: 18, included: false, whole: true },
  BRRICE1: { store: "branch", price: 62, rate: 5, included: false, whole: true },
  BRNB: { store: "branch", price: 40, rate: 12, included: true, whole: true },
  BRPEN: { store: "branch", price: 10, rate: 18, included: false, whole: true },
};

/** Store GST switch from the seed: Main on, Branch off. */
export const STORE_GST = { main: true, branch: false };

export const MAIN_SKUS = Object.keys(ITEMS).filter((k) => ITEMS[k].store === "main" && k !== "SOAP");
export const BRANCH_SKUS = Object.keys(ITEMS).filter((k) => ITEMS[k].store === "branch");
