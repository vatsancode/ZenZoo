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
  NumberInput,
  Select,
  Switch,
  textStyle,
} from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import { useAccess } from "../../lib/access";
import { ACCOUNT_NAME_MAX, cleanName } from "../../lib/text";
import { useSingleFlight } from "../../lib/useSingleFlight";
import {
  addAccount,
  editAccount,
  listAccounts,
  listTransfers,
  setAccountDisabled,
  transferMovements,
  type Account,
  type Transfer,
} from "./accounts";
import { formatPrice } from "../../lib/stock-display";
import FormField from "../../components/FormField";
import PageHeader from "../../components/PageHeader";
import AddMoneyInModal from "./AddMoneyInModal";

/** The places money is received into and paid from: add, rename, correct the opening balance, switch on/off. */
export default function AccountsSettings() {
  const { colors, radius, spacing } = useTheme();
  const canEdit = useAccess().can("accounts", "edit");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  // null = closed; an Account = editing it; "new" = adding.
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [name, setName] = useState("");
  const [opening, setOpening] = useState("");
  // A new account is this store's own, or a business-wide one every store can use (a bank, say).
  const [scope, setScope] = useState<"global" | "local">("local");
  const [error, setError] = useState<string | null>(null);
  const { busy: saving, run } = useSingleFlight();
  const [notice, setNotice] = useState<string | null>(null);
  const [fundingAccount, setFundingAccount] = useState<Account | null>(null);

  async function reload() {
    setAccounts(await listAccounts());
    setTransfers(await listTransfers());
  }

  useEffect(() => {
    void reload();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  function openForm(target: Account | "new") {
    setEditing(target);
    setName(target === "new" ? "" : target.name);
    setOpening(target === "new" ? "" : String(target.openingBalance));
    setScope(target === "new" ? "local" : target.scope);
    setError(null);
  }

  function closeForm() {
    setEditing(null);
    setError(null);
  }

  function submit() {
    return run(async () => {
      const amount = opening.trim() === "" ? 0 : Number(opening);
      if (Number.isNaN(amount) || amount < 0) {
        setError("Enter the opening balance as a number, like 25000.");
        return;
      }
      const result =
        editing === "new"
          ? await addAccount(name, amount, scope)
          : editing
            ? await editAccount(editing.id, name, amount)
            : null;
      if (typeof result === "string") {
        setError(result);
        return;
      }
      setNotice(editing === "new" ? `${cleanName(name)} added.` : `${cleanName(name)} updated.`);
      closeForm();
      void reload();
    });
  }

  // Once money has moved in or out, the opening balance is history: it can't be rewritten.
  const openingLocked = editing !== null && editing !== "new" && editing.openingLocked;

  const movements = transferMovements(accounts, transfers);
  const usedBy = (account: Account) =>
    movements.filter((movement) => movement.accountId === account.id).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="Accounts"
        subtitle="Where money is received into and paid from."
        backHref="/settings"
        backLabel="Back to settings"
        action={
          canEdit ? (
            <Button type="button" variant="primary" onClick={() => openForm("new")}>
              Add account
            </Button>
          ) : undefined
        }
      />

      {notice ? <Notice>{notice}</Notice> : null}

      <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
        {accounts.map((account) => {
          const disabled = account.status === "disabled";
          const count = usedBy(account);
          return (
            <Card
              key={account.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: spacing[5],
                padding: `${spacing[5]}px ${spacing[6]}px`,
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 48,
                  height: 48,
                  flex: "none",
                  borderRadius: radius.lg,
                  backgroundColor: colors.surfaceSunken,
                  color: colors.ink,
                }}
              >
                <Icon name="bank" size={24} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    ...textStyle("headline"),
                    color: disabled ? colors.inkMuted : colors.ink,
                    display: "flex",
                    alignItems: "center",
                    gap: spacing[3],
                    overflowWrap: "anywhere",
                  }}
                >
                  {account.name}
                  {account.scope === "global" ? <Badge tone="neutral">Business-wide</Badge> : null}
                  {disabled ? <Badge tone="neutral">Disabled</Badge> : null}
                  {account.balance < 0 ? <Badge tone="danger">Check entries</Badge> : null}
                </div>
                <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  <span style={textStyle("dataSmall")}>{account.code}</span> · {count}{" "}
                  {count === 1 ? "transfer" : "transfers"}
                </div>
              </div>
              <div style={{ textAlign: "right", minWidth: 150 }}>
                <div
                  style={{
                    ...textStyle("title3"),
                    color: account.balance < 0 ? colors.danger : colors.ink,
                  }}
                >
                  {formatPrice(account.balance)}
                </div>
                <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  Opened with {formatPrice(account.openingBalance)}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
                {canEdit && !disabled ? (
                  <Button type="button" variant="secondary" onClick={() => setFundingAccount(account)}>
                    Add money in
                  </Button>
                ) : null}
                <Switch
                  disabled={!canEdit}
                  checked={!disabled}
                  aria-label={disabled ? `Turn ${account.name} on` : `Turn ${account.name} off`}
                  onChange={(on) => {
                    void setAccountDisabled(account.id, !on).then((result) => {
                      if (result) setNotice(result);
                      else {
                        setNotice(
                          on
                            ? `${account.name} is on again.`
                            : `${account.name} is off. It keeps its history and balance but isn't offered for new payments.`,
                        );
                        void reload();
                      }
                    });
                  }}
                />
                {canEdit ? (
                  <IconButton
                    icon="edit"
                    label={`Edit ${account.name}`}
                    onClick={() => openForm(account)}
                  />
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={editing !== null} onClose={closeForm}>
        <form
          style={{ width: 460, maxWidth: "100%" }}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div style={{ ...textStyle("title3"), color: colors.ink }}>
            {editing === "new" ? "Add account" : "Edit account"}
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: spacing[6],
              marginTop: spacing[6],
            }}
          >
            <FormField id="account-name" label="NAME" span={12}>
              <Input
                id="account-name"
                autoFocus
                autoComplete="off"
                placeholder="e.g. SBI Savings Account"
                maxLength={ACCOUNT_NAME_MAX}
                value={name}
                disabled={saving}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                }}
              />
            </FormField>
            {editing === "new" ? (
              <FormField id="account-scope" label="WHO CAN USE IT" span={12}>
                <Select
                  options={[
                    { value: "local", label: "This store only" },
                    { value: "global", label: "Every store (business-wide, such as a bank)" },
                  ]}
                  value={scope}
                  searchable={false}
                  aria-label="Who can use this account"
                  onChange={(value) => setScope(value === "global" ? "global" : "local")}
                />
              </FormField>
            ) : null}
            <FormField id="account-opening" label="OPENING BALANCE (₹)" span={12}>
              <NumberInput
                id="account-opening"
                autoComplete="off"
                placeholder="0.00"
                value={opening}
                disabled={saving || openingLocked}
                onChange={(typed) => {
                  setOpening(typed);
                  setError(null);
                }}
              />
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                {openingLocked
                  ? "Locked: money has already moved in or out of this account. Every movement is listed under Transactions."
                  : "What was in the account before it was tracked here. Sales, payments and transfers are added to it. It locks once money moves in or out."}
              </span>
            </FormField>
            {error ? (
              <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
                {error}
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
            <Button type="button" variant="secondary" onClick={closeForm} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing === "new" ? "Add account" : "Save changes"}
            </Button>
          </div>
        </form>
      </Modal>

      {fundingAccount ? (
        <AddMoneyInModal
          account={fundingAccount}
          onClose={() => setFundingAccount(null)}
          onSaved={(message) => {
            setFundingAccount(null);
            setNotice(message);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
