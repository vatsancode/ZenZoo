"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  BILL_PAPERS,
  DEFAULT_BILL_PAPER,
  EMPTY_STORE_DETAILS,
  checkStoreDetails,
  isBillPaper,
  type BillPaper,
  cleanStoreDetails,
  type StoreDetails,
  type StoreDetailsErrors,
} from "@zenzoo/pricing";
import { Button, Input, Select, Sheet, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type FormEvent } from "react";
import FormField from "../../components/FormField";
import { NAME_MAX, cleanName } from "../../lib/text";
import { useSingleFlight } from "../../lib/useSingleFlight";
import StoreAddressFields from "./StoreAddressFields";
import { StoreInputError, updateStore, type ManagedStore } from "./stores";

interface EditStoreSheetProps {
  /** The store being edited; null while closed. */
  store: ManagedStore | null;
  onClose: () => void;
  onSaved: (store: ManagedStore) => void;
}

const PAPER_CHOICES = BILL_PAPERS.map((paper) => ({ value: paper.value, label: paper.label }));

/** A store's name, address, phone, email and bill paper. Its code and type can't be changed. */
export default function EditStoreSheet({ store, onClose, onSaved }: EditStoreSheetProps) {
  const { colors, spacing } = useTheme();
  const { busy, run } = useSingleFlight();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [details, setDetails] = useState<StoreDetails>(EMPTY_STORE_DETAILS);
  const [billPaper, setBillPaper] = useState<BillPaper>(DEFAULT_BILL_PAPER);
  const [errors, setErrors] = useState<StoreDetailsErrors>({});
  const [failure, setFailure] = useState<string | null>(null);

  // Each opening starts from what is saved, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!store) return;
    setName(store.name);
    setDetails(store.details);
    setBillPaper(store.billPaper);
    setNameError(null);
    setErrors({});
    setFailure(null);
  }, [store]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const cleanedName = cleanName(name);
    const nameProblem = !cleanedName
      ? "Enter the store's name."
      : cleanedName.length > NAME_MAX
        ? `Keep the name to ${NAME_MAX} characters.`
        : null;
    const problems = checkStoreDetails(cleanStoreDetails(details));
    if (nameProblem || Object.keys(problems).length > 0) {
      setNameError(nameProblem);
      setErrors(problems);
      return;
    }
    return run(async () => {
      try {
        const saved = await updateStore(store, cleanedName, details, billPaper);
        onSaved({
          ...store,
          name: saved.name,
          details: saved.details,
          billPaper: saved.billPaper,
        });
      } catch (error) {
        setFailure(
          error instanceof StoreInputError ? error.message : "Couldn't save. Please try again.",
        );
        return;
      }
      onClose();
    });
  }

  const hasAddress = Boolean(store?.details.addressLine1);

  return (
    <Sheet
      open={store !== null}
      onClose={onClose}
      title={store ? `Edit ${store.name}` : "Edit store"}
      width={480}
      footer={
        <div style={{ display: "flex", gap: spacing[3] }}>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={busy}
            style={{ flex: 1 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-store-form"
            variant="primary"
            loading={busy}
            style={{ flex: 2 }}
          >
            Save
          </Button>
        </div>
      }
    >
      <form
        id="edit-store-form"
        onSubmit={submit}
        style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}
      >
        <FormField id="edit-store-name" label="STORE NAME" span={12} error={nameError}>
          <Input
            id="edit-store-name"
            autoComplete="off"
            maxLength={NAME_MAX}
            value={name}
            disabled={busy}
            aria-invalid={nameError ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(null);
            }}
          />
        </FormField>

        {store ? (
          <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
            Code {store.code} · {store.typeName}. These can&apos;t be changed.
          </div>
        ) : null}

        <div
          style={{
            ...textStyle("footnote"),
            color: colors.inkMuted,
            paddingTop: spacing[5],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          {hasAddress
            ? "The address, phone and email print on bills."
            : "Add this store's address. It prints on bills."}
        </div>

        <StoreAddressFields
          idPrefix="edit-store"
          values={details}
          errors={errors}
          disabled={busy}
          onChange={(patch) => {
            setDetails((current) => ({ ...current, ...patch }));
            setErrors({});
            setFailure(null);
          }}
        />

        <FormField
          id="edit-store-paper"
          label="BILL PAPER"
          span={12}
          hint="What Print bill lays the bill out for. Choose the same paper in the print box."
        >
          <Select
            id="edit-store-paper"
            options={PAPER_CHOICES}
            value={billPaper}
            disabled={busy}
            onChange={(value) => {
              if (isBillPaper(value)) setBillPaper(value);
            }}
          />
        </FormField>

        <details style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          <summary style={{ cursor: "pointer", color: colors.ink }}>Setting up the printer</summary>
          <ol style={{ margin: 0, marginTop: spacing[2], paddingLeft: spacing[5] }}>
            <li>
              Install the printer on this computer first (USB or network), as for any other printer.
            </li>
            <li>
              Press Print bill on a sale. In the print box, choose the printer and the same paper as
              above. The browser remembers both for next time.
            </li>
            <li>
              Under More settings, turn off Headers and footers, and set Margins to None for a
              receipt roll.
            </li>
            <li>
              To print without the print box: start Chrome with the --kiosk-printing setting on that
              computer. It then prints straight to the printer chosen last.
            </li>
          </ol>
        </details>

        {failure ? (
          <div style={{ ...textStyle("callout"), color: colors.danger }} role="alert">
            {failure}
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}
