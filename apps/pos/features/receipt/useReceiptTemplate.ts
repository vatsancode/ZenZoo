import { useEffect, useState } from "react";
import { getPairedTill } from "../../services/api/deviceSession";
import { DEFAULT_TEMPLATE, templateFor, type ReceiptTemplate } from "./receipt";

/** This till's receipt template: the paired store's name on top (read once from the device). */
export function useReceiptTemplate(): ReceiptTemplate {
  const [template, setTemplate] = useState<ReceiptTemplate>(DEFAULT_TEMPLATE);
  useEffect(() => {
    let live = true;
    getPairedTill()
      .then((till) => {
        if (live) setTemplate(templateFor(till?.storeName));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return template;
}
