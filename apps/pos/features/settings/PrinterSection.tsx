import { useTheme } from "@zenzoo/design-tokens";
import { Button, Card, textStyle, useToast } from "@zenzoo/ui-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Badge from "../../components/Badge";
import Chips from "../../components/Chips";
import Toggle from "../../components/Toggle";
import { useScreen } from "../../components/useScreen";
import {
  AREA_STEP,
  CONNECTION_LABEL,
  effectiveColumns,
  MAX_AREA,
  MIN_AREA,
  printJob,
  TEXT_SIZE_LABEL,
  type TextSize,
} from "../../services/printer";
import { updatePrinterSettings, usePrinterSettings } from "../printer/printerStore";
import { formatWhen, type ReceiptData } from "../receipt/receipt";
import { renderReceiptLines } from "../receipt/receiptText";
import { useReceiptTemplate } from "../receipt/useReceiptTemplate";
import PrinterPicker from "./PrinterPicker";

const TEXT_SIZES: TextSize[] = ["small", "normal", "large"];

type TestState = "untested" | "ok" | "failed";

const SAMPLE: ReceiptData = {
  number: "TEST",
  when: "",
  customerName: "",
  lines: [{ name: "Test print", quantity: 1, unitPrice: 0, total: 0 }],
  subtotal: 0,
  discount: 0,
  total: 0,
  payments: [],
  changeGiven: 0,
};

/**
 * This till's printer, in one form. The printer is chosen in a popup that searches by itself; the
 * paper is never asked about - people print a test receipt and widen or narrow the print area, or
 * change the text size, until it fits, and then leave it alone.
 */
