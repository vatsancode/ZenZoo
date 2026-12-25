const MAX_TRIES = 4;

/**
 * True when the database cancelled the whole transaction because it and another were each waiting
 * for the other (Postgres 40P01). Prisma reports it in different shapes depending on the query:
 * P2034, a raw query error carrying the code, or an unknown error with the code in its message.
 */
export function isDeadlock(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code, meta } = error as { code?: unknown; meta?: { code?: unknown } };
  return (
    code === "P2034" || meta?.code === "40P01" || /\b40P01\b|deadlock detected/.test(error.message)
  );
}

/**
 * Runs a transaction, and again if it was cancelled by a deadlock. The database has already undone
 * everything the cancelled one did, so nothing can be saved twice. Any other error is thrown as is.
 */
export async function retryDeadlock<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt === MAX_TRIES || !isDeadlock(error)) throw error;
      // A short, uneven wait, so the same transactions don't meet again.
      await new Promise((resolve) => setTimeout(resolve, attempt * (20 + Math.random() * 80)));
    }
  }
}
