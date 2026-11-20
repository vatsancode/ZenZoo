"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Card,
  Icon,
  IconButton,
  Input,
  Modal,
  Notice,
  Select,
  Switch,
  textStyle,
} from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { useAccess } from "../../lib/access";
import { NAME_MAX, cleanName } from "../../lib/text";
import { useListOrder } from "../../lib/useListOrder";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { listAccounts, type Account } from "./accounts";
import {
  addPaymentMethod,
  listPaymentMethods,
  renamePaymentMethod,
  reorderPaymentMethods,
  resetPaymentMethodOrder,
  setPaymentMethodAccount,
  setPaymentMethodEnabled,
  type PaymentMethod,
} from "./paymentMethods";
import MoveButtons from "../../components/MoveButtons";
import PageHeader from "../../components/PageHeader";

const NOTES: Record<string, string> = {
  CASH: "Money handed over at the till.",
  UPI: "Payments from any UPI app.",
  CARD: "Debit and credit cards.",
  BANK_TRANSFER: "Direct transfers to your bank account.",
  STORE_CREDIT: "Paid from credit the customer holds with you.",
  ON_ACCOUNT: "Left owing, to be paid later.",
};

/**
 * Which ways of paying are offered at the till and in forms. Switching one off keeps its past
 * sales. The shop's own methods can be renamed; the built-in ones can't, since the till acts on them.
 */
