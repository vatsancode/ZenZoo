"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Icon, Input, textStyle, useScreenSize } from "@zenzoo/ui-web";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { searchUnits, type SellableUnit } from "../sales/sales";
import { formatPrice } from "../../lib/stock-display";

interface PosProductGridProps {
  units: SellableUnit[];
  loadState: "loading" | "failed" | "ready";
  /** Units already in the cart, so a tile can say how many. */
  inCart: Record<string, number>;
  onAdd: (unit: SellableUnit) => void;
}

type Source = "all" | "quick" | "inventory" | "made";
type View = "quick" | "categories";

const VIEWS: { value: View; label: string }[] = [
  { value: "quick", label: "Quick adds" },
  { value: "categories", label: "Categories" },
];

const SOURCES: { value: Source; label: string; matches: (unit: SellableUnit) => boolean }[] = [
  { value: "all", label: "All items", matches: () => true },
  // Priced at the till for each sale.
  { value: "quick", label: "Quick adds", matches: (unit) => unit.customPrice === true },
  { value: "inventory", label: "From inventory", matches: (unit) => !unit.service },
  { value: "made", label: "Made to order", matches: (unit) => unit.service === true },
];

/**
 * Every product as a tile, to tap into the cart. Narrow them with the chips: where an item comes
 * from (inventory, made to order, quick adds). Typing filters too (by name, SKU or category), and Enter on an
 * exact SKU adds it, so a barcode scanner works without touching the screen.
 */
