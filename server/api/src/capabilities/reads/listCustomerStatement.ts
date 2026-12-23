import { UserFacingError } from "../../shared/errors";
import { shopDayOf } from "../sales/salesFilter";
import { z } from "zod";
import type { CapabilityActor } from "@zenzoo/types";
import { defineCapability } from "../capability";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import {
  buildStatement,
  LEDGER_SELECT,
  PAYMENT_STATEMENT_SELECT,
  REFUND_STATEMENT_SELECT,
  type CustomerStatementEntryDto,
} from "../customers/statementDto";

export interface ListCustomerStatementInput {
  customerId: string;
}

/** The statement's work, against an open transaction (so it can be tested without committing). */
export async function listCustomerStatementInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: ListCustomerStatementInput,
): Promise<CustomerStatementEntryDto[]> {
  if (!input.customerId) throw new UserFacingError("Choose a customer.");
  const customer = await tx.customers.findFirst({
    where: { id: input.customerId, tenant_id: actor.tenantId },
    select: { id: true },
  });
  if (!customer) throw new UserFacingError("That customer doesn't exist.");

  // Every entry, never a capped list: the running balance is built from the very first one, so a
  // missing entry would make every balance after it wrong.
  // A customer is known at every store and their balance is across every store, so the statement is too.
  const [ledger, payments, refunds] = await Promise.all([
    tx.customer_credit_ledger.findMany({
      where: { tenant_id: actor.tenantId, customer_id: customer.id },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: LEDGER_SELECT,
    }),
    // Money taken at the till into a real account. A payment put on the customer's account names
    // no account and is already a ledger entry, so it isn't counted twice.
    tx.sale_payments.findMany({
      where: {
        tenant_id: actor.tenantId,
        payment_account_id: { not: null },
        sales: { customer_id: customer.id, status: { in: ["completed", "voided"] } },
      },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: PAYMENT_STATEMENT_SELECT,
    }),
    // Returns refunded in money (a credit refund is a ledger entry; "no refund" moved nothing).
    tx.sale_returns.findMany({
      where: {
        tenant_id: actor.tenantId,
        status: "completed",
        refund_mode: "money",
        sales: { customer_id: customer.id },
      },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: REFUND_STATEMENT_SELECT,
    }),
  ]);

  const ids = (pick: (row: (typeof ledger)[number]) => string | null) => [
    ...new Set(ledger.flatMap((row) => pick(row) ?? [])),
  ];
  const [returns, methods, accounts] = await Promise.all([
    tx.sale_returns.findMany({
      where: { tenant_id: actor.tenantId, id: { in: ids((row) => row.sale_return_id) } },
      select: { id: true, return_number: true },
    }),
    tx.payment_methods.findMany({
      where: { tenant_id: actor.tenantId, id: { in: ids((row) => row.payment_method_id) } },
      select: { id: true, code: true, name: true },
    }),
    tx.payment_accounts.findMany({
      where: { tenant_id: actor.tenantId, id: { in: ids((row) => row.payment_account_id) } },
      select: { id: true, name: true },
    }),
  ]);

  return buildStatement(ledger, payments, refunds, {
    returnNumbers: new Map(returns.map((ret) => [ret.id, ret.return_number])),
    methods: new Map(methods.map((method) => [method.id, method])),
    accounts: new Map(accounts.map((account) => [account.id, account])),
  });
}

export const MAX_STATEMENT_PAGE_SIZE = 50;

export interface CustomerStatementPageInput extends ListCustomerStatementInput {
  /** First shop day to show, YYYY-MM-DD, or none for from the start. */
  from?: string;
  /** Last shop day to show, YYYY-MM-DD (included), or none for up to now. */
  to?: string;
  /** The shop's time zone, such as Asia/Kolkata, for what "a day" means. Defaults to UTC. */
  timeZone?: string;
  page?: number;
  pageSize?: number;
}

