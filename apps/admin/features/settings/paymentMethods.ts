import { redirectToSignInIfUnauthorized } from "../../lib/auth";
import { logAudit } from "../../lib/audit";
import { apiFetch } from "../../lib/apiFetch";
import { ensureStoreId } from "../../lib/storeContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export interface PaymentMethod {
  id: string;
  name: string;
  code: string;
  status: "active" | "disabled";
  /** "global" is the whole business (turning it off turns it off everywhere); "local" is one store's own. */
  scope: "global" | "local";
  storeId: string | null;
  /** The account its money lands in; null only for store credit, which moves no money. */
  accountId: string | null;
  accountName: string | null;
  /** Where the shop placed it, or null while it follows the A-Z default. */
  sortOrder: number | null;
  /** Cash, UPI, Card, Bank transfer and the customer-credit ones: the till acts on these, so they can't be renamed. */
  builtIn: boolean;
}

interface PaymentMethodResponse {
  id: string;
  name: string;
  code: string;
  status: "active" | "disabled";
  scope: "global" | "local";
  storeId: string | null;
  accountId: string | null;
  accountName: string | null;
  sortOrder: number | null;
  builtIn: boolean;
}

function toPaymentMethod(response: PaymentMethodResponse): PaymentMethod {
  return {
    id: response.id,
    name: response.name,
    code: response.code,
    status: response.status,
    scope: response.scope,
    storeId: response.storeId,
    accountId: response.accountId,
    accountName: response.accountName,
    sortOrder: response.sortOrder ?? null,
    builtIn: response.builtIn,
  };
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "Something went wrong.";
  } catch {
    return "Something went wrong.";
  }
}

/** Lists the methods this store can use (the business-wide ones plus its own) - requires at least "settings:view". */
export async function listPaymentMethods(): Promise<PaymentMethod[]> {
  const storeId = await ensureStoreId();
  const response = await apiFetch(`${API_URL}/payment-methods?storeId=${storeId}`, {
    credentials: "include",
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    throw new Error(await parseError(response));
  }
  const data = (await response.json()) as PaymentMethodResponse[];
  return data.map(toPaymentMethod);
}

/** Adds a method for this store only, like Cheque or a wallet, with the account its money goes into - requires "settings:edit". */
export async function addPaymentMethod(
  name: string,
  accountId: string,
): Promise<PaymentMethod | string> {
  const storeId = await ensureStoreId();
  const response = await apiFetch(`${API_URL}/payment-methods`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ storeId, name, accountId }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const method = toPaymentMethod((await response.json()) as PaymentMethodResponse);
  logAudit({
    action: "created",
    module: "Settings",
    entity: "Payment method",
    label: method.name,
    before: null,
    after: { Status: "On", Account: method.accountName ?? "-" },
  });
  return method;
}

/** Changes the account a method's money goes into; past sales keep theirs - requires "settings:edit". Returns the reason it failed, or null. */
export async function setPaymentMethodAccount(
  method: PaymentMethod,
  accountId: string,
): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/payment-methods/${method.id}/account`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ accountId }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const updated = toPaymentMethod((await response.json()) as PaymentMethodResponse);
  logAudit({
    action: "updated",
    module: "Settings",
    entity: "Payment method",
    label: updated.name,
    before: { Account: method.accountName ?? "-" },
    after: { Account: updated.accountName ?? "-" },
  });
  return null;
}

/** Renames one of the shop's own methods; past sales show the new name - requires "settings:edit". Returns the reason it failed, or null. */
export async function renamePaymentMethod(
  method: PaymentMethod,
  to: string,
): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/payment-methods/${method.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name: to }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const renamed = toPaymentMethod((await response.json()) as PaymentMethodResponse);
  if (renamed.name !== method.name) {
    logAudit({
      action: "updated",
      module: "Settings",
      entity: "Payment method",
      label: renamed.name,
      before: { Name: method.name },
      after: { Name: renamed.name },
    });
  }
  return null;
}

/** Saves the shop's own order, top to bottom - requires "settings:edit". Returns the reason it failed, or null. */
export async function reorderPaymentMethods(methods: PaymentMethod[]): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/payment-methods/order`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ orderedIds: methods.map((method) => method.id) }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  logAudit({
    action: "updated",
    module: "Settings",
    entity: "Payment method order",
    label: "Display order",
    before: null,
    after: { Order: methods.map((method) => method.name).join(", ") },
  });
  return null;
}

/** Goes back to A-Z (English, then Tamil, then the rest) - requires "settings:edit". Returns the reason it failed, or null. */
export async function resetPaymentMethodOrder(): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/payment-methods/order`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  logAudit({
    action: "updated",
    module: "Settings",
    entity: "Payment method order",
    label: "Display order",
    before: null,
    after: { Order: "A to Z" },
  });
  return null;
}

/** Switches a payment method on or off - requires "settings:edit". At least one stays on. */
export async function setPaymentMethodEnabled(
  id: string,
  enabled: boolean,
): Promise<string | null> {
  const response = await apiFetch(`${API_URL}/payment-methods/${id}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ disabled: !enabled }),
  });
  if (!response.ok) {
    redirectToSignInIfUnauthorized(response);
    return await parseError(response);
  }
  const method = toPaymentMethod((await response.json()) as PaymentMethodResponse);
  logAudit({
    action: "updated",
    module: "Settings",
    entity: "Payment method",
    label: method.name,
    before: { Status: enabled ? "Off" : "On" },
    after: { Status: enabled ? "On" : "Off" },
  });
  return null;
}

/** The active methods, shaped for a Select - value is the method's real id, not its code. */
export function methodOptions(
  methods: Pick<PaymentMethod, "id" | "name" | "status">[],
): { value: string; label: string }[] {
  return methods
    .filter((method) => method.status === "active")
    .map((method) => ({ value: method.id, label: method.name }));
}
