import { useEffect, useRef } from "react";
import { Platform, TextInput } from "react-native";

interface ScanCatcherProps {
  /** Off while a popup (payment) is open, so its boxes keep their typing. */
  active: boolean;
  onScan: (code: string) => void;
}

/** How often to take focus back when nothing else is being typed in. */
const REFOCUS_MS = 700;

/**
 * Catches a USB or Bluetooth barcode scanner. Scanners type the code like a keyboard and press
 * Enter; this hidden box holds focus whenever no other box is being typed in, so a scan lands here
 * and the on-screen keyboard never opens. A scan made while the search box is focused is handled
 * by the search box (MenuPanel).
 */
export default function ScanCatcher({ active, onScan }: ScanCatcherProps) {
  const input = useRef<TextInput>(null);
  const text = useRef("");

  useEffect(() => {
    if (!active || Platform.OS === "web") return;
    const take = () => {
      const focused = TextInput.State.currentlyFocusedInput();
      if (!focused) input.current?.focus();
    };
    take();
    const timer = setInterval(take, REFOCUS_MS);
    return () => {
      clearInterval(timer);
      input.current?.blur();
    };
  }, [active]);

  if (Platform.OS === "web") return null;

  return (
    <TextInput
      ref={input}
      showSoftInputOnFocus={false}
      caretHidden
      autoCorrect={false}
      autoCapitalize="none"
      blurOnSubmit={false}
      importantForAutofill="no"
      accessible={false}
      onChangeText={(value) => {
        text.current = value;
      }}
      onSubmitEditing={() => {
        const code = text.current;
        text.current = "";
        input.current?.clear();
        if (active && code.trim() !== "") onScan(code);
      }}
      style={{ position: "absolute", width: 1, height: 1, opacity: 0, left: -10, top: -10 }}
    />
  );
}
