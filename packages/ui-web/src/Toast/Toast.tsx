"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { textStyle } from "../internal/textStyle";

/**
 * One toast for a whole web app. Wrap the app in <ToastProvider> once (apps/admin's layout), then
 * call `useToast().show("Saved")` from any screen. Do not draw a notification inside a screen.
 * The native twin in @zenzoo/ui-native has the same useToast().show(message, { tone }) API.
 */

export type ToastTone = "default" | "success" | "error";

export interface ToastOptions {
  tone?: ToastTone;
  /** How long it stays before going away on its own. Default 4 seconds. */
  durationMs?: number;
}

interface ToastApi {
  show: (message: string, options?: ToastOptions) => void;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

const ToastContext = createContext<ToastApi | null>(null);

const MAX_VISIBLE = 3;
const DEFAULT_DURATION_MS = 4000;
const ANIMATION_MS = 160;

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>.");
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const show = useCallback((message: string, options: ToastOptions = {}) => {
    nextId.current += 1;
    const toast: ToastItem = {
      id: nextId.current,
      message,
      tone: options.tone ?? "default",
      durationMs: options.durationMs ?? DEFAULT_DURATION_MS,
    };
    // Newest last; if too many pile up, the oldest goes.
    setToasts((current) => [...current, toast].slice(-MAX_VISIBLE));
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const api = useMemo<ToastApi>(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* pointer-events none: the empty area around a toast never blocks clicks on the page. */}
      <div
        style={{
          position: "fixed",
          top: spacing[4],
          left: spacing[4],
          right: spacing[4],
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: spacing[2],
          zIndex: 1000,
          pointerEvents: "none",
        }}
      >
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} onDone={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ToastItem; onDone: (id: number) => void }) {
  const { colors, spacing, radius, elevation } = useTheme();
  const [shown, setShown] = useState(false);
  const closing = useRef(false);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    setTimeout(() => onDone(toast.id), ANIMATION_MS);
  }, [onDone, toast.id]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    const timer = setTimeout(close, toast.durationMs);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [close, toast.durationMs]);

  const background =
    toast.tone === "success" ? colors.success : toast.tone === "error" ? colors.danger : colors.ink;
  const text = toast.tone === "default" ? colors.surfaceCanvas : colors.onAccent;

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      onClick={close}
      title="Click to dismiss"
      style={{
        ...textStyle("callout"),
        width: "100%",
        maxWidth: 520,
        boxSizing: "border-box",
        padding: `${spacing[3]}px ${spacing[5]}px`,
        borderRadius: radius.md,
        background,
        color: text,
        fontWeight: 600,
        boxShadow: elevation.lg.web,
        cursor: "pointer",
        pointerEvents: "auto",
        overflowWrap: "anywhere",
        opacity: shown ? 1 : 0,
        transform: shown ? "translateY(0)" : "translateY(-16px)",
        transition: `opacity ${ANIMATION_MS}ms ease, transform ${ANIMATION_MS}ms ease`,
      }}
    >
      {toast.message}
    </div>
  );
}
