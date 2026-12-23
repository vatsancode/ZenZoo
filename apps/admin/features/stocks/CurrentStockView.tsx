"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, LoadError, Notice, Tabs, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useEffect, useMemo, useState } from "react";
import { useAccess } from "../../lib/access";
import { getVariantOwed } from "../../lib/saleAttention";
import { NEW_BATCH_ID, type Batch, type StockItem } from "./stock-history";
import { createVariant } from "../../lib/realProducts";
import { useProductStock } from "./useStockData";
import {
  getVariantStockSummary,
  listInventoryBatches,
  recordMovement,
  type VariantStockSummary,
} from "../../lib/realStock";
import { localDay } from "../../lib/stock-display";
import CurrentBatchesTab from "./CurrentBatchesTab";
import PageHeader from "../../components/PageHeader";
import PurchaseHistoryTab from "./PurchaseHistoryTab";
import RecordMovementSheet, { type MovementInput } from "./RecordMovementSheet";
import StockMovementsTab from "./StockMovementsTab";
import StockOverviewTab from "./StockOverviewTab";
import VariantSheet from "../../components/VariantSheet";
import type { VariantInput } from "./stocks";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "current", label: "Current stock" },
  { id: "purchases", label: "Purchase history" },
  { id: "movements", label: "Stock movements" },
];

/**
 * Stock for one real variant. Overview/Batches/Purchases/Movements all show
 * real data (inventory_batches, stock_movements, purchase_items), and
 * Record Movement writes real data too, via recordMovement - see
 * handleRecord.
 */
