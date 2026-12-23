"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealProduct } from "../../lib/realProducts";
import { getProductStock } from "../../lib/realStock";

/**
 * One product and the stock on hand for each of its variants, for the product's variants page and
 * a variant's stock page - not every product and the whole shop's stock (docs/stock-chunks.md,
 * chunk 7). A failed load is reported (`failed`) instead of leaving the page on "Loading...";
 * `reload` tries again and also refreshes after a change.
 */
export function useProductStock(productId: string) {
  // undefined while loading, null when there is no such product.
  const [product, setProduct] = useState<RealProduct | null | undefined>(undefined);
  // null while loading, so a variant with real stock can't flash "Out of stock" first.
  const [stock, setStock] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  // Only the newest load may change the page, so a slow, older answer never overwrites a newer one.
  const latest = useRef(0);

  const reload = useCallback(() => {
    const run = ++latest.current;
    setLoading(true);
    return getProductStock(productId)
      .then((row) => {
        if (run !== latest.current) return;
        if (row) {
          const { onHand: _onHand, stockStatus: _status, variantStock, ...rest } = row;
          setProduct(rest);
          setStock(variantStock);
        } else {
          setProduct(null);
          setStock({});
        }
        setFailed(false);
      })
      .catch(() => {
        if (run === latest.current) setFailed(true);
      })
      .finally(() => {
        if (run === latest.current) setLoading(false);
      });
  }, [productId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { product, setProduct, stock, failed, loading, reload };
}
