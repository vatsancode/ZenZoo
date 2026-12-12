import { Prisma } from "@prisma/client";
import { UserFacingError } from "../../shared/errors";
import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { assertFits, cleanName, firstFreeCode } from "../../shared/names";
import { storeCodeFromName, storeCodeProblem } from "../stores/storeCode";
import {
  cleanedStoreDetails,
  detailsColumns,
  type StoreDetailsInput,
} from "../stores/storeDetails";
import type { StoreDetails } from "@zenzoo/pricing";

export interface CreateStoreInput extends StoreDetailsInput {
  name: string;
  /** Left out, it is made from the name. */
  code?: string;
  /** A code from the store_types table. Left out, the store is a retail store. */
  type?: string;
}

export interface CreatedStoreDto {
  id: string;
  name: string;
  code: string;
  type: string;
  typeName: string;
  status: string;
  details: StoreDetails;
}

const NAME_TAKEN = "You already have a store with that name.";
const CODE_TAKEN = "That store code is already used. Pick another.";

/**
 * Adds a store to the caller's own tenant, empty but ready to sell from: the "Others" category
 * every product needs, a "Cash drawer" account for cash to land in, and the store's own Cash
 * payment method on that drawer (Cash is a local method: every store has its own). The address
 * is required; phone and email are optional. Catalogue
 * copying is a separate, later feature.
 */
export const createStore = defineCapability<CreateStoreInput, CreatedStoreDto>({
  name: "createStore",
  kind: "action",
  requiredPermission: "settings:edit",
  async handler(actor, input) {
    const name = cleanName(input.name);
    if (!name) throw new UserFacingError("Enter a name for the store.");
    assertFits(name, 200, "The store name");
    // Checked first: no store is made without an address.
    const details = cleanedStoreDetails(input);
    const typedCode = input.code?.trim().toLowerCase() ?? "";
    if (typedCode) {
      const problem = storeCodeProblem(typedCode);
      if (problem) throw new UserFacingError(problem);
    }

    try {
      return await runInTenantContext(actor, async (tx) => {
        const type = await tx.store_types.findFirst({
          where: { code: input.type?.trim() || "retail", status: "active" },
          select: { code: true },
        });
        if (!type) throw new UserFacingError("Choose a store type.");

        const clash = await tx.stores.findFirst({
          where: { tenant_id: actor.tenantId, name: { equals: name, mode: "insensitive" } },
          select: { id: true },
        });
        if (clash) throw new UserFacingError(NAME_TAKEN);

        let code = typedCode;
        if (code) {
          const taken = await tx.stores.findFirst({
            where: { tenant_id: actor.tenantId, code },
            select: { id: true },
          });
          if (taken) throw new UserFacingError(CODE_TAKEN);
        } else {
          code = await firstFreeCode(storeCodeFromName(name), "-", 50, async (candidate) => {
            const taken = await tx.stores.findFirst({
              where: { tenant_id: actor.tenantId, code: candidate },
              select: { id: true },
            });
            return taken !== null;
          });
        }

        const created = await tx.stores.create({
          data: {
            tenant_id: actor.tenantId,
            name,
            code,
            store_type: type.code,
            ...detailsColumns(details),
          },
          select: {
            id: true,
            name: true,
            code: true,
            status: true,
            store_type: true,
            store_types: { select: { name: true } },
          },
        });
        const store: CreatedStoreDto = {
          id: created.id,
          name: created.name,
          code: created.code,
          type: created.store_type,
          typeName: created.store_types.name,
          status: created.status,
          details,
        };

        await tx.categories.create({
          data: { tenant_id: actor.tenantId, store_id: store.id, name: "Others" },
        });

        const drawer = await tx.payment_accounts.create({
          data: {
            tenant_id: actor.tenantId,
            store_id: store.id,
            name: "Cash drawer",
            code: "cash-drawer",
          },
          select: { id: true },
        });

        // Cash is a till drawer, so each store has its own Cash method on its own drawer.
        await tx.payment_methods.create({
          data: {
            tenant_id: actor.tenantId,
            name: "Cash",
            code: "CASH",
            scope: "local",
            store_id: store.id,
            payment_account_id: drawer.id,
          },
        });

        // A person limited to particular stores would otherwise never see the one they just made
        // (see shared/storeAccess.ts). Someone with no limits already sees every store.
        const membership = await tx.tenant_memberships.findFirst({
          where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
          select: { id: true },
        });
        if (membership) {
          const limited = await tx.membership_store_access.count({
            where: { tenant_id: actor.tenantId, membership_id: membership.id },
          });
          if (limited > 0) {
            await tx.membership_store_access.create({
              data: {
                tenant_id: actor.tenantId,
                membership_id: membership.id,
                store_id: store.id,
              },
            });
          }
        }

        return store;
      });
    } catch (error) {
      // stores_tenant_code_unique - only if two stores with the same code are added at the same moment
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new UserFacingError(CODE_TAKEN);
      }
      throw error;
    }
  },
});
