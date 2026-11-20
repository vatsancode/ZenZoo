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
import { Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import { textStyle } from "../internal/textStyle";

/**
 * One toast for a whole native app. Wrap the app in <ToastProvider> once (apps/pos/app/_layout.tsx),
 * then call `useToast().show("Saved")` from any screen. Do not draw a notification inside a screen.
 * The web twin in @zenzoo/ui-web has the same useToast().show(message, { tone }) API.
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

export interface ToastProviderProps {
  children: ReactNode;
  /** Space to keep clear at the top, such as the status bar or notch. The app passes it in. */
  topInset?: number;
}

export function ToastProvider({ children, topInset = 0 }: ToastProviderProps) {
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
      {/* box-none: the empty area around a toast never blocks taps on the screen below. */}
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          top: topInset + spacing[4],
          left: spacing[4],
          right: spacing[4],
          alignItems: "center",
          gap: spacing[2],
          zIndex: 1000,
        }}
      >
        {toasts.map((toast) => (
          <ToastView key={toast.id} toast={toast} onDone={dismiss} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ToastItem; onDone: (id: number) => void }) {
  const { colors, spacing, radius, elevation } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);

  const animate = useCallback(
    (to: 0 | 1, onFinished?: () => void) => {
      Animated.timing(progress, {
        toValue: to,
        duration: ANIMATION_MS,
        easing: to === 1 ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      }).start(({ finished }) => {
        if (finished) onFinished?.();
      });
    },
    [progress],
  );

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    animate(0, () => onDone(toast.id));
  }, [animate, onDone, toast.id]);

  useEffect(() => {
    animate(1);
    const timer = setTimeout(close, toast.durationMs);
    return () => clearTimeout(timer);
  }, [animate, close, toast.durationMs]);

  const background =
    toast.tone === "success" ? colors.success : toast.tone === "error" ? colors.danger : colors.ink;
  const text = toast.tone === "default" ? colors.surfaceCanvas : colors.onAccent;

  return (
    <Animated.View
      style={{
        width: "100%",
        maxWidth: 520,
        opacity: progress,
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) },
        ],
      }}
    >
      <Pressable
        onPress={close}
        accessibilityRole="alert"
        accessibilityLabel={toast.message}
        accessibilityHint="Tap to dismiss"
        style={{
          minHeight: 56,
          paddingHorizontal: spacing[5],
          paddingVertical: spacing[3],
          borderRadius: radius.md,
          justifyContent: "center",
          backgroundColor: background,
          ...elevation.lg.native,
        }}
      >
        <Text style={[textStyle("body"), { color: text, fontWeight: "600" }]}>{toast.message}</Text>
      </Pressable>
    </Animated.View>
  );
}
