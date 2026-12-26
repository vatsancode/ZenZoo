"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Chips, Icon, Input, Notice, Sheet, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type FormEvent } from "react";
import FormField from "../../components/FormField";
import { NAME_MAX } from "../../lib/text";
import { useSingleFlight } from "../../lib/useSingleFlight";
import {
  POS_DEVICE_TYPES,
  PosDeviceInputError,
  createPosDevice,
  type PairingCode,
  type PosDevice,
  type PosDeviceType,
} from "./posDevices";
import { ensureStoreId, listMyStores } from "../../lib/storeContext";

interface AddPosDeviceSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called once the device exists, so the list can refresh. */
  onCreated: (device: PosDevice) => void;
  /** A code made elsewhere (the list's "New code"): the sheet opens straight on it. */
  issuedCode?: PairingCode | null;
  /** "Pair again" on a revoked device: starts the form with its name and store. */
  prefill?: { name: string; storeId: string; storeName: string } | null;
}

/** What each kind of tablet does, and an example of its name. */
const ABOUT: Record<PosDeviceType, { text: string; example: string; enterOn: string }> = {
  till: { text: "Sells and takes payments.", example: "e.g. Counter 1", enterOn: "till" },
  table: {
    text: "Takes orders at the tables and sends the bills to your till. No payments and no sales. The till and this tablet both need the latest app.",
    example: "e.g. Tables 1",
    enterOn: "table orders tablet",
  },
  kitchen: {
    text: "Shows kitchen orders only. No PIN, no prices and no sales.",
    example: "e.g. Main kitchen",
    enterOn: "kitchen tablet",
  },
};

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

/** The code, once. Counts down to when it stops working and can be copied. */
function CodeReveal({ issued }: { issued: PairingCode }) {
  const { colors, spacing, radius } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = new Date(issued.expiresAt).getTime() - now;
  const expired = remaining <= 0;
  // Split in two so it is easier to read out loud and type: ABCD 2345.
  const spaced = `${issued.code.slice(0, 4)} ${issued.code.slice(4)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(issued.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the code is on screen to read instead.
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}>
      <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
        Enter this code on the {ABOUT[issued.device.type].enterOn} to pair it.
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: `${spacing[8]}px ${spacing[5]}px`,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.lg,
          background: colors.surfaceSunken,
        }}
      >
        <span
          aria-label={`Pairing code ${issued.code.split("").join(" ")}`}
          style={{
            ...textStyle("title1"),
            color: expired ? colors.inkMuted : colors.ink,
            fontVariantNumeric: "tabular-nums",
            letterSpacing: "0.12em",
            textDecoration: expired ? "line-through" : "none",
          }}
        >
          {spaced}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span
          role="timer"
          style={{ ...textStyle("callout"), color: expired ? colors.danger : colors.inkMuted }}
        >
          {expired ? "This code has expired." : `Expires in ${formatRemaining(remaining)}`}
        </span>
        <Button type="button" variant="secondary" onClick={() => void copy()} disabled={expired}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: spacing[2] }}>
            <Icon name={copied ? "check" : "copy"} size={16} />
            {copied ? "Copied" : "Copy code"}
          </span>
        </Button>
      </div>

      <Notice>This code works once and won&apos;t be shown again.</Notice>
    </div>
  );
}

/** Add a device to a store, then show its one-time pairing code. */
export default function AddPosDeviceSheet({
  open,
  onClose,
  onCreated,
  issuedCode = null,
  prefill = null,
}: AddPosDeviceSheetProps) {
  const { colors, spacing } = useTheme();
  const { busy, run } = useSingleFlight();
  const [name, setName] = useState(prefill?.name ?? "");
  const [type, setType] = useState<PosDeviceType>("till");
  // Whether the store you are working in sends orders to a kitchen; true until known.
  const [kitchenOn, setKitchenOn] = useState(true);
  const [created, setCreated] = useState<PairingCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const issued = created ?? issuedCode;

  // Each "Pair again" starts the form from that device's name.
  useEffect(() => {
    if (open) setName(prefill?.name ?? "");
  }, [open, prefill]);

  useEffect(() => {
    if (!open || type !== "kitchen") return;
    void (async () => {
      const storeId = await ensureStoreId();
      const store = (await listMyStores()).find((candidate) => candidate.id === storeId);
      setKitchenOn(store?.kitchenEnabled ?? true);
    })().catch(() => setKitchenOn(true));
  }, [open, type]);

  function close() {
    setName("");
    setType("till");
    setCreated(null);
    setError(null);
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    return run(async () => {
      try {
        // The device goes to the store you are working in.
        const storeId = prefill?.storeId ?? (await ensureStoreId());
        const storeName =
          prefill?.storeName ??
          (await listMyStores()).find((candidate) => candidate.id === storeId)?.name ??
          "";
        const result = await createPosDevice({ storeId, storeName, name, type });
        setCreated(result);
        onCreated(result.device);
      } catch (caught) {
        if (caught instanceof PosDeviceInputError) {
          setError(caught.message);
          return;
        }
        throw caught;
      }
    });
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title={issued ? "Pairing code" : "Add a POS device"}
      width={480}
    >
      {issued ? (
        <CodeReveal issued={issued} />
      ) : (
        <form
          onSubmit={submit}
          style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: spacing[2] }}>
            <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>
              WHAT IS THIS TABLET FOR?
            </div>
            <Chips
              aria-label="What is this tablet for?"
              options={POS_DEVICE_TYPES}
              value={type}
              onChange={(value) => setType(value as PosDeviceType)}
            />
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              {ABOUT[type].text}
            </div>
          </div>

          {type === "kitchen" && !kitchenOn ? (
            <Notice>
              Kitchen orders are off for this store. Turn them on under Stores to use this tablet.
            </Notice>
          ) : null}

          <FormField id="add-pos-device-name" label="DEVICE NAME" span={12}>
            <Input
              id="add-pos-device-name"
              autoFocus
              autoComplete="off"
              maxLength={NAME_MAX}
              placeholder={ABOUT[type].example}
              value={name}
              disabled={busy}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
          </FormField>

          {error ? (
            <div style={{ ...textStyle("callout"), color: colors.danger }} role="alert">
              {error}
            </div>
          ) : null}

          <div style={{ display: "flex", justifyContent: "flex-start" }}>
            <Button type="submit" variant="primary" loading={busy} disabled={!name.trim()}>
              Create pairing code
            </Button>
          </div>
        </form>
      )}
    </Sheet>
  );
}
