import { prisma } from "./prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { retryDeadlock } from "./retryDeadlock";
import { negativeBalanceAllowed } from "./negativeBalance";

/**
 * Runs `fn` inside a transaction with app.current_tenant_id/app.current_user_id
 * set for that transaction only (set_config's third argument, `true`, scopes
 * it to the transaction - see "Row-level security" in docs/db-design.md).
 * This is the piece prisma/README.md flags as "once that wiring is built" -
 * it wasn't, until this module. `prisma` is one pooled client shared across
 * every request, so these session variables can never be set globally -
 * every tenant-scoped read/write must go through this wrapper, or RLS
 * silently returns zero rows (the same cold-start shape "Bootstrapping"
 * describes for provision_new_account, just on every ordinary request too).
 *
 * `fn` may run more than once: if the database cancels the transaction to end a deadlock, it is
 * run again from the start. So `fn` must only do things the database can undo.
 */
export async function runInTenantContext<T>(
  actor: { tenantId: string; userId: string },
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  /** Only for a transaction that needs longer than Prisma's usual 5 seconds. */
  options?: { timeout?: number; maxWait?: number },
): Promise<T> {
  return retryDeadlock(() =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${actor.tenantId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${actor.userId}, true)`;
      if (negativeBalanceAllowed.getStore()) {
        await tx.$executeRaw`SELECT set_config('app.allow_negative_balance', 'on', true)`;
      }
      return fn(tx);
    }, options),
  );
}

export type TenantTx = Prisma.TransactionClient;
export type { PrismaClient };
