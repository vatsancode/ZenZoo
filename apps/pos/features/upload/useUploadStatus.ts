import { useEffect, useState, useSyncExternalStore } from "react";
import { getPairedTill } from "../../services/api/deviceSession";
import {
  listUnsent,
  queueSummary,
  salesVersion,
  sendAgain,
  subscribeSales,
  type QueueSummary,
  type UnsentSale,
} from "../../services/local-db/outbox";
import {
  subscribeUpload,
  uploadNow,
  uploadSnapshot,
  wakeUploader,
} from "../../services/sync/salesUpload";

const logReadFailure = (error: unknown) => {
  console.error("[upload] could not read the sales on this till:", error);
};

function useChanges() {
  const version = useSyncExternalStore(subscribeSales, salesVersion, salesVersion);
  const upload = useSyncExternalStore(subscribeUpload, uploadSnapshot, uploadSnapshot);
  return { version, upload };
}

/** How many sales are waiting or need attention, and whether the till is sending right now. */
export function useUploadStatus(): QueueSummary & { sending: boolean } {
  const { version, upload } = useChanges();
  const [summary, setSummary] = useState<QueueSummary>({ waiting: 0, needsAttention: 0 });

  useEffect(() => {
    let stale = false;
    queueSummary()
      .then((next) => {
        if (!stale) setSummary(next);
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
  }, [version, upload]);

  return { ...summary, sending: upload.phase === "sending" };
}

/** Every sale not yet uploaded, for the list. Read only while `open`. */
export function useUnsentSales(open: boolean): { sales: UnsentSale[]; retryAt: number | null } {
  const { version, upload } = useChanges();
  const [sales, setSales] = useState<UnsentSale[]>([]);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    getPairedTill()
      .then((till) => listUnsent(till?.storeId ?? null))
      .then((next) => {
        if (!stale) setSales(next);
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
  }, [open, version, upload]);

  return { sales, retryAt: upload.retryAt };
}

/** What the cashier can do from the list: send now, or send a refused sale again. */
export function useUploadActions() {
  return {
    /** Forgets any waiting time and tries every waiting sale at once. */
    sendNow: () => uploadNow(),
    /** Puts a refused sale back in the queue. Returns false for a sale that can't be sent again. */
    sendAgain: async (id: string): Promise<boolean> => {
      const queued = await sendAgain(id);
      if (queued) wakeUploader();
      return queued;
    },
  };
}
