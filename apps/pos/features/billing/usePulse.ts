import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Platform } from "react-native";

/** The whole pulse: out and back. */
export const PULSE_MS = 400;
const GROWN = 1.06;

/**
 * A scale that grows and settles once each time `count` goes up. Still when motion is reduced, and
 * when the tab only comes back on screen, as after closing the cart on a phone.
 */
export function usePulse(count: number): Animated.Value {
  const scale = useRef(new Animated.Value(1)).current;
  const seen = useRef(count);
  useEffect(() => {
    const pulsed = seen.current;
    seen.current = count;
    if (count === 0 || count === pulsed) return;
    let over = false;
    const step = (toValue: number) =>
      Animated.timing(scale, {
        toValue,
        duration: PULSE_MS / 2,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: Platform.OS !== "web",
      });
    const animation = Animated.sequence([step(GROWN), step(1)]);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (!over && !reduced) animation.start();
      });
    return () => {
      over = true;
      animation.stop();
      scale.setValue(1);
    };
  }, [count, scale]);
  return scale;
}