export default function PrinterSection() {
  const { colors, spacing, radius } = useTheme();
  const settings = usePrinterSettings();
  const template = useReceiptTemplate();
  const toast = useToast();
  const { phone } = useScreen();
  const [picking, setPicking] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestState>("untested");

  const columns = effectiveColumns(settings.columns, settings.textSize);
  const areaShare = (settings.columns - MIN_AREA) / (MAX_AREA - MIN_AREA);

  async function testPrint() {
    setTesting(true);
    // The bars at the top and bottom reach both edges, so a clipped edge is easy to spot.
    const edge = `|${"=".repeat(Math.max(columns - 2, 0))}|`;
    const lines = [
      edge,
      ...renderReceiptLines(
        { ...SAMPLE, when: formatWhen(new Date()) },
        { ...template, footerLines: ["Printer is working."] },
        columns,
      ),
      `Characters per line: ${columns}`,
      "0123456789".repeat(Math.ceil(columns / 10)).slice(0, columns),
      edge,
    ];
    // The test also opens the cash drawer when that is switched on, to check it in one go.
    const result = await printJob(settings, { lines, openDrawer: settings.openDrawer });
    setTesting(false);
    setTest(result.ok ? "ok" : "failed");
    toast.show(result.ok ? "Test receipt sent to the printer." : result.error, {
      tone: result.ok ? "success" : "error",
    });
  }

  function changeArea(step: number) {
    const next = settings.columns + step;
    if (next < MIN_AREA || next > MAX_AREA) return;
    updatePrinterSettings({ columns: next });
    setTest("untested");
  }

  const caption = (text: string) => (
    <Text style={[textStyle("caption"), { color: colors.inkMuted, fontWeight: "700" }]}>{text}</Text>
  );
  const hint = (text: string) => (
    <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>{text}</Text>
  );
  const rule = <View style={{ height: 1, backgroundColor: colors.inkFaint, opacity: 0.4 }} />;

  const status = !settings.configured
    ? { label: "No printer yet", tone: "neutral" as const }
    : test === "ok"
      ? { label: "Ready", tone: "success" as const }
      : test === "failed"
        ? { label: "Couldn't connect", tone: "danger" as const }
        : { label: "Not tested yet", tone: "warning" as const };

  const sizeButton = (glyph: string, label: string, step: number, blocked: boolean) => (
    <Pressable
      onPress={() => changeArea(step)}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 56,
        height: 56,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceSunken,
        opacity: blocked ? 0.35 : pressed ? 0.7 : 1,
      })}
    >
      <Text style={[textStyle("title2"), { color: colors.ink }]}>{glyph}</Text>
    </Pressable>
  );

  return (
    <Card style={{ gap: spacing[6], padding: phone ? spacing[4] : spacing[6] }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing[3] }}>
        <View style={{ flex: 1, gap: spacing[1] }}>
          <Text style={[textStyle("title3"), { color: colors.ink }]}>Receipt printer</Text>
          <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
            Only for this till. Each till can have its own printer.
          </Text>
        </View>
        <Badge label={status.label} tone={status.tone} />
      </View>

      <View style={{ gap: spacing[3] }}>
        {caption("PRINTER")}
        <View
          style={{
            flexDirection: phone ? "column" : "row",
            alignItems: phone ? "stretch" : "center",
            gap: spacing[4],
            minHeight: 72,
            padding: spacing[4],
            borderRadius: radius.md,
            backgroundColor: colors.surfaceSunken,
          }}
        >
          <View style={{ flex: phone ? undefined : 1 }}>
            <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
              {settings.configured ? settings.deviceName || settings.host : "No printer chosen yet"}
            </Text>
            <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
              {settings.configured
                ? `Connected by ${CONNECTION_LABEL[settings.connection]}`
                : "Choose the printer this till prints receipts on."}
            </Text>
          </View>
          <Button
            label={settings.configured ? "Change" : "Choose printer"}
            variant={settings.configured ? "secondary" : "primary"}
            onPress={() => setPicking(true)}
          />
        </View>
      </View>

      {rule}

      <View style={{ gap: spacing[3] }}>
        {caption("PRINT AREA")}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[4] }}>
          {sizeButton("−", "Narrower print area", -AREA_STEP, settings.columns - AREA_STEP < MIN_AREA)}
          <View
            accessibilityLabel="Print area"
            style={{
              flex: 1,
              height: 14,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceSunken,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${Math.round((0.15 + 0.85 * areaShare) * 100)}%`,
                height: "100%",
                borderRadius: radius.full,
                backgroundColor: colors.accent,
              }}
            />
          </View>
          {sizeButton("+", "Wider print area", AREA_STEP, settings.columns + AREA_STEP > MAX_AREA)}
        </View>
        {hint("Words cut off at the edge? Make it narrower. Lots of empty space? Make it wider.")}
      </View>

      <View style={{ gap: spacing[3] }}>
        {caption("TEXT SIZE")}
        <Chips
          accessibilityLabel="Text size"
          options={TEXT_SIZES.map((size) => ({ value: size, label: TEXT_SIZE_LABEL[size] }))}
          value={[settings.textSize]}
          onChange={(next) => {
            updatePrinterSettings({ textSize: (next[0] as TextSize | undefined) ?? settings.textSize });
            setTest("untested");
          }}
        />
        {hint("Smaller text fits more on each line. Larger text is easier to read.")}
      </View>

      {rule}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing[4] }}>
        <View style={{ flex: 1, gap: spacing[1] }}>
          <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
            Print receipts automatically
          </Text>
          <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
            After every sale, with no button to press.
          </Text>
        </View>
        <Toggle
          value={settings.autoPrint}
          onChange={(autoPrint) => updatePrinterSettings({ autoPrint })}
          accessibilityLabel="Print receipts automatically"
        />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing[4] }}>
        <View style={{ flex: 1, gap: spacing[1] }}>
          <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
            Open the cash drawer
          </Text>
          <Text style={[textStyle("footnote"), { color: colors.inkMuted }]}>
            For a drawer plugged into the printer. Opens when a cash sale&apos;s receipt prints.
          </Text>
        </View>
        <Toggle
          value={settings.openDrawer}
          onChange={(openDrawer) => updatePrinterSettings({ openDrawer })}
          accessibilityLabel="Open the cash drawer"
        />
      </View>

      <View style={{ gap: spacing[3] }}>
        <View style={{ flexDirection: "row" }}>
          <Button
            label="Print a test receipt"
            loading={testing}
            disabled={!settings.configured}
            onPress={testPrint}
          />
        </View>
        {hint(
          test === "ok"
            ? "If it printed neatly, you're done. Leave these settings as they are."
            : "Print one after changing anything to check how it looks. The bars at the top and bottom should show fully at both edges.",
        )}
      </View>

      <PrinterPicker
        open={picking}
        onClose={() => {
          setPicking(false);
          setTest("untested");
        }}
      />
    </Card>
  );
}