export default function CurrentStockView({
  productId,
  variantId,
}: {
  productId: string;
  variantId?: string;
}) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  // On a phone the header buttons share one full-width line, the longer label taking a little more.
  const buttonStyle = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;
  const router = useNavigate();
  const canEdit = useAccess().can("stocks", "edit");
  // Products and stock, loaded together; a failed load shows Try again instead of "Loading...".
  // Only this product and its own stock.
  const {
    product,
    setProduct,
    stock: stockMap,
    failed,
    loading,
    reload,
  } = useProductStock(productId);
  // This item's batches or figures failed to load; Try again bumps detailKey to ask again.
  const [detailFailed, setDetailFailed] = useState(false);
  const [detailKey, setDetailKey] = useState(0);
  // The Overview's figures, worked out batch by batch on the server. Its latest cost also starts
  // a new batch's cost in Record movement.
  const [summary, setSummary] = useState<VariantStockSummary | null>(null);

  const [tab, setTab] = useState("current");
  const [recording, setRecording] = useState(false);
  const [addingVariant, setAddingVariant] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Re-fetched from the server whenever stockMap changes - including right
  // after Record Movement writes a real change, see handleRecord.
  const [localQuantity, setLocalQuantity] = useState<number | null>(null);
  const [localBatches, setLocalBatches] = useState<Batch[]>([]);
  // Units sold on a till before they were recorded here.
  const [owed, setOwed] = useState(0);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const variant = variantId ? product?.variants.find((row) => row.id === variantId) : undefined;

  // Seed local state from real data exactly once per variant.
  useEffect(() => {
    if (!variant || !stockMap) return;
    setLocalQuantity(stockMap[variant.id] ?? 0);
    setDetailFailed(false);
    getVariantStockSummary(variant.id)
      .then(setSummary)
      .catch(() => setDetailFailed(true));
    getVariantOwed(variant.id)
      .then(setOwed)
      .catch(() => setOwed(0));
    listInventoryBatches(variant.id)
      .then((batches) => {
        setLocalBatches(
          batches.map((batch) => ({
            id: batch.id,
            batchNo: `B${localDay(batch.receivedAt).slice(2).replaceAll("-", "")}`,
            barcode: batch.barcode,
            receivedOn: localDay(batch.receivedAt),
            received: batch.receivedQuantity,
            remaining: batch.availableQuantity,
            unitCost: Number(batch.unitCost),
          })),
        );
      })
      .catch(() => setDetailFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant?.id, stockMap, detailKey]);

  const item: StockItem | null =
    variant && localQuantity !== null
      ? {
          sku: variant.sku ?? variant.id,
          unit: variant.unit,
          quantity: localQuantity,
          price: Number(variant.basePrice),
          purchasePrice: summary?.averageCost ?? 0,
        }
      : null;

  const batchesWithStock = useMemo(
    () => localBatches.filter((batch) => batch.remaining > 0),
    [localBatches],
  );

  async function handleRecord(input: MovementInput): Promise<string | null> {
    if (!variant) return null;
    const isNewBatch = input.batchId === NEW_BATCH_ID;
    const error = await recordMovement(variant.id, {
      batchId: isNewBatch ? null : input.batchId,
      action: input.action,
      quantity: input.quantity,
      unitCost: isNewBatch ? input.unitCost : undefined,
      note: input.note.trim() || undefined,
    });
    if (error) return error;

    setRecording(false);
    setNotice(
      isNewBatch ? `${input.quantity} ${item?.unit ?? ""} added as a new batch.` : "Stock updated.",
    );
    void reload();
    return null;
  }

  async function handleAddVariant(
    input: VariantInput,
  ): Promise<{ sku: string; error: string } | null> {
    if (!product) return null;
    const result = await createVariant(product.id, {
      name: input.name,
      sku: input.sku.trim() === "" ? undefined : input.sku,
      basePrice: input.price,
      gstRate: input.gstRate,
      gstIncluded: input.gstIncluded,
      description: input.description,
      openingQuantity: input.quantity || undefined,
      openingUnitCost: input.quantity ? input.purchasePrice : undefined,
    });
    if (typeof result === "string") {
      return { sku: input.sku, error: result };
    }
    setProduct(result);
    setAddingVariant(false);
    void reload();
    router.push(`/stocks/${encodeURIComponent(product.id)}/variants`);
    return null;
  }

  const backHref =
    product && product.variants.length > 1
      ? `/stocks/${encodeURIComponent(productId)}/variants`
      : "/stocks";

  const message =
    product === undefined
      ? failed
        ? null
        : "Loading stock..."
      : !product
        ? "We couldn't find this product."
        : !variant
          ? "Choose a variant from the variant list to see its stock."
          : null;

  const subtitle = product && variant ? `Variant ${variant.name}` : undefined;

  return (
    <div>
      <PageHeader
        title={product ? product.name : "Stock"}
        subtitle={subtitle}
        backHref={backHref}
        backLabel={product && product.variants.length > 1 ? "Back to variants" : "Back to stocks"}
        actionBelow
        action={
          item && canEdit ? (
            <div style={{ display: "flex", gap: spacing[3] }}>
              <Button
                variant="secondary"
                style={buttonStyle}
                onClick={() => setAddingVariant(true)}
              >
                Add variant
              </Button>
              <Button variant="primary" style={buttonStyle} onClick={() => setRecording(true)}>
                Record movement
              </Button>
            </div>
          ) : null
        }
      />

      {product === undefined && failed ? (
        <LoadError message="Couldn't load this item's stock." onRetry={reload} retrying={loading} />
      ) : message ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {message}
        </div>
      ) : item ? (
        <>
          {notice ? <Notice style={{ marginBottom: spacing[4] }}>{notice}</Notice> : null}
          {failed || detailFailed ? (
            <LoadError
              message="Couldn't refresh this item's stock."
              onRetry={() => {
                if (failed) void reload();
                setDetailKey((key) => key + 1);
              }}
              retrying={loading}
              style={{ marginBottom: spacing[4] }}
            />
          ) : null}
          {owed > 0 ? (
            <Notice style={{ marginBottom: spacing[4] }}>
              Owed to till sales: {owed} {item.unit}. These were sold on a till before the stock was
              recorded. It settles by itself when stock is received, added or counted.
            </Notice>
          ) : null}
          <div style={{ marginTop: isMobile ? 0 : spacing[8] }}>
            <Tabs aria-label="Stock sections" tabs={TABS} value={tab} onChange={setTab} />
          </div>
          <div
            role="tabpanel"
            aria-labelledby={`tab-${tab}`}
            style={{ marginTop: isMobile ? spacing[5] : spacing[8] }}
          >
            {tab === "overview" ? <StockOverviewTab item={item} summary={summary} /> : null}
            {tab === "current" ? (
              <CurrentBatchesTab
                item={item}
                batches={batchesWithStock}
                title={product && variant ? `${product.name} - ${variant.name}` : ""}
              />
            ) : null}
            {tab === "purchases" ? (
              <PurchaseHistoryTab item={item} variantId={variant?.id ?? ""} />
            ) : null}
            {tab === "movements" ? (
              <StockMovementsTab
                variantId={variant?.id ?? ""}
                unit={item.unit}
                reloadSignal={stockMap}
              />
            ) : null}
          </div>
          <RecordMovementSheet
            open={recording}
            onClose={() => setRecording(false)}
            batches={localBatches}
            unit={item.unit}
            newBatchUnitCost={summary?.latestCost ?? null}
            onSubmit={handleRecord}
          />
          <VariantSheet
            open={addingVariant}
            variant={null}
            existingNames={product?.variants.map((row) => row.name) ?? []}
            allowZeroStock
            onClose={() => setAddingVariant(false)}
            onSubmit={handleAddVariant}
          />
        </>
      ) : null}
    </div>
  );
}
