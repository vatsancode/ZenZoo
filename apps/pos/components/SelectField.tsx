import { useTheme } from "@zenzoo/design-tokens";
import { Input, textStyle } from "@zenzoo/ui-native";
import { useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  disabled?: boolean;
  invalid?: boolean;
  height?: number;
  /** A search box at the top of the list that filters the options. On by default, like the admin's Select. */
  searchable?: boolean;
  searchPlaceholder?: string;
}

/** Where the field sits on screen, so the list can open exactly under it. */
interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LIST_GAP = 4;
const EDGE = 12;
const MAX_LIST_HEIGHT = 320;
/** Same size as the POS text boxes (they set 18), so a field and a dropdown line up. */
const FIELD_FONT_SIZE = 18;

/**
 * A dropdown: shows the chosen option and opens a list right under it (above it when there is no
 * room below), the same width as the field. No animation: it appears and disappears at once.
 */
export default function SelectField({
  options,
  value,
  onChange,
  placeholder = "Select",
  accessibilityLabel,
  disabled,
  invalid,
  height = 56,
  searchable = true,
  searchPlaceholder = "Search",
}: SelectFieldProps) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [query, setQuery] = useState("");
  const chosen = options.find((option) => option.value === value);

  const needle = query.trim().toLowerCase();
  const shown = needle ? options.filter((option) => option.label.toLowerCase().includes(needle)) : options;

  function close() {
    setAnchor(null);
  }

  function pick(next: string) {
    onChange(next);
    close();
  }

  function open() {
    setQuery("");
    triggerRef.current?.measureInWindow((x, y, width, fieldHeight) => {
      setAnchor({ x, y, width, height: fieldHeight });
    });
  }

  // Under the field if it fits, otherwise above it.
  const below = anchor ? windowHeight - (anchor.y + anchor.height) - LIST_GAP - EDGE : 0;
  const above = anchor ? anchor.y - LIST_GAP - EDGE : 0;
  const openUp = anchor !== null && below < 200 && above > below;
  const listMax = Math.min(MAX_LIST_HEIGHT, openUp ? above : below);
  const left = anchor ? Math.max(EDGE, Math.min(anchor.x, windowWidth - anchor.width - EDGE)) : 0;

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={open}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: anchor !== null }}
        style={({ pressed }) => ({
          height,
          paddingHorizontal: spacing[4],
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: invalid ? colors.danger : "transparent",
          backgroundColor: colors.surfaceSunken,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[2],
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        })}
      >
        <Text
          numberOfLines={1}
          style={[
            textStyle("body"),
            { fontSize: FIELD_FONT_SIZE, color: chosen ? colors.ink : colors.inkFaint, flex: 1 },
          ]}
        >
          {chosen?.label ?? placeholder}
        </Text>
        <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>{"▾"}</Text>
      </Pressable>

      <Modal
        visible={anchor !== null}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={close}
      >
        {/* Tapping anywhere outside the list closes it. */}
        <Pressable style={{ flex: 1 }} onPress={close}>
          {anchor ? (
            <Pressable
              style={{
                position: "absolute",
                left,
                width: anchor.width,
                maxHeight: listMax,
                ...(openUp
                  ? { bottom: windowHeight - anchor.y + LIST_GAP }
                  : { top: anchor.y + anchor.height + LIST_GAP }),
                borderRadius: radius.md,
                overflow: "hidden",
                backgroundColor: colors.surfaceRaised,
                ...elevation.lg.native,
              }}
            >
              {searchable ? (
                <View style={{ padding: spacing[2], paddingBottom: spacing[1] }}>
                  <Input
                    autoFocus
                    autoCorrect={false}
                    placeholder={searchPlaceholder}
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={() => {
                      const first = shown[0];
                      if (first) pick(first.value);
                    }}
                    returnKeyType="done"
                    style={{ height: 48, fontSize: FIELD_FONT_SIZE, borderRadius: radius.md }}
                  />
                </View>
              ) : null}
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <View style={{ padding: spacing[1] }}>
                  {shown.length === 0 ? (
                    <Text
                      style={[
                        textStyle("body"),
                        { color: colors.inkMuted, padding: spacing[3], fontSize: FIELD_FONT_SIZE },
                      ]}
                    >
                      No matches.
                    </Text>
                  ) : null}
                  {shown.map((option) => {
                    const active = option.value === value;
                    return (
                      <Pressable
                        key={option.value}
                        onPress={() => pick(option.value)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => ({
                          minHeight: 52,
                          paddingHorizontal: spacing[3],
                          borderRadius: radius.md,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: spacing[2],
                          backgroundColor: active || pressed ? colors.surfaceSunken : "transparent",
                        })}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            textStyle("body"),
                            {
                              fontSize: FIELD_FONT_SIZE,
                              color: colors.ink,
                              fontWeight: active ? "700" : "400",
                              flex: 1,
                            },
                          ]}
                        >
                          {option.label}
                        </Text>
                        {active ? (
                          <Text style={[textStyle("body"), { color: colors.accent, fontWeight: "700" }]}>
                            {"✓"}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}
