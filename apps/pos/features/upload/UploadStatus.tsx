import { useTheme } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import BigButton from "../../components/BigButton";
import { useScreen } from "../../components/useScreen";
import type { UnsentSale } from "../../services/local-db/outbox";
import { formatRupees } from "../billing/money";
import { formatWhen } from "../receipt/receipt";
import { useUnsentSales, useUploadActions, useUploadStatus } from "./useUploadStatus";

/**
 * The button beside the menu that says how many sales are still on their way to the server, and
 * the list behind it. Hidden when everything is uploaded.
 */
export default function UploadStatus() {
  const { colors, spacing, radius } = useTheme();
  const { phone, short } = useScreen();
  const status = useUploadStatus();
  const [open, setOpen] = useState(false);

  const attention = status.needsAttention;
  const hidden = attention === 0 && status.waiting === 0 && !status.sending;

  const label =
    attention > 0
      ? `${attention} ${attention === 1 ? "needs" : "need"} attention`
      : status.sending
        ? "Sending..."
        : `${status.waiting} waiting`;

  return (
    <>
      {hidden ? null : (
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Sales not yet uploaded: ${label}`}
          style={({ pressed }) => ({
            height: short ? 48 : phone ? 56 : 64,
            // On the narrowest phones the words fold, so "+ New bill" beside it stays whole.
            flexShrink: phone ? 1 : 0,
            paddingHorizontal: phone || short ? spacing[3] : spacing[4],
            borderRadius: radius.md,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.surfaceSunken,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text
            style={[
              textStyle("callout"),
              {
                color: attention > 0 ? colors.warning : colors.ink,
                fontWeight: "700",
                textAlign: "center",
              },
            ]}
          >
            {label}
          </Text>
        </Pressable>
      )}
      {open ? <UploadList onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function stateOf(sale: UnsentSale, retryAt: number | null): string {
  if (sale.status === "needs_review") return sale.problem ?? "Needs attention.";
  if (sale.otherStore) return "Made for another store. It will send if this till returns there.";
  const at = sale.nextAttemptAt ? Date.parse(sale.nextAttemptAt) : (retryAt ?? 0);
  return at > Date.now()
    ? `Waiting. Will try again at ${new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`
    : "Waiting to be sent.";
}

function UploadList({ onClose }: { onClose: () => void }) {
  const { colors, spacing, radius, elevation } = useTheme();
  const { height, short, insets } = useScreen();
  const { sales, retryAt } = useUnsentSales(true);
  const actions = useUploadActions();
  const [sending, setSending] = useState(false);
  const anyWaiting = sales.some((sale) => sale.status === "waiting" && !sale.otherStore);

  async function sendNow() {
    if (sending) return;
    setSending(true);
    try {
      await actions.sendNow();
    } finally {
      setSending(false);
    }
  }

  const again = (id: string) => actions.sendAgain(id);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingTop: spacing[4] + insets.top,
          paddingBottom: spacing[4] + insets.bottom,
          paddingLeft: spacing[4] + insets.left,
          paddingRight: spacing[4] + insets.right,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 640,
            maxHeight: Math.min(height - spacing[8], 720),
            borderRadius: radius.md,
            overflow: "hidden",
            backgroundColor: colors.surfaceRaised,
            ...elevation.lg.native,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: spacing[5],
              paddingVertical: short ? spacing[2] : spacing[4],
              borderBottomWidth: 1,
              borderBottomColor: colors.inkFaint,
            }}
          >
            <Text style={[textStyle(short ? "title3" : "title2"), { color: colors.ink, flex: 1 }]}>
              Sales not yet uploaded
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={({ pressed }) => ({
                minHeight: 48,
                paddingHorizontal: spacing[5],
                borderRadius: radius.md,
                justifyContent: "center",
                backgroundColor: colors.surfaceSunken,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>
                Close
              </Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ padding: spacing[4], gap: spacing[3] }}
          >
            {sales.length === 0 ? (
              <Text style={[textStyle("body"), { color: colors.inkMuted }]}>
                Every sale has reached the server.
              </Text>
            ) : null}
            {sales.map((sale) => (
              <View
                key={sale.id}
                style={{
                  gap: spacing[2],
                  padding: spacing[4],
                  borderRadius: radius.md,
                  backgroundColor: colors.surfaceSunken,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
                    {sale.receiptNumber}
                  </Text>
                  <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "700" }]}>
                    {formatRupees(sale.total)}
                  </Text>
                </View>
                <Text style={[textStyle("callout"), { color: colors.inkMuted }]}>
                  {formatWhen(new Date(sale.soldAt))}
                </Text>
                <Text
                  style={[
                    textStyle("callout"),
                    { color: sale.status === "needs_review" ? colors.warning : colors.inkMuted },
                  ]}
                >
                  {stateOf(sale, retryAt)}
                </Text>
                {sale.problemKind === "rejected" ? (
                  <Pressable
                    onPress={() => void again(sale.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Send ${sale.receiptNumber} again`}
                    style={({ pressed }) => ({
                      alignSelf: "flex-start",
                      minHeight: 44,
                      paddingHorizontal: spacing[4],
                      borderRadius: radius.md,
                      justifyContent: "center",
                      backgroundColor: colors.surfaceCanvas,
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <Text
                      style={[textStyle("callout"), { color: colors.accent, fontWeight: "700" }]}
                    >
                      Send again
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </ScrollView>

          {anyWaiting ? (
            <View
              style={{ padding: short ? spacing[2] : spacing[4], borderTopWidth: 1, borderTopColor: colors.inkFaint }}
            >
              <BigButton label="Send now" onPress={() => void sendNow()} loading={sending} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
