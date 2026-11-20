import { UserFacingError } from "../../shared/errors";
import { PricingError, toPaise } from "@zenzoo/pricing";
import { defineCapability, ConflictError } from "../capability";
import type { CapabilityActor } from "@zenzoo/types";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { customerBalance, lockCustomer } from "../customers/ledger";
import { resolveMethodAccount } from "../payments/scope";
import {
  PAYMENT_SELECT,
  toCustomerPaymentDto,
  type CustomerPaymentDto,
} from "../customers/paymentDto";

export interface ReceiveCustomerPaymentInput {
  storeId: string;
  customerId: string;
  /** Rupees received. */
  amount: number | string;
  paymentMethodId: string;
  /** Ignored: the money lands in the account the method is linked to. */
  paymentAccountId?: string;
  reference?: string;
  note?: string;
  /**
   * Allow more than they owe: the extra is kept as store credit (an advance). Off by default, so a
   * mistyped amount can't quietly become credit - the person has to say so.
   */
  keepExtraAsCredit?: boolean;
}

export interface ReceiveCustomerPaymentResult {
  payment: CustomerPaymentDto;
  /**
   * Their balance after this payment, signed: above 0 is what they still owe, below 0 is store
   * credit they now hold - "50.00" / "-100.00".
   */
  balance: string;
  /** How much of this payment was more than they owed, kept as store credit: "100.00". */
  keptAsCredit: string;
}

/** The payment's work, against an open transaction (so it can be tested without committing). */
export async function receivePaymentInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ReceiveCustomerPaymentInput,
): Promise<ReceiveCustomerPaymentResult> {
  let amount: number;
  try {
    amount = toPaise(input.amount);
  } catch (error) {
    if (error instanceof PricingError) throw new UserFacingError("Enter the amount received.");
    throw error;
  }
  if (!(amount > 0)) throw new UserFacingError("Enter an amount more than zero.");

  // A missing id must never reach a lookup: an undefined filter matches everything.
  if (!input.customerId) throw new UserFacingError("Choose a customer.");
  if (!input.paymentMethodId) throw new UserFacingError("Choose how they paid.");

  const customer = await tx.customers.findFirst({
    where: { id: input.customerId, tenant_id: actor.tenantId },
    select: { id: true },
  });
  if (!customer) throw new UserFacingError("That customer doesn't exist.");

  const resolved = await resolveMethodAccount(tx, actor.tenantId, input.storeId, input.paymentMethodId);
  const method = { id: resolved.methodId, code: resolved.methodCode, name: resolved.methodName };
  const account = { id: resolved.accountId, name: resolved.accountName };

  // Their balance can't move under us between reading it and writing the payment.
  await lockCustomer(tx, customer.id);
  const owed = await customerBalance(tx, actor.tenantId, customer.id);
  const extra = Math.max(amount - Math.max(owed, 0), 0);
  if (extra > 0 && !input.keepExtraAsCredit) {
    throw new ConflictError(
      owed <= 0
        ? "This customer doesn't owe anything. To take the money in advance, keep it as store credit."
        : `That is more than the ₹${(owed / 100).toFixed(2)} owed. To keep the extra as store credit, say so.`,
    );
  }

  const row = await tx.customer_credit_ledger.create({
    data: {
      tenant_id: actor.tenantId,
      store_id: input.storeId,
      customer_id: customer.id,
      entry_type: "CREDIT_PAYMENT",
      amount: (-amount / 100).toFixed(2),
      payment_method_id: method.id,
      payment_account_id: account.id,
      reference: input.reference?.trim() || null,
      notes: input.note?.trim() || null,
      created_by: actor.userId,
    },
    select: PAYMENT_SELECT,
  });

  return {
    payment: toCustomerPaymentDto(
      row,
      new Map([[method.id, { code: method.code, name: method.name }]]),
      new Map([[account.id, { name: account.name }]]),
    ),
    balance: ((owed - amount) / 100).toFixed(2),
    keptAsCredit: (extra / 100).toFixed(2),
  };
}

/**
 * A customer pays down what they owe. Writes a CREDIT_PAYMENT to their ledger, and the
 * database adds the money to the account it went into. More than they owe is only taken when the
 * caller says the extra is to be kept as store credit - an overpayment should be a deliberate
 * choice, not a typo.
 */
export const receiveCustomerPayment = defineCapability<
  ReceiveCustomerPaymentInput,
  ReceiveCustomerPaymentResult
>({
  name: "receiveCustomerPayment",
  kind: "action",
  requiredPermission: "customers:edit",
  async handler(actor, input) {
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, (tx) => receivePaymentInTx(tx, actor, input));
  },
});
