/**
 * The bookmark the till's pulls use: "<updated_at>|<id>" of the last row it was sent. Rows are read
 * oldest change first, so the next request carries on exactly after it.
 */

/** How far back the first request of a sync looks, to catch changes that were saved late. */
export const REPLAY_SECONDS = 120;
export const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

const START_CURSOR = `1970-01-01T00:00:00.000000Z|${ZERO_UUID}`;
const CURSOR = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z\|[0-9a-f-]{36}$/i;

/**
 * SQL that writes a row's updated_at the way a bookmark holds it. Microseconds matter: a
 * millisecond cut-off would resend the last row forever.
 */
export const CURSOR_TIME = `to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** The bookmark from a query string: the very start when none was sent, null when it is not one. */
export function cursorParam(value: unknown): string | null {
  if (value === undefined || value === "") return START_CURSOR;
  return typeof value === "string" && CURSOR.test(value) ? value : null;
}
