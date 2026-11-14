import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Text, View } from "react-native";

// Width of one character of the monospace font at the size used below.
const CHAR_WIDTH = 7.9;
const PAPER_PADDING = 14;

interface ReceiptPreviewProps {
  /** The receipt's lines, as produced by `renderReceiptText`. */
  lines: string[];
  /** Characters per line the lines were laid out to (after the text size is applied). */
  columns: number;
  /** The print area. The paper keeps this width while the text grows or shrinks inside it. */
  areaColumns?: number;
}

/** The receipt as it will print: white paper, fixed-width text, the printer's line width. */
export default function ReceiptPreview({ lines, columns, areaColumns }: ReceiptPreviewProps) {
  const { radius, elevation } = useTheme();
  const area = areaColumns ?? columns;
  // Bigger text means fewer characters across the same paper, so each one is drawn larger.
  const scale = area / columns;
  return (
    <View
      accessibilityLabel="Receipt preview"
      style={{
        alignSelf: "center",
        maxWidth: "100%",
        width: Math.ceil(area * CHAR_WIDTH) + PAPER_PADDING * 2 + 6,
        paddingHorizontal: PAPER_PADDING,
        paddingVertical: PAPER_PADDING + 4,
        borderRadius: radius.sm,
        // Paper stays white in dark mode too: it is what comes out of the printer.
        backgroundColor: "#ffffff",
        ...elevation.sm.native,
      }}
    >
      <Text
        style={[
          textStyle("dataSmall"),
          { color: "#111111", fontSize: 13 * scale, lineHeight: 18 * scale, letterSpacing: 0 },
        ]}
      >
        {lines.join("\n")}
      </Text>
    </View>
  );
}
