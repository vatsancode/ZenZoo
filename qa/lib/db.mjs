// Read-only queries against zenzoo_test, run as the postgres superuser inside the Docker container,
// so tie-out checks see every row (no row-level security in the way). Never used to write
// business data: all business changes go through the API, the same way the admin app makes them.
import { execFileSync } from "node:child_process";

const CONTAINER = process.env.QA_PG_CONTAINER ?? "zenzoo-postgres-1";
const DATABASE = "zenzoo_test";

/** Runs one SELECT and returns its rows as plain objects. */
export function rows(query) {
  const wrapped = `SELECT coalesce(json_agg(t), '[]'::json) FROM (${query}) t`;
  const out = execFileSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", DATABASE, "-tA", "-v", "ON_ERROR_STOP=1"],
    { input: wrapped, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(out.trim() || "[]");
}

/** The first row, or undefined. */
export function one(query) {
  return rows(query)[0];
}

/** Quotes a value for use inside a query string. */
export function q(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * Writes rows straight into zenzoo_test, skipping triggers. Only for filling a shop with more old
 * bills than the API could make in reasonable time (m9); everything else goes through the API.
 */
export function bulkWrite(sql) {
  execFileSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", DATABASE, "-q", "-v", "ON_ERROR_STOP=1"],
    { input: `BEGIN; SET LOCAL session_replication_role = replica; ${sql}; COMMIT; ANALYZE;`, encoding: "utf8" },
  );
}
