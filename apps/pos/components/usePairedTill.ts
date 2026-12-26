import { useEffect, useState } from "react";
import { getPairedTill, type PairedTill } from "../services/api/deviceSession";

/** The store and name this tablet is paired as. Null until it has been read. */
export function usePairedTill(): PairedTill | null {
  const [till, setTill] = useState<PairedTill | null>(null);
  useEffect(() => {
    getPairedTill()
      .then(setTill)
      .catch((error) => console.error("[pairing] could not read this tablet's pairing:", error));
  }, []);
  return till;
}
