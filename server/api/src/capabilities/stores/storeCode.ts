const STORE_CODE_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** A sentence saying what is wrong with a store code the person typed, or null when it is fine. */
export function storeCodeProblem(code: string): string | null {
  if (!STORE_CODE_PATTERN.test(code)) {
    return "Use only lowercase letters, numbers and dashes in the store code.";
  }
  if (code.length > 50) return "The store code can be at most 50 characters.";
  return null;
}

/**
 * The internal code for a store, made from its name: lower-case letters, digits and dashes only
 * (stores_code_lowercase_check). A name with no English letters (Tamil, an emoji) leaves nothing,
 * so it starts from "store" instead - the caller makes it unique.
 */
export function storeCodeFromName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50)
      .replace(/-+$/g, "") || "store"
  );
}
