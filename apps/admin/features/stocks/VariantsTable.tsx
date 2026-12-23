"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  IconButton,
  Input,
  LoadError,
  Table,
  textStyle,
  type TableColumn,
  useScreenSize,
} from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useMemo, useState } from "react";
import { useAccess } from "../../lib/access";
import { formatPrice, stockStatus } from "../../lib/stock-display";
import { createVariant, updateVariant, type RealVariant } from "../../lib/realProducts";
import { useProductStock } from "./useStockData";
import type { Variant, VariantInput } from "./stocks";
import PageHeader from "../../components/PageHeader";
import VariantSheet from "../../components/VariantSheet";

// Shapes a real variant the way VariantSheet expects to seed its fields for editing.
function toSheetVariant(variant: RealVariant, stock: Record<string, number> | null): Variant {
  return {
    name: variant.name,
    sku: variant.sku ?? "",
    price: Number(variant.basePrice),
    gstRate: Number(variant.gstRate),
    gstIncluded: variant.gstIncluded,
    description: variant.description ?? "",
    purchasePrice: 0,
    quantity: stock?.[variant.id] ?? 0,
    unit: variant.unitId,
  };
}

export default function VariantsTable({ productId }: { productId: string }) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const canEdit = useAccess().can("stocks", "edit");
  const router = useNavigate();
  // Products and stock, loaded together; a failed load shows Try again instead of "Loading...".
  // Only this product and its own stock.
  const { product, setProduct, stock, failed, loading, reload } = useProductStock(productId);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<RealVariant | null>(null);
  const [adding, setAdding] = useState(false);

  // Stable references - VariantSheet re-seeds its fields whenever these
  // change identity, so recomputing them on every render (even when
  // `editing`/`units` haven't actually changed) would wipe out whatever the
  // user had already typed.
  const sheetVariant = useMemo(
    () => (editing ? toSheetVariant(editing, stock) : null),
    [editing, stock],
  );

  function closeSheet() {
    setEditing(null);
    setAdding(false);
  }

  async function handleSubmit(input: VariantInput): Promise<{ sku: string; error: string } | null> {
    if (!product) {
      closeSheet();
      return null;
    }
    const result = editing
      ? await updateVariant(editing.id, {
          name: input.name,
          sku: input.sku.trim() === "" ? undefined : input.sku,
          basePrice: input.price,
          gstRate: input.gstRate,
          gstIncluded: input.gstIncluded,
          description: input.description,
        })
      : await createVariant(product.id, {
          name: input.name,
          sku: input.sku.trim() === "" ? undefined : input.sku,
          basePrice: input.price,
          gstRate: input.gstRate,
          gstIncluded: input.gstIncluded,
          description: input.description,
          openingQuantity: input.quantity || undefined,
          openingUnitCost: input.quantity ? input.purchasePrice : undefined,
        });
    if (typeof result === "string") return { sku: input.sku, error: result };
    setProduct(result);
    void reload();
    closeSheet();
    return null;
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const variants = product?.variants ?? [];
    if (!q) return variants;
    return variants.filter(
      (variant) =>
        variant.name.toLowerCase().includes(q) || (variant.sku ?? "").toLowerCase().includes(q),
    );
  }, [product, query]);

  const columns: TableColumn<RealVariant>[] = [
    {
      key: "name",
      header: "Variant",
      width: "24%",
      phone: "title",
      render: (variant) => variant.name,
    },
    {
      key: "sku",
      header: "SKU",
      phone: "subtitle",
      render: (variant) => (
        <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
          {variant.sku ?? "-"}
        </span>
      ),
    },
    {
      key: "price",
      header: "Selling price",
      render: (variant) => (
        <span style={textStyle("data")}>{formatPrice(Number(variant.basePrice))}</span>
      ),
    },
    {
      key: "gst",
      header: "GST",
      render: (variant) => (
        <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
          {Number(variant.gstRate)
            ? `${Number(variant.gstRate)}% ${variant.gstIncluded ? "incl." : "excl."}`
            : "—"}
        </span>
      ),
    },
    {
      key: "quantity",
      header: "Stock",
      render: (variant) => (
        <span style={textStyle("data")}>{stock ? (stock[variant.id] ?? 0) : "..."}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      phone: "aside",
      render: (variant) => {
        if (!stock) return null;
        const status = stockStatus(stock[variant.id] ?? 0);
        return (
          <Badge tone={status.tone} style={{ whiteSpace: "nowrap" }}>
            {status.label}
          </Badge>
        );
      },
    },
    {
      key: "actions",
      header: "Actions",
      phone: "actions",
      align: "right",
      width: "88px",
      render: (variant) => (
        <IconButton
          icon="edit"
          label={`Edit ${variant.name}`}
          onClick={(event) => {
            event.stopPropagation();
            setEditing(variant);
          }}
        />
      ),
    },
  ];

  const message =
    product === undefined
      ? failed
        ? null
        : "Loading variants..."
      : product === null
        ? "We couldn't find this product."
        : null;

  return (
    <div>
      <PageHeader
        title={product ? product.name : "Variants"}
        subtitle={product ? `${product.variants.length} variants` : undefined}
        backHref="/stocks"
        backLabel="Back to stocks"
      />

      {product ? (
        <div
          style={{
            display: "flex",
            // On a phone the button goes under the search box, both full width.
            flexDirection: isMobile ? "column" : undefined,
            alignItems: isMobile ? "stretch" : "center",
            justifyContent: "space-between",
            gap: isMobile ? spacing[3] : spacing[4],
            marginBottom: spacing[6],
          }}
        >
          <div style={{ maxWidth: isMobile ? undefined : 360, width: "100%" }}>
            <Input
              type="search"
              placeholder="Search variants, SKUs..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search variants"
            />
          </div>
          {canEdit ? (
            <Button variant="primary" onClick={() => setAdding(true)}>
              Add new variant
            </Button>
          ) : null}
        </div>
      ) : null}

      {failed && product !== undefined ? (
        <LoadError
          message="Couldn't refresh the variants."
          onRetry={reload}
          retrying={loading}
          style={{ marginBottom: spacing[4] }}
        />
      ) : null}
      {product === undefined && failed ? (
        <LoadError message="Couldn't load the variants." onRetry={reload} retrying={loading} />
      ) : message ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {message}
        </div>
      ) : product && filtered.length === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          No variants match your search.
        </div>
      ) : product ? (
        <Table
          columns={canEdit ? columns : columns.filter((column) => column.key !== "actions")}
          rows={filtered}
          getRowKey={(variant) => variant.id}
          onRowClick={(variant) =>
            router.push(
              `/stocks/${encodeURIComponent(product.id)}/current-stock?variant=${encodeURIComponent(variant.id)}`,
            )
          }
        />
      ) : null}
      <VariantSheet
        open={adding || editing !== null}
        variant={sheetVariant}
        existingNames={(product?.variants ?? [])
          .filter((variant) => variant.id !== editing?.id)
          .map((variant) => variant.name)}
        allowZeroStock
        onClose={closeSheet}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