export default function PosProductGrid({ units, loadState, inCart, onAdd }: PosProductGridProps) {
  const { colors, radius, spacing } = useTheme();
  const isDesktop = useScreenSize() === "desktop";
  const [source, setSource] = useState<Source>("all");
  const [view, setView] = useState<View>("quick");
  const [category, setCategory] = useState("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<string | null>(null);

  const categories = useMemo(
    () =>
      [...new Set(units.map((unit) => unit.category).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [units],
  );

  const shown = useMemo(() => {
    const matchesSource =
      view === "categories"
        ? (unit: SellableUnit) => category === "all" || unit.category === category
        : (SOURCES.find((item) => item.value === source)?.matches ?? (() => true));
    const pool = query.trim() === "" ? units : searchUnits(units, query);
    return pool.filter(matchesSource);
  }, [units, view, category, source, query]);

  // Close the menu on a click anywhere else, or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const away = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);

  function pick(unit: SellableUnit) {
    if (unit.stock <= 0) return;
    onAdd(unit);
    setAdded(unit.name);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setQuery("");
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    const code = query.trim().toLowerCase();
    // A scanned code is an exact SKU: add it, then clear the box for the next scan.
    const exact = code ? units.find((unit) => unit.code?.toLowerCase() === code) : undefined;
    const choice = exact ?? (shown.length === 1 ? shown[0] : undefined);
    if (choice) {
      pick(choice);
      setQuery("");
    }
  }

  const chip = (selected: boolean): CSSProperties => ({
    ...textStyle("callout"),
    flex: "none",
    height: 36,
    paddingInline: spacing[4],
    borderRadius: radius.full,
    border: `1px solid ${selected ? colors.accent : colors.border}`,
    backgroundColor: selected ? colors.accent : "transparent",
    color: selected ? colors.onAccent : colors.inkMuted,
    cursor: "pointer",
    whiteSpace: "nowrap",
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
      <Input
        id="pos-search"
        autoFocus
        autoComplete="off"
        placeholder="Scan a barcode, or search by name, SKU or category..."
        aria-label="Find a product"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={handleKeyDown}
        style={{ height: 52, paddingInline: spacing[5] }}
      />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: spacing[4],
          // Tablet and phone: a line and more room between the filters and the tiles.
          ...(isDesktop
            ? null
            : {
                paddingBottom: spacing[4],
                marginBottom: spacing[1],
                borderBottom: `1px solid ${colors.border}`,
              }),
        }}
      >
        <div ref={menuRef} style={{ position: "relative", flex: "none" }}>
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            style={{
              ...textStyle("bodyMedium"),
              display: "inline-flex",
              alignItems: "center",
              gap: spacing[1],
              border: "none",
              background: "transparent",
              color: colors.ink,
              cursor: "pointer",
              padding: 0,
              whiteSpace: "nowrap",
            }}
          >
            {VIEWS.find((item) => item.value === view)?.label}
            <Icon name="chevronDown" size={16} />
          </button>
          {menuOpen ? (
            <div
              role="listbox"
              aria-label="Filter by"
              style={{
                position: "absolute",
                top: "calc(100% + 8px)",
                left: 0,
                zIndex: 10,
                minWidth: 160,
                padding: spacing[1],
                borderRadius: radius.md,
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.surfaceRaised,
              }}
            >
              {VIEWS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="option"
                  aria-selected={view === item.value}
                  onClick={() => {
                    setView(item.value);
                    setMenuOpen(false);
                  }}
                  style={{
                    ...textStyle("callout"),
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: `${spacing[2]}px ${spacing[3]}px`,
                    border: "none",
                    borderRadius: radius.sm,
                    background: view === item.value ? colors.surfaceSunken : "transparent",
                    color: view === item.value ? colors.ink : colors.inkMuted,
                    cursor: "pointer",
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div
          aria-hidden="true"
          style={{ flex: "none", width: 1, height: 24, backgroundColor: colors.border }}
        />

        <div
          role="group"
          aria-label={view === "categories" ? "Category" : "Where the item comes from"}
          style={{
            display: "flex",
            gap: spacing[2],
            overflowX: "auto",
            // Swiped on a touch screen, so no scrollbar there to crowd the chips.
            ...(isDesktop ? { paddingBottom: spacing[1] } : { scrollbarWidth: "none" }),
          }}
        >
          {view === "categories"
            ? ["all", ...categories].map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={category === name}
                  onClick={() => setCategory(name)}
                  style={chip(category === name)}
                >
                  {name === "all" ? "All items" : name}
                </button>
              ))
            : SOURCES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={source === item.value}
                  onClick={() => setSource(item.value)}
                  style={chip(source === item.value)}
                >
                  {item.label}
                </button>
              ))}
        </div>
      </div>

      {/* Spoken to screen readers only; sighted cashiers see the count badge on the tile. */}
      <div
        aria-live="polite"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0 0 0 0)",
        }}
      >
        {added ? `Added ${added}` : ""}
      </div>

      {shown.length === 0 ? (
        <div
          style={{
            ...textStyle("callout"),
            color: colors.inkMuted,
            textAlign: "center",
            padding: `${spacing[12]}px ${spacing[4]}px`,
            backgroundColor: colors.surfaceSunken,
            borderRadius: radius.lg,
          }}
        >
          {units.length > 0
            ? "Nothing matches these filters."
            : loadState === "loading"
              ? "Loading products..."
              : loadState === "failed"
                ? "Couldn't load the products. Refresh the page to try again."
                : "No products to sell yet."}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(auto-fill, minmax(${isDesktop ? 230 : 140}px, 1fr))`,
            gap: spacing[2],
          }}
        >
          {shown.map((unit) => {
            const out = unit.stock <= 0;
            const count = inCart[unit.sku] ?? 0;
            return (
              <button
                key={unit.sku}
                type="button"
                disabled={out}
                onClick={() => pick(unit)}
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: spacing[2],
                  minHeight: isDesktop ? 168 : 128,
                  padding: isDesktop ? spacing[5] : spacing[4],
                  border: `1px solid ${count > 0 ? colors.accent : "transparent"}`,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceRaised,
                  color: out ? colors.inkFaint : colors.ink,
                  textAlign: "left",
                  cursor: out ? "not-allowed" : "pointer",
                  opacity: out ? 0.6 : 1,
                }}
              >
                {count > 0 ? (
                  <span
                    style={{
                      ...textStyle("caption"),
                      position: "absolute",
                      top: spacing[2],
                      right: spacing[2],
                      minWidth: 22,
                      height: 22,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: radius.full,
                      backgroundColor: colors.accent,
                      color: colors.onAccent,
                    }}
                  >
                    {count}
                  </span>
                ) : null}
                <span
                  style={{
                    ...textStyle("headline"),
                    overflowWrap: "anywhere",
                    paddingRight: count > 0 ? spacing[6] : 0,
                  }}
                >
                  {unit.name}
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}>
                  <span
                    style={{
                      ...textStyle("footnote"),
                      // Grey like the rest of the stock lines; only "Out of stock" is flagged.
                      color: out ? colors.danger : colors.inkMuted,
                    }}
                  >
                    {unit.service ? "Made to order" : out ? "Out of stock" : `${unit.stock} left`}
                  </span>
                  <span style={textStyle("data")}>
                    {unit.customPrice ? "Custom price" : formatPrice(unit.price)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
