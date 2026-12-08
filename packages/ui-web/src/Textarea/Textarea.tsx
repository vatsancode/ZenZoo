import { useTheme } from "@zenzoo/design-tokens";
import type { TextareaHTMLAttributes } from "react";
import { textStyle } from "../internal/textStyle";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Input's multi-line twin, for text such as an address. */
export function Textarea({ style, disabled, rows = 3, ...props }: TextareaProps) {
  const { colors, radius, spacing } = useTheme();
  const invalid = props["aria-invalid"] === true || props["aria-invalid"] === "true";

  return (
    <textarea
      {...props}
      rows={rows}
      disabled={disabled}
      style={{
        ...textStyle("body"),
        paddingInline: spacing[4],
        paddingBlock: spacing[3],
        borderRadius: radius.md,
        border: `1px solid ${invalid ? colors.danger : "transparent"}`,
        color: disabled ? colors.inkFaint : colors.ink,
        backgroundColor: colors.surfaceSunken,
        boxSizing: "border-box",
        width: "100%",
        resize: "vertical",
        cursor: disabled ? "not-allowed" : "text",
        ...style,
      }}
    />
  );
}
