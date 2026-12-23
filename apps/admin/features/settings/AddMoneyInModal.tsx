"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, DatePicker, Input, Modal, NumberInput, textStyle } from "@zenzoo/ui-web";
import { useState } from "react";
import FormField from "../../components/FormField";
import { today } from "../../lib/date-ranges";
import { formatPrice } from "../../lib/stock-display";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { addMoneyIn, type Account } from "./accounts";

interface AddMoneyInModalProps {
  account: Account;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Records money put into an account that no sale, payment or transfer recorded. */
export default function AddMoneyInModal({ account, onClose, onSaved }: AddMoneyInModalProps) {
  const { colors, spacing } = useTheme();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy: saving, run } = useSingleFlight();

  const value = Number(amount);

  function submit() {
    if (!(value > 0)) return setError("Enter the amount.");
    if (!date) return setError("Choose the date.");
    if (!reason.trim()) return setError("Say where the money came from.");
    void run(async () => {
      const failure = await addMoneyIn(account, { amount: value, date, reason: reason.trim() });
      if (failure) setError(failure);
      else onSaved(`${formatPrice(value)} added to ${account.name}.`);
    });
  }

  return (
    <Modal open onClose={onClose}>
      <form
        style={{ width: 460, maxWidth: "100%" }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div style={{ ...textStyle("title3"), color: colors.ink }}>Add money in</div>
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[2] }}>
          {account.name} · now {formatPrice(account.balance)}
        </div>
        <div
          style={{ display: "flex", flexDirection: "column", gap: spacing[6], marginTop: spacing[6] }}
        >
          <FormField id="money-in-amount" label="AMOUNT (₹)" span={12}>
            <NumberInput
              id="money-in-amount"
              autoFocus
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              disabled={saving}
              onChange={(typed) => {
                setAmount(typed);
                setError(null);
              }}
            />
          </FormField>
          <FormField id="money-in-date" label="DATE" span={12}>
            <DatePicker
              id="money-in-date"
              value={date}
              onChange={(next) => {
                setDate(next);
                setError(null);
              }}
            />
          </FormField>
          <FormField id="money-in-reason" label="WHERE IT CAME FROM" span={12}>
            <Input
              id="money-in-reason"
              autoComplete="off"
              placeholder="e.g. Owner added cash"
              maxLength={500}
              value={reason}
              disabled={saving}
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
              }}
            />
          </FormField>
          {error ? (
            <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
              {error}
            </div>
          ) : null}
        </div>
        <div
          style={{ display: "flex", justifyContent: "flex-end", gap: spacing[3], marginTop: spacing[6] }}
        >
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Add money
          </Button>
        </div>
      </form>
    </Modal>
  );
}
