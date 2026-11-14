import type { BadgeTone } from "../../components/Badge";
import type { SaleStatus } from "./salesData";

/** Green when it stands, red when cancelled, amber when goods have come back. */
export function statusTone(status: SaleStatus): BadgeTone {
  return status === "completed" ? "success" : status === "voided" ? "danger" : "warning";
}
