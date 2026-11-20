import type { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import type { TenantTx } from "../../shared/tenantContext";

/**
 * Payment methods and accounts are "global" (the whole business) or "local" (one store), said by
 * their scope column - a global row has no store, a local row always has one.
 */
export type PaymentScope = "global" | "local";

/** Rows of payment_methods / payment_accounts a store may use: the business-wide ones and its own. */
export function usableByStore(storeId: string): { OR: { scope?: string; store_id?: string }[] } {
  return { OR: [{ scope: "global" }, { store_id: storeId }] };
}

export function toScope(value: string): PaymentScope {
  return value === "global" ? "global" : "local";
}

export interface ResolvedPayment {
  methodId: string;
  methodName: string;
  methodCode: string;
  /** The account the method lands in - where the till puts the money, so nobody picks it per sale. */
  accountId: string;
  accountName: string;
}

/**
 * Turns "this method, in this store" into the method and the account it is linked to. Refuses a
 * method that is switched off, belongs to another store, is the customer-credit kind (that isn't
 * money), or whose account is switched off or not one this store may use. Every way of taking or
 * paying money goes through this, so the method's account link is the one rule.
 */
export async function resolveMethodAccount(
  tx: TenantTx,
  tenantId: string,
  storeId: string,
  methodId: string | undefined,
  notAvailable = "That payment method isn't available.",
): Promise<ResolvedPayment> {
  if (!methodId) throw new UserFacingError(notAvailable);
  const method = await tx.payment_methods.findFirst({
    where: {
      id: methodId,
      tenant_id: tenantId,
      status: "active",
      is_customer_credit: false,
      ...usableByStore(storeId),
    },
    select: {
      id: true,
      name: true,
      code: true,
      payment_accounts: { select: { id: true, name: true, status: true, scope: true, store_id: true } },
    },
  });
  if (!method) throw new UserFacingError(notAvailable);

  const account = method.payment_accounts;
  if (!account) {
    throw new UserFacingError(`${method.name} isn't linked to an account yet. Link one in Settings.`);
  }
  if (account.status !== "active") {
    throw new UserFacingError(`The account for ${method.name} is switched off.`);
  }
  if (account.scope === "local" && account.store_id !== storeId) {
    throw new UserFacingError(`${method.name} can't be used in this store.`);
  }
  return {
    methodId: method.id,
    methodName: method.name,
    methodCode: method.code,
    accountId: account.id,
    accountName: account.name,
  };
}

/**
 * Checks an account can be chosen for a method being set up in a store: active, and the store's
 * own or business-wide. A business-wide method also needs a business-wide account.
 */
export async function assertAccountFitsMethod(
  tx: TenantTx,
  tenantId: string,
  accountId: string | undefined,
  method: { scope: PaymentScope; storeId: string | null },
): Promise<string> {
  if (!accountId) throw new UserFacingError("Choose the account this method's money goes into.");
  const account = await tx.payment_accounts.findFirst({
    where: { id: accountId, tenant_id: tenantId, status: "active" },
    select: { id: true, scope: true, store_id: true },
  });
  if (!account) throw new UserFacingError("That account isn't available.");
  if (method.scope === "global" && account.scope !== "global") {
    throw new UserFacingError("A business-wide method needs a business-wide account.");
  }
  if (method.scope === "local" && account.scope === "local" && account.store_id !== method.storeId) {
    throw new UserFacingError("Choose one of this store's accounts or a business-wide one.");
  }
  return account.id;
}

export type MethodWhere = Prisma.payment_methodsWhereInput;
