/**
 * A fresh random id (UUID v4).
 *
 * Browsers only offer `crypto.randomUUID` on secure addresses (HTTPS or localhost). When the admin
 * is opened over plain http on a network address (for example a shared test setup), it is missing,
 * so fall back to building the same kind of id from `crypto.getRandomValues`, which works anywhere.
 * A sale id only has to be unique, not secret, so both paths are equally good.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // variant 10
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0"));
  return `${h.slice(0, 4).join("")}-${h.slice(4, 6).join("")}-${h.slice(6, 8).join("")}-${h.slice(8, 10).join("")}-${h.slice(10).join("")}`;
}
