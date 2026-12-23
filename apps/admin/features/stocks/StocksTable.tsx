"use client";

import { useTheme, type ColorTokens, type Spacing } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  IconButton,
  Input,
  LoadError,
  Notice,
  Pagination,
  Table,
  textStyle,
  type TableColumn,
  useScreenSize,
} from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAccess } from "../../lib/access";
import {
  createProduct,
  updateProduct,
  updateProductUnit,
  updateVariant,
  type RealProduct,
} from "../../lib/realProducts";
import { listStockPage, type StockPage, type StockRow } from "../../lib/realStock";
import { formatPrice, stockStatus } from "../../lib/stock-display";
import type { CategoryResponse } from "../../lib/catalogue";
import { lookupCategories, lookupUnits } from "../../lib/lookups";
import type { Unit as RealUnit } from "../settings/units";
import AddStockSheet, { type StockFormInput } from "../../components/AddStockSheet";

const PAGE_SIZES = [10, 25, 50];

interface ListState {
  query: string;
  page: number;
  pageSize: number;
}

/** The search and page from the address, so Back from a product returns to where you were. */
function readListState(params: URLSearchParams): ListState {
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    query: params.get("q") ?? "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 10,
  };
}

function writeListState(state: ListState): void {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== 10) params.set("size", String(state.pageSize));
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

// A single price, or "low - high" when a product's variants are priced differently.
function priceLabel(product: RealProduct): string {
  const prices = product.variants.map((variant) => Number(variant.basePrice));
  if (prices.length === 0) return formatPrice(0);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  return low === high ? formatPrice(low) : `${formatPrice(low)} - ${formatPrice(high)}`;
}

// A product with exactly one variant goes straight to its stock; more than
// one opens the variant list first - mirrors the old "simple vs variant
// product" split, except every real product always has >=1 variant.
function productHref(product: RealProduct): string {
  if (product.variants.length === 1) {
    return `/stocks/${encodeURIComponent(product.id)}/current-stock?variant=${encodeURIComponent(product.variants[0]!.id)}`;
  }
  return `/stocks/${encodeURIComponent(product.id)}/variants`;
}

