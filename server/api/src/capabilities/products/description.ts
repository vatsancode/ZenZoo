import { UserFacingError } from "../../shared/errors";

/** variants.description is varchar(500). */
export const MAX_DESCRIPTION_LENGTH = 500;

/**
 * A variant's description as it is saved: trimmed, and null when empty. Left out of the input
 * (undefined) means "don't change it", so callers that don't know about descriptions keep working.
 */
export function descriptionData(value: string | null | undefined): { description?: string | null } {
  if (value === undefined) return {};
  if (value !== null && typeof value !== "string")
    throw new UserFacingError("The description isn't valid.");
  const description = value?.trim() ?? "";
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw new UserFacingError(
      `Keep the description to ${MAX_DESCRIPTION_LENGTH} characters or fewer.`,
    );
  }
  return { description: description || null };
}
