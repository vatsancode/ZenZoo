"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useTransition } from "react";
import { finishProgress, startProgress } from "./navigationProgress";

/**
 * A drop-in for `useRouter()` where only `push` is needed. It does three things the plain
 * router doesn't:
 *  - switches the top progress bar on straight away, so a click always shows something;
 *  - ignores a second click while the first is still on its way (rows, Add, Edit...);
 *  - reports `pending` so a button can show its spinner until the next page has opened.
 */
export function useNavigate() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const locked = useRef(false);

  // The page has opened (or the move failed): let go.
  useEffect(() => {
    if (!pending && locked.current) {
      locked.current = false;
      finishProgress();
    }
  }, [pending]);

  const push = useCallback(
    (href: string) => {
      if (locked.current) return;
      locked.current = true;
      startProgress();
      startTransition(() => {
        router.push(href);
      });
    },
    [router],
  );

  return useMemo(() => ({ push, pending }), [push, pending]);
}
