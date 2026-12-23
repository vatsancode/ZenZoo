import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Tables and full-size two-column layouts need at least this much width. */
const WIDE = 900;
/** Two columns still fit on a phone held sideways, where height is what runs out. */
const SIDE_BY_SIDE_WHEN_SHORT = 640;
/** Narrower than this is a phone held upright. */
const PHONE = 600;
/** Shorter than this is a phone held sideways, or a small tablet. */
const SHORT = 600;

/** The space a screen really has (status bar and notch taken off) and the layout that suits it. */
export function useScreen() {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = window.width - insets.left - insets.right;
  const height = window.height - insets.top - insets.bottom;
  const short = height < SHORT;
  const wide = width >= WIDE;
  return {
    width,
    height,
    insets,
    wide,
    short,
    phone: width < PHONE,
    sideBySide: wide || (short && width >= SIDE_BY_SIDE_WHEN_SHORT),
  };
}
