"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Modal, NumberInput, textStyle, useScreenSize } from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { listRealProducts, updateVariant, type RealVariant } from "../lib/realProducts";
import { useSingleFlight } from "../lib/useSingleFlight";

interface EditProductPriceModalProps {
  /** The inventory product whose price is being changed; null keeps the dialog closed. */
  product: { id: string; name: string } | null;
  onClose: () => void;
  /** Called after at least one price was saved, so the list can refresh. */
  onSaved: (message: string) => void;
}

/**
 * Changes the selling price of an inventory product from the Catalogue. The price lives on the
 * product's variants in this store, so this saves through the same call Stocks uses
 * (updateVariant, which needs stocks:edit); the tills pick it up on their next sync. One row per
 * active variant, and only the prices that were actually changed are sent.
 */
export default function EditProductPriceModal({
  product,
  onClose,
  onSaved,
}: EditProductPriceModalProps) {
  const { colors, spacing } = useTheme();
  const isMobile = useScreenSize() === "mobile";
  const phoneButton = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;
  const { busy, run } = useSingleFlight();
  const [variants, setVariants] = useState<RealVariant[] | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    setVariants(null);
    setError(null);
    listRealProducts()
      .then((all) => {
        if (cancelled) return;
        const active = (all.find((row) => row.id === product.id)?.variants ?? []).filter(
          (variant) => variant.status === "active",
        );
        setVariants(active);
        setPrices(Object.fromEntries(active.map((variant) => [variant.id, variant.basePrice])));
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load this product's prices. Close and try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [product]);

  function problem(variant: RealVariant): string | null {
    const raw = (prices[variant.id] ?? "").trim();
    const value = Number(raw);
    if (raw === "" || Number.isNaN(value)) return "Enter the price.";
    if (value < 0) return "Price can't be negative.";
    return null;
  }

  const changed = (variants ?? []).filter(
    (variant) => Number(prices[variant.id]) !== Number(variant.basePrice),
  );
  const valid = (variants ?? []).every((variant) => problem(variant) === null);

  function save() {
    return run(async () => {
      setError(null);
      let saved = 0;
      for (const variant of changed) {
        const result = await updateVariant(variant.id, {
          name: variant.name,
          sku: variant.sku ?? undefined,
          basePrice: Number(prices[variant.id]),
        });
        if (typeof result === "string") {
          setError(result);
          if (saved > 0) onSaved(`${product?.name} price updated (some changes were not saved).`);
          return;
        }
        saved += 1;
      }
      if (saved > 0) onSaved(`${product?.name} price updated.`);
      onClose();
    });
  }

  return (
    <Modal open={product !== null} onClose={busy ? () => undefined : onClose}>
      <form
        style={{ width: 460, maxWidth: "100%" }}
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && changed.length > 0) void save();
        }}
      >
        <div style={{ ...textStyle("title3"), color: colors.ink }}>Edit price: {product?.name}</div>
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[2] }}>
          This changes the selling price in inventory for this store. The tills update on their next
          sync.
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: spacing[4],
            marginTop: spacing[5],
            // With many variants the prices scroll, so the buttons stay on screen.
            ...(isMobile ? { maxHeight: "45vh", overflowY: "auto" as const } : null),
          }}
        >
          {variants === null && !error ? (
            <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>Loading...</div>
          ) : (
            (variants ?? []).map((variant) => {
              const message = problem(variant);
              return (
                <div
                  key={variant.id}
                  style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}
                >
                  <label
                    htmlFor={`price-${variant.id}`}
                    style={{ ...textStyle("caption"), color: colors.inkMuted }}
                  >
                    {(variants ?? []).length > 1 ? variant.name.toUpperCase() : "PRICE"} (PER{" "}
                    {variant.unit.toUpperCase()})
                  </label>
                  <NumberInput
                    id={`price-${variant.id}`}
                    autoComplete="off"
                    value={prices[variant.id] ?? ""}
                    disabled={busy}
                    aria-invalid={message ? true : undefined}
                    onChange={(typed) => {
                      setPrices((current) => ({ ...current, [variant.id]: typed }));
                      setError(null);
                    }}
                  />
                  {message ? (
                    <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
                      {message}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        {error ? (
          <div
            role="alert"
            style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[3] }}
          >
            {error}
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: spacing[3],
            marginTop: spacing[6],
          }}
        >
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={onClose}
            style={phoneButton}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!valid || changed.length === 0 || variants === null}
            style={phoneButton}
          >
            Save price
          </Button>
        </div>
      </form>
    </Modal>
  );
}
