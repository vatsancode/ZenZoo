import { z } from "zod";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertStoreAccess } from "../../shared/storeAccess";
import { toCustomerSaleDto, type CustomerSaleDto } from "../sales/customerSaleDto";
import { eachMatchingSale, listSalesPageInTx, MAX_PAGE_SIZE } from "./listSales";
import { CustomerInsightsBuilder, type CustomerSalesInsightsDto } from "../customers/salesInsights";
import { UserFacingError } from "../../shared/errors";

export interface CustomerSalesPageDto {
  items: CustomerSaleDto[];
  total: number;
  page: number;
  pageSize: number;
}

/** One page of a customer's purchase history, newest first - under "customers:view". */
export const listCustomerSales = defineCapability<
  { storeId: string; customerId: string; page?: number; pageSize?: number },
  CustomerSalesPageDto
>({
  name: "listCustomerSales",
  kind: "read",
  description:
    "One page of a customer's sales at one store, newest first, plus `total` - how many there are in all; while page x pageSize is below total, ask for the next page (pageSize up to 50, default 10). Without costs or accounts. For their store credit, what they left on account and what they tend to buy, use getCustomerSalesInsights. Get storeId from listStores and customerId from listCustomers. Money amounts are decimal text in rupees.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    customerId: z.string().describe("The customer's id."),
    page: z.number().int().min(1).optional().describe("Page number, from 1."),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE).optional().describe("Sales per page."),
  }),
  requiredPermission: "customers:view",
  async handler(actor, input) {
    if (!input.customerId) throw new UserFacingError("Choose a customer.");
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(actor, async (tx) => {
      const page = await listSalesPageInTx(tx, actor, input);
      return { ...page, items: page.items.map(toCustomerSaleDto) };
    });
  },
});

/** Store credit, sales left on account and buying habits over every one of a customer's sales. */
export const getCustomerSalesInsights = defineCapability<
  { storeId: string; customerId: string },
  CustomerSalesInsightsDto
>({
  name: "getCustomerSalesInsights",
  kind: "read",
  description:
    "What a customer's sales at one store add up to: store credit issued from returns and spent on purchases, sales left on account, and what they tend to buy (categories by spend, top items, payment methods, usual discount). Get storeId from listStores.",
  input: z.object({
    storeId: z.string().describe("The store's id, from listStores."),
    customerId: z.string().describe("The customer's id."),
  }),
  requiredPermission: "customers:view",
  async handler(actor, input) {
    if (!input.customerId) throw new UserFacingError("Choose a customer.");
    await assertStoreAccess(actor, input.storeId);
    return runInTenantContext(
      actor,
      async (tx) => {
        const builder = new CustomerInsightsBuilder();
        await eachMatchingSale(tx, actor, input, (sale) => builder.add(sale));
        return builder.result();
      },
      { timeout: 30_000 },
    );
  },
});