export default function PaymentMethodsSettings() {
  const { colors, spacing } = useTheme();
  const canEdit = useAccess().can("settings", "edit");
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  // The Add / Rename / Change-account box: null while closed. `method` is null when adding.
  const [dialog, setDialog] = useState<{
    mode: "add" | "rename" | "account";
    method: PaymentMethod | null;
  } | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftAccountId, setDraftAccountId] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const { busy: saving, run } = useSingleFlight();

  async function reload() {
    setMethods(await listPaymentMethods());
  }

  useEffect(() => {
    void reload();
    // The accounts a method can point at: this store's own and the business-wide ones.
    void listAccounts()
      .then(setAccounts)
      .catch(() => setAccounts([]));
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  async function toggle(method: PaymentMethod, enabled: boolean) {
    const error = await setPaymentMethodEnabled(method.id, enabled);
    if (error) {
      setMessage(error);
      return;
    }
    setMessage(
      enabled
        ? `${method.name} is on again.`
        : `${method.name} is off. It no longer shows at the till; past sales keep it.`,
    );
    void reload();
  }

  function openDialog(mode: "add" | "rename" | "account", method: PaymentMethod | null) {
    setDraftName(method?.name ?? "");
    setDraftAccountId(method?.accountId ?? "");
    setDialogError(null);
    setDialog({ mode, method });
  }

  function submitDialog() {
    return run(async () => {
      if (!dialog) return;
      const { mode, method } = dialog;
      if (mode === "rename" && method) {
        const problem = await renamePaymentMethod(method, draftName);
        if (problem) {
          setDialogError(problem);
          return;
        }
        const renamed = cleanName(draftName);
        if (renamed !== method.name) {
          setMessage(`Renamed ${method.name} to ${renamed}. Past sales show the new name.`);
        }
      } else if (mode === "account" && method) {
        const problem = await setPaymentMethodAccount(method, draftAccountId);
        if (problem) {
          setDialogError(problem);
          return;
        }
        setMessage(`${method.name} now goes into the new account. Past sales keep theirs.`);
      } else {
        const result = await addPaymentMethod(draftName, draftAccountId);
        if (typeof result === "string") {
          setDialogError(result);
          return;
        }
        setMessage(`${result.name} added for this store and switched on.`);
      }
      setDialog(null);
      void reload();
    });
  }

  // Business-wide methods need a business-wide account; this store's methods can use either.
  const accountChoices = accounts
    .filter(
      (account) =>
        account.status === "active" &&
        (dialog?.method?.scope !== "global" || account.scope === "global"),
    )
    .map((account) => ({
      value: account.id,
      label: account.scope === "global" ? `${account.name} (business-wide)` : account.name,
    }));

  const order = useListOrder({
    enabled: canEdit,
    items: methods,
    setItems: setMethods,
    reload,
    save: reorderPaymentMethods,
    reset: resetPaymentMethodOrder,
    notify: setMessage,
  });

  const hasOwnOrder = methods.some((method) => method.sortOrder !== null);
  const onCount = methods.filter((method) => method.status === "active").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="Payment methods"
        subtitle="Choose the ways customers can pay, and the order they are shown in."
        backHref="/settings"
        backLabel="Back to settings"
        action={
          canEdit ? (
            <Button type="button" variant="primary" onClick={() => openDialog("add", null)}>
              Add payment method
            </Button>
          ) : undefined
        }
      />

      {message ? <Notice>{message}</Notice> : null}

      <Card style={{ padding: `${spacing[2]}px ${spacing[6]}px` }}>
        {methods.map((method, index) => (
          <div
            key={method.id}
            {...order.rowProps(method.id, index)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: spacing[4],
              minHeight: 76,
              borderTop: index === 0 ? "none" : `1px solid ${colors.border}`,
              opacity: order.dragId === method.id ? 0.5 : 1,
              backgroundColor:
                order.overId === method.id && order.dragId !== method.id
                  ? colors.surfaceSunken
                  : "transparent",
            }}
          >
            {canEdit ? (
              <span
                aria-hidden="true"
                style={{
                  display: "inline-flex",
                  color: colors.inkMuted,
                  cursor: order.ordering ? "not-allowed" : "grab",
                }}
              >
                <Icon name="grip" />
              </span>
            ) : null}
            <label htmlFor={`method-${method.id}`} style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  ...textStyle("bodyMedium"),
                  color: method.status === "active" ? colors.ink : colors.inkMuted,
                  overflowWrap: "anywhere",
                }}
              >
                {method.name}
                {!method.accountId ? null : (
                  <span style={{ marginLeft: spacing[2] }}>
                    <Badge tone="neutral">
                      {method.scope === "global" ? "Business-wide" : "This store"}
                    </Badge>
                  </span>
                )}
              </div>
              <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                {NOTES[method.code] ?? "Added by you."}
                {method.builtIn && canEdit ? " Built-in, can't be renamed." : ""}
                {method.accountName ? ` Money goes into ${method.accountName}.` : ""}
                {method.scope === "global" && method.accountId
                  ? " Turning it off turns it off in every store."
                  : ""}
              </div>
            </label>
            {canEdit && method.accountId ? (
              <IconButton
                icon="plug"
                label={`Change the account for ${method.name}`}
                disabled={saving}
                onClick={() => openDialog("account", method)}
              />
            ) : null}
            {canEdit && !method.builtIn ? (
              <IconButton
                icon="edit"
                label={`Rename ${method.name}`}
                disabled={saving}
                onClick={() => openDialog("rename", method)}
              />
            ) : null}
            {canEdit ? (
              <MoveButtons
                name={method.name}
                index={index}
                count={methods.length}
                disabled={order.ordering}
                onMove={(toIndex) => void order.move(method.id, toIndex)}
              />
            ) : null}
            <Switch
              id={`method-${method.id}`}
              disabled={!canEdit}
              checked={method.status === "active"}
              onChange={(next) => void toggle(method, next)}
            />
          </div>
        ))}
      </Card>

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: spacing[4],
        }}
      >
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          {onCount} of {methods.length} on. At least one stays on. Store credit and paying later (on
          account) are separate from these and are always available when they apply.
          {canEdit
            ? " Drag a row, or use the arrows, to change the order. It applies at the till and in forms."
            : ""}
        </div>
        {canEdit && hasOwnOrder ? (
          <Button
            type="button"
            variant="secondary"
            disabled={order.ordering}
            onClick={() => void order.resetOrder()}
          >
            Reset to A to Z
          </Button>
        ) : null}
      </div>

      <Modal open={dialog !== null} onClose={() => setDialog(null)}>
        <form
          style={{ width: 420, maxWidth: "100%" }}
          onSubmit={(event) => {
            event.preventDefault();
            void submitDialog();
          }}
        >
          <div style={{ ...textStyle("title3"), color: colors.ink }}>
            {dialog?.mode === "rename" && dialog.method
              ? `Rename ${dialog.method.name}`
              : dialog?.mode === "account" && dialog.method
                ? `Account for ${dialog.method.name}`
                : "Add payment method"}
          </div>
          {dialog?.mode === "rename" ? (
            <div
              style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[2] }}
            >
              Past sales and statements will show the new name too.
            </div>
          ) : dialog?.mode === "account" ? (
            <div
              style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[2] }}
            >
              New payments go into this account. Past sales keep the account they were saved with.
            </div>
          ) : (
            <div
              style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[2] }}
            >
              This method is for this store only. Choose the account its money goes into, so the
              till never has to ask.
            </div>
          )}
          <div style={{ marginTop: spacing[5], display: "flex", flexDirection: "column", gap: spacing[4] }}>
            {dialog?.mode !== "account" ? (
              <Input
                autoFocus
                autoComplete="off"
                aria-label="Payment method name"
                placeholder="e.g. Cheque, Paytm wallet, Gift voucher"
                maxLength={NAME_MAX}
                value={draftName}
                disabled={saving}
                aria-invalid={dialogError ? true : undefined}
                onChange={(event) => {
                  setDraftName(event.target.value);
                  setDialogError(null);
                }}
              />
            ) : null}
            {dialog?.mode !== "rename" ? (
              <Select
                options={accountChoices}
                value={draftAccountId}
                placeholder="Money goes into"
                searchable={false}
                aria-label="Account the money goes into"
                onChange={(value) => {
                  setDraftAccountId(value);
                  setDialogError(null);
                }}
              />
            ) : null}
            {dialogError ? (
              <div
                role="alert"
                style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[2] }}
              >
                {dialogError}
              </div>
            ) : null}
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: spacing[3],
              marginTop: spacing[6],
            }}
          >
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDialog(null)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {dialog?.mode === "add" ? "Add" : "Save"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
