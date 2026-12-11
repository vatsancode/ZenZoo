import { gstRateProblem, hsnProblem } from "@zenzoo/pricing";
import { UserFacingError } from "../../shared/errors";

export interface VariantGstInput {
  /** Percent. Left out, a new variant gets 0 and an existing one keeps its rate. */
  gstRate?: number;
  /** Whether the selling price already includes the GST. Left out: added on top / unchanged. */
  gstIncluded?: boolean;
}

/** The variant columns to write - only what was sent, so a price edit never resets GST. */
export function variantGstData({ gstRate, gstIncluded }: VariantGstInput) {
  const data: { gst_rate?: number; gst_included?: boolean } = {};
  if (gstRate !== undefined) {
    const problem = gstRateProblem(gstRate);
    if (problem) throw new UserFacingError(problem);
    data.gst_rate = gstRate;
  }
  if (gstIncluded !== undefined) {
    if (typeof gstIncluded !== "boolean") {
      throw new UserFacingError("Choose whether the price includes GST.");
    }
    data.gst_included = gstIncluded;
  }
  return data;
}

/** The product's HSN column to write: left out keeps it, empty clears it. */
export function hsnData(hsnCode: string | null | undefined): { hsn_code?: string | null } {
  if (hsnCode === undefined) return {};
  const value = typeof hsnCode === "string" || hsnCode === null ? (hsnCode ?? "") : "?";
  const problem = hsnProblem(value);
  if (problem) throw new UserFacingError(problem);
  return { hsn_code: value.trim() || null };
}
