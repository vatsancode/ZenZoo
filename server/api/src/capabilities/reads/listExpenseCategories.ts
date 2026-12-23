import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import {
  EXPENSE_CATEGORY_SELECT,
  toExpenseCategoryDto,
  type ExpenseCategoryDto,
  type ExpenseCategoryUsage,
} from "../expenseCategories/dto";

/** Tenant-wide, not store-scoped. The catch-all "Other" always comes last. */
export const listExpenseCategories = defineCapability<void, ExpenseCategoryDto[]>({
  name: "listExpenseCategories",
  kind: "read",
  description:
    "List the headings expenses are filed under, such as Rent and Salaries, each with how many items and bills are filed under it and the total spent. Other is the catch-all heading and comes last. The same headings apply to every store. Takes no input. Money amounts are decimal text in rupees.",
  input: z.void(),
  requiredPermission: "expenses:view",
  async handler(actor) {
    return runInTenantContext(actor, async (tx) => {
      const rows = await tx.expense_categories.findMany({
        where: { tenant_id: actor.tenantId },
        orderBy: { created_at: "asc" },
        select: EXPENSE_CATEGORY_SELECT,
      });
      // A bill has one category, so every bill and all its items count under it.
      const bills = await tx.expenses.findMany({
        where: { tenant_id: actor.tenantId },
        select: {
          expense_category_id: true,
          total: true,
          _count: { select: { expense_lines: true } },
        },
      });

      const usage = new Map<string, ExpenseCategoryUsage>();
      for (const bill of bills) {
        const entry = usage.get(bill.expense_category_id) ?? { items: 0, bills: 0, spent: 0 };
        entry.items += bill._count.expense_lines;
        entry.bills += 1;
        entry.spent += Number(bill.total);
        usage.set(bill.expense_category_id, entry);
      }

      const ordered = [
        ...rows.filter((row) => !row.is_catch_all),
        ...rows.filter((row) => row.is_catch_all),
      ];
      return ordered.map((row) => toExpenseCategoryDto(row, usage.get(row.id)));
    });
  },
});
