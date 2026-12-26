import { ApiError, NetworkError, apiPostPublic } from "../../services/api/client";
import { forgetOfflinePin } from "../../services/api/offlinePin";
import { signOut } from "../../services/api/tillSession";
import { prepareCatalogueForStore } from "../../services/catalogue/catalogueRepo";
import { prepareCustomersForStore } from "../../services/customers/customerRepo";
import { forgetReceiptPrefix } from "../../services/local-db/receiptCounter";
import { preparePaymentMethodsForStore } from "../../services/payments/paymentMethodRepo";
import {
  forgetPairingKey,
  getPairingKey,
  saveSession,
  type PairedTill,
  type TabletType,
} from "../../services/api/deviceSession";

export type { PairedTill };

export const PAIRING_CODE_LENGTH = 8;

export type PairResult = { ok: true; till: PairedTill } | { ok: false; error: string };

export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, PAIRING_CODE_LENGTH);
}

interface PairResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  device: { id: string; name: string; type?: TabletType };
  store: { id: string; name: string };
}

/** Swaps the code from admin for this till's sign-in keys, and remembers them on the device. */
export async function pairTill(code: string): Promise<PairResult> {
  try {
    const deviceKey = await getPairingKey();
    const result = await apiPostPublic<PairResponse>("/pos/pair", {
      code,
      deviceKey,
      // The server refuses a table tablet's code to an app that would act as a till on it.
      supports: ["table"],
    });
    const till: PairedTill = {
      deviceId: result.device.id,
      tillName: result.device.name,
      storeId: result.store.id,
      storeName: result.store.name,
      type: result.device.type ?? "till",
    };
    // A tablet moved to another store must not keep the old store's menu, customers, payment
    // methods or sync bookmarks.
    await prepareCatalogueForStore(till.storeId);
    await prepareCustomersForStore(till.storeId);
    await preparePaymentMethodsForStore(till.storeId);
    // A new pairing numbers its receipts under a new prefix and needs a new sign-in. Saved sales
    // are never touched.
    await forgetReceiptPrefix();
    await forgetOfflinePin();
    signOut();
    await saveSession({
      till,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      accessExpiresAt: new Date(Date.now() + result.expiresIn * 1000).toISOString(),
    });
    await forgetPairingKey();
    return { ok: true, till };
  } catch (error) {
    if (error instanceof NetworkError || error instanceof ApiError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "Couldn't pair this tablet. Please try again." };
  }
}
