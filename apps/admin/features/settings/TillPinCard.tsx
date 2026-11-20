"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Badge, Button, Card, Icon, Input, Modal, textStyle, useToast } from "@zenzoo/ui-web";
import { useState } from "react";
import { useSingleFlight } from "../../lib/useSingleFlight";
import {
  TILL_PIN_LENGTH,
  TillPinInputError,
  changedAgo,
  setTillPin,
  type TillPinStatus,
} from "./tillPin";

interface TillPinCardProps {
  status: TillPinStatus | null;
  canEdit: boolean;
  /** Controlled from the page so "Add device" can open it first when no PIN is set yet. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a save, so the page can carry on (e.g. open "Add device"). */
  onSaved: (status: TillPinStatus) => void;
}

const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, TILL_PIN_LENGTH);

/** The till PIN at the top of the POS devices page: set it, or change it. Never shows the PIN. */
export default function TillPinCard({
  status,
  canEdit,
  open,
  onOpenChange,
  onSaved,
}: TillPinCardProps) {
  const { colors, spacing, radius } = useTheme();
  const toast = useToast();
  const { busy, run } = useSingleFlight();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isSet = status?.isSet ?? false;

  function close() {
    onOpenChange(false);
    setPin("");
    setConfirmPin("");
    setPassword("");
    setError(null);
  }

  function save() {
    return run(async () => {
      try {
        const saved = await setTillPin({
          pin,
          confirmPin,
          password: isSet ? password : undefined,
        });
        toast.show("Till PIN saved.", { tone: "success" });
        close();
        onSaved(saved);
      } catch (caught) {
        if (caught instanceof TillPinInputError) {
          setError(caught.message);
          return;
        }
        throw caught;
      }
    });
  }

  if (status === null) return null;

  return (
    <>
      <Card
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[5],
          border: isSet ? undefined : `1px solid ${colors.warning}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: spacing[4] }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 44,
              height: 44,
              borderRadius: radius.md,
              background: colors.surfaceSunken,
              color: colors.ink,
            }}
          >
            <Icon name="lock" size={20} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: spacing[1] }}>
            <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
              <span style={{ ...textStyle("title3"), color: colors.ink }}>Till PIN</span>
              <Badge tone={isSet ? "success" : "warning"}>{isSet ? "Set" : "Not set"}</Badge>
            </div>
            <span style={{ ...textStyle("callout"), color: colors.inkMuted }}>
              {isSet
                ? `•••• · changed ${changedAgo(status.changedAt)}. Staff use it to sign in on any paired till.`
                : "Set a PIN so staff can sign in on a paired till. Without it, no one can sell."}
            </span>
          </div>
        </div>
        {canEdit ? (
          <Button
            type="button"
            variant={isSet ? "secondary" : "primary"}
            onClick={() => onOpenChange(true)}
          >
            {isSet ? "Change PIN" : "Set PIN"}
          </Button>
        ) : null}
      </Card>

      <Modal open={open} onClose={close}>
        <form
          style={{ width: 420, maxWidth: "100%" }}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div style={{ ...textStyle("title3"), color: colors.ink }}>
            {isSet ? "Change till PIN" : "Set till PIN"}
          </div>
          <div style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[2] }}>
            {isSet
              ? "Enter your account password, then the new PIN. The old PIN stops working at once."
              : `Choose a ${TILL_PIN_LENGTH}-digit PIN. You won't be able to see it again, only change it.`}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: spacing[4],
              marginTop: spacing[5],
            }}
          >
            {isSet ? (
              <Input
                type="password"
                autoFocus
                autoComplete="current-password"
                aria-label="Account password"
                placeholder="Account password"
                value={password}
                disabled={busy}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
              />
            ) : null}
            <Input
              type="password"
              inputMode="numeric"
              autoFocus={!isSet}
              autoComplete="off"
              aria-label="New PIN"
              placeholder={`New ${TILL_PIN_LENGTH}-digit PIN`}
              value={pin}
              disabled={busy}
              onChange={(event) => {
                setPin(digitsOnly(event.target.value));
                setError(null);
              }}
            />
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              aria-label="Confirm PIN"
              placeholder="Confirm PIN"
              value={confirmPin}
              disabled={busy}
              onChange={(event) => {
                setConfirmPin(digitsOnly(event.target.value));
                setError(null);
              }}
            />
          </div>

          {error ? (
            <div
              role="alert"
              style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[3] }}
            >
              {error}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: spacing[3],
              marginTop: spacing[6],
            }}
          >
            <Button type="button" variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              disabled={pin.length < TILL_PIN_LENGTH || confirmPin.length < TILL_PIN_LENGTH}
            >
              Save PIN
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