export default function StocksTable() {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const { can } = useAccess();
  const canEdit = can("stocks", "edit");
  // Adding a unit or category is a Settings write, whatever the role may do in Stocks.
  const canCreateLookups = can("settings", "edit");
  const router = useNavigate();
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(new URLSearchParams(searchParams.toString())));
  const [query, setQuery] = useState(initial.query);
  // The search sent to the server: typing waits a moment so every keystroke isn't a request.
  const [search, setSearch] = useState(initial.query.trim());
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  // One page from the server, with each product's stock; null until the first answer arrives.
  const [result, setResult] = useState<StockPage | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  // Bumped by Try again and after a save, so the same page is asked for once more.
  const [refreshKey, setRefreshKey] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<StockRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [units, setUnits] = useState<RealUnit[]>([]);
  const [categories, setCategories] = useState<CategoryResponse[]>([]);

  function refresh() {
    setRefreshKey((key) => key + 1);
  }

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  // One page at a time. Aborting the last request means a slow, older answer never overwrites a newer one.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    listStockPage(search, page, pageSize, controller.signal)
      .then((next) => {
        setResult(next);
        setLoadFailed(false);
        // The server sends the last real page when asked past the end; follow it.
        if (next.page !== page) setPage(next.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [search, page, pageSize, refreshKey]);

  useEffect(() => {
    writeListState({ query: search, page, pageSize });
  }, [search, page, pageSize]);

  useEffect(() => {
    lookupUnits().then(setUnits);
    lookupCategories().then(setCategories);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function closeSheet() {
    setAddOpen(false);
    setEditing(null);
  }

  // Editing a product that has only its one starting variant edits both the
  // product (name/category) and that variant (SKU/price) - a real
  // multi-variant product only ever has its name/category touched here, the
  // rest stays on the variants page, same as the form itself already shows.
  // Unit is the one field that's genuinely product-wide: changing it bulk-
  // updates every variant, regardless of how many there are.
  async function handleSubmit(
    input: StockFormInput,
  ): Promise<{ sku: string; error: string; field?: "name"; name?: string } | null> {
    // The list holds one page, so a repeated product name is looked up on the server.
    const name = input.name.trim();
    if (!editing || editing.name.trim().toLowerCase() !== name.toLowerCase()) {
      try {
        const found = await listStockPage(name, 1, 50);
        const taken = found.items.some(
          (row) => row.id !== editing?.id && row.name.trim().toLowerCase() === name.toLowerCase(),
        );
        if (taken)
          return {
            sku: input.sku,
            error: "A product with this name already exists.",
            field: "name",
            name: input.name,
          };
      } catch {
        // Couldn't check: carry on; saving tells us if anything else is wrong.
      }
    }
    if (editing) {
      const productResult = await updateProduct(editing.id, {
        name: input.name,
        categoryId: input.categoryId,
        hsnCode: input.hsnCode,
      });
      if (typeof productResult === "string") return { sku: input.sku, error: productResult };

      if (input.unitId !== editing.variants[0]?.unitId) {
        const unitResult = await updateProductUnit(editing.id, input.unitId);
        if (typeof unitResult === "string") return { sku: input.sku, error: unitResult };
      }

      if (editing.variantCount === 1) {
        const soleVariant = editing.variants[0]!;
        const variantResult = await updateVariant(soleVariant.id, {
          name: input.name,
          sku: input.sku || undefined,
          basePrice: input.price,
          gstRate: input.gstRate,
          gstIncluded: input.gstIncluded,
          description: input.description,
        });
        if (typeof variantResult === "string") return { sku: input.sku, error: variantResult };
      }

      closeSheet();
      setNotice(`${input.name} updated.`);
      refresh();
      return null;
    }

    const result = await createProduct({
      name: input.name,
      variantName: input.hasVariants ? input.variantName : undefined,
      sku: input.sku || undefined,
      basePrice: input.price,
      gstRate: input.gstRate,
      gstIncluded: input.gstIncluded,
      hsnCode: input.hsnCode,
      description: input.description,
      unitId: input.unitId,
      categoryId: input.categoryId,
      openingQuantity: input.openingQuantity || undefined,
      openingUnitCost: input.openingQuantity ? input.openingUnitCost : undefined,
    });
    if (typeof result === "string") return { sku: input.sku, error: result };

    closeSheet();
    // Route by what was asked for (the toggle), not the variant count a
    // freshly-created product happens to have - "Has variants" on still
    // only creates the one, first variant, same count as "off" would, so
    // the count alone can't tell them apart yet.
    router.push(
      input.hasVariants
        ? `/stocks/${encodeURIComponent(result.id)}/variants`
        : `/stocks/${encodeURIComponent(result.id)}/current-stock?variant=${encodeURIComponent(result.variants[0]!.id)}`,
    );
    return null;
  }

  const columns: TableColumn<StockRow>[] = [
    {
      key: "name",
      header: "Product",
      width: "28%",
      phone: "title",
      render: (product) => product.name,
    },
    {
      key: "sku",
      header: "SKU",
      phone: "subtitle",
      render: (product) => (
        <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>
          {product.variants.length === 1
            ? (product.variants[0]!.sku ?? "-")
            : `${product.variants.length} variants`}
        </span>
      ),
    },
    {
      key: "price",
      header: "Price",
      render: (product) => <span style={textStyle("data")}>{priceLabel(product)}</span>,
    },
    {
      key: "quantity",
      header: "Stock",
      render: (product) => <span style={textStyle("data")}>{product.onHand}</span>,
    },
    {
      key: "status",
      header: "Status",
      phone: "aside",
      render: (product) => {
        const status = stockStatus(product.onHand);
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
      render: (product) => (
        <IconButton
          icon="edit"
          label={`Edit ${product.name}`}
          onClick={(event) => {
            event.stopPropagation();
            setEditing(product);
          }}
        />
      ),
    },
  ];

  return (
    <div>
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
            placeholder="Search products, SKUs..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search products"
          />
        </div>
        {canEdit ? (
          <Button variant="primary" onClick={() => setAddOpen(true)}>
            Add new product
          </Button>
        ) : null}
      </div>

      {notice ? <Notice style={{ marginBottom: spacing[4] }}>{notice}</Notice> : null}

      {loadFailed && result !== null ? (
        <LoadError
          message="Couldn't refresh the products."
          onRetry={refresh}
          retrying={loading}
          style={{ marginBottom: spacing[4] }}
        />
      ) : null}
      {result === null && loadFailed ? (
        <LoadError message="Couldn't load the products." onRetry={refresh} retrying={loading} />
      ) : result === null ? (
        <EmptyState colors={colors} spacing={spacing} message="Loading products..." />
      ) : result.items.length === 0 ? (
        <EmptyState
          colors={colors}
          spacing={spacing}
          message={
            search
              ? "No products match your search."
              : canEdit
                ? "No products yet. Add your first one."
                : "No products yet."
          }
        />
      ) : (
        <>
          <Table
            columns={canEdit ? columns : columns.filter((column) => column.key !== "actions")}
            rows={result.items}
            getRowKey={(product) => product.id}
            onRowClick={(product) => router.push(productHref(product))}
          />
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={result.total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}
      <AddStockSheet
        open={addOpen || editing !== null}
        existingNames={[]}
        product={editing}
        units={units}
        onUnitsChanged={setUnits}
        categories={categories}
        canCreateUnit={canCreateLookups}
        canCreateCategory={canCreateLookups}
        onCategoryCreated={(row) => setCategories((current) => [...current, row])}
        onClose={closeSheet}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

function EmptyState({
  colors,
  spacing,
  message,
}: {
  colors: ColorTokens;
  spacing: Spacing;
  message: string;
}) {
  return (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
      {message}
    </div>
  );
}