export interface CustomerStatementPageDto {
  /** This page's entries, newest first, each with the real running balance after it. */
  items: CustomerStatementEntryDto[];
  /** Entries in the range, across every page. */
  total: number;
  page: number;
  pageSize: number;
  /** Entries on the whole statement, whatever the range. */
  allTime: number;
  /** When the first entry ever was (ISO), or null. */
  firstAt: string | null;
  /** The balance just before the range starts. */
  opening: string;
  /** The balance after the last entry in the range (the opening one when the range is empty). */
  closing: string;
  /** Totals over the range: added to what they owe, taken off it, cash in and cash paid back. */
  debits: string;
  credits: string;
  cashIn: string;
  cashOut: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const toPaise = (value: string) => Math.round(Number(value) * 100);
const rupees = (paise: number) => (paise / 100).toFixed(2);

/** One page of the statement for a range of days, with that range's opening balance and totals. */
export async function getCustomerStatementPageInTx(
  tx: TenantTx,
  actor: CapabilityActor,
  input: CustomerStatementPageInput,
): Promise<CustomerStatementPageDto> {
  for (const [name, value] of [
    ["from", input.from],
    ["to", input.to],
  ] as const) {
    if (value && (!DAY.test(value) || Number.isNaN(Date.parse(value))))
      throw new UserFacingError(`"${name}" must be a date like 2026-10-15.`);
  }
  if (input.from && input.to && input.from > input.to)
    throw new UserFacingError("The start date is after the end date.");
  const pageSize = input.pageSize ?? 10;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_STATEMENT_PAGE_SIZE)
    throw new UserFacingError(
      `"pageSize" must be a whole number from 1 to ${MAX_STATEMENT_PAGE_SIZE}.`,
    );
  const asked = input.page ?? 1;
  if (!Number.isInteger(asked) || asked < 1)
    throw new UserFacingError(`"page" must be a whole number from 1.`);

  // Oldest first, as the balance builds up.
  const all = await listCustomerStatementInTx(tx, actor, { customerId: input.customerId });
  const dayOf = shopDayOf(input.timeZone || "UTC");
  const from = input.from || "";
  const to = input.to || "";
  let opening = 0;
  const inRange: CustomerStatementEntryDto[] = [];
  for (const entry of all) {
    const day = dayOf(new Date(entry.createdAt));
    if (from && day < from) opening = toPaise(entry.balance);
    else if (!to || day <= to) inRange.push(entry);
  }
  let debits = 0;
  let credits = 0;
  let cashIn = 0;
  let cashOut = 0;
  for (const entry of inRange) {
    const amount = toPaise(entry.amount);
    const money = entry.money === null ? 0 : toPaise(entry.money);
    if (amount > 0) debits += amount;
    else credits -= amount;
    if (money > 0) cashIn += money;
    else cashOut -= money;
  }
  const closing = inRange.length > 0 ? toPaise(inRange[inRange.length - 1]!.balance) : opening;
  const page = Math.min(asked, Math.max(1, Math.ceil(inRange.length / pageSize)));
  const newestFirst = inRange.reverse();
  return {
    items: newestFirst.slice((page - 1) * pageSize, page * pageSize),
    total: newestFirst.length,
    page,
    pageSize,
    allTime: all.length,
    firstAt: all[0]?.createdAt ?? null,
    opening: rupees(opening),
    closing: rupees(closing),
    debits: rupees(debits),
    credits: rupees(credits),
    cashIn: rupees(cashIn),
    cashOut: rupees(cashOut),
  };
}

/** The statement a page at a time, for the customer's Account statement tab. */
export const listCustomerStatement = defineCapability<
  CustomerStatementPageInput,
  CustomerStatementPageDto
>({
  name: "listCustomerStatement",
  kind: "read",
  description:
    "One customer's account statement across every store, a page at a time, newest first: sales put on account, payments taken and received, refunds, store credit and reversals, each with its effect on the balance (positive means they owe more, negative means credit), any cash that moved, and the running balance afterwards. Optionally for a range of shop days (YYYY-MM-DD; pass timeZone such as Asia/Kolkata). Also gives `total` entries in the range (ask for the next page while page x pageSize is below it), the balance before the range (opening) and after it (closing), and the range's debits, credits, cash in and cash paid back. Amounts are decimal text in rupees.",
  input: z.object({
    customerId: z.string().describe("The customer's id."),
    from: z.string().optional().describe("First day, YYYY-MM-DD."),
    to: z.string().optional().describe("Last day, YYYY-MM-DD (included)."),
    timeZone: z.string().optional().describe("The shop's time zone, such as Asia/Kolkata."),
    page: z.number().int().min(1).optional().describe("Page number, from 1."),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_STATEMENT_PAGE_SIZE)
      .optional()
      .describe("Entries per page."),
  }),
  requiredPermission: "customers:view",
  async handler(actor, input) {
    return runInTenantContext(actor, (tx) => getCustomerStatementPageInTx(tx, actor, input), {
      timeout: 30_000,
    });
  },
});
