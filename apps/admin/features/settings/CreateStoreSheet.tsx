"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  EMPTY_STORE_DETAILS,
  checkStoreDetails,
  cleanStoreDetails,
  type StoreDetails,
  type StoreDetailsErrors,
} from "@zenzoo/pricing";
import { Button, Input, Select, Sheet, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type FormEvent } from "react";
import FormField from "../../components/FormField";
import { suggestStoreCode } from "../../lib/slug";
import { NAME_MAX } from "../../lib/text";
import { useSingleFlight } from "../../lib/useSingleFlight";
import StoreAddressFields from "./StoreAddressFields";
import { createStore, listStoreTypes, type ManagedStore, type StoreType } from "./stores";

interface CreateStoreSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated: (store: ManagedStore) => void;
}

export default function CreateStoreSheet({ open, onClose, onCreated }: CreateStoreSheetProps) {
  const { colors, spacing } = useTheme();
  const { busy, run } = useSingleFlight();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  // Once the code is typed by hand, stop overwriting it as the name changes.
  const [codeEdited, setCodeEdited] = useState(false);
  // The kinds of store come from the server; null while they load.
  const [types, setTypes] = useState<StoreType[] | null>(null);
  const [type, setType] = useState("");
  const [details, setDetails] = useState<StoreDetails>(EMPTY_STORE_DETAILS);
  const [detailErrors, setDetailErrors] = useState<StoreDetailsErrors>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || types) return;
    listStoreTypes()
      .then((list) => {
        setTypes(list);
        setType((current) => current || (list[0]?.code ?? ""));
      })
      .catch(() => setError("We couldn't load the store types. Close this and try again."));
  }, [open, types]);

  function reset() {
    setName("");
    setCode("");
    setCodeEdited(false);
    setType(types?.[0]?.code ?? "");
    setDetails(EMPTY_STORE_DETAILS);
    setDetailErrors({});
    setError(null);
  }

  function close() {
    reset();
    onClose();
  }

  function changeName(value: string) {
    setName(value);
    setError(null);
    if (!codeEdited) setCode(suggestStoreCode(value));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const problems = checkStoreDetails(cleanStoreDetails(details));
    if (Object.keys(problems).length > 0) {
      setDetailErrors(problems);
      return;
    }
    return run(async () => {
      const result = await createStore({ name, code, type, details });
      if (typeof result === "string") {
        setError(result);
        return;
      }
      onCreated(result);
      close();
    });
  }

  const typeOptions = (types ?? []).map((option) => ({ value: option.code, label: option.name }));

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Create a store"
      width={480}
      footer={
        <div style={{ display: "flex", gap: spacing[3] }}>
          <Button
            type="button"
            variant="secondary"
            onClick={close}
            disabled={busy}
            style={{ flex: 1 }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-store-form"
            variant="primary"
            loading={busy}
            disabled={!name.trim() || !code.trim() || !type}
            style={{ flex: 2 }}
          >
            Create store
          </Button>
        </div>
      }
    >
      <form
        id="create-store-form"
        onSubmit={submit}
        style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}
      >
        <FormField id="create-store-name" label="STORE NAME" span={12}>
          <Input
            id="create-store-name"
            autoFocus
            autoComplete="off"
            maxLength={NAME_MAX}
            placeholder="e.g. Anna Nagar branch"
            value={name}
            disabled={busy}
            onChange={(event) => changeName(event.target.value)}
          />
        </FormField>

        <FormField
          id="create-store-code"
          label="STORE CODE"
          span={12}
          hint="Suggested from the name. Shows on receipts."
        >
          <Input
            id="create-store-code"
            autoComplete="off"
            value={code}
            disabled={busy}
            onChange={(event) => {
              setCodeEdited(true);
              setCode(event.target.value.toLowerCase());
              setError(null);
            }}
          />
        </FormField>

        <FormField id="create-store-type" label="STORE TYPE" span={12}>
          <Select
            id="create-store-type"
            options={typeOptions}
            value={type}
            searchable={false}
            disabled={busy || !types}
            onChange={setType}
          />
        </FormField>

        <div
          style={{
            ...textStyle("caption"),
            color: colors.inkMuted,
            paddingTop: spacing[5],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          ADDRESS · PRINTS ON BILLS
        </div>

        <StoreAddressFields
          idPrefix="create-store"
          values={details}
          errors={detailErrors}
          disabled={busy}
          onChange={(patch) => {
            setDetails((current) => ({ ...current, ...patch }));
            setDetailErrors({});
            setError(null);
          }}
        />

        <div
          style={{
            ...textStyle("footnote"),
            color: colors.inkMuted,
            paddingTop: spacing[5],
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          The store starts empty, with its own categories and a cash drawer. Sharing the main
          catalogue and moving stock between stores will come with the owner portal.
        </div>

        {error ? (
          <div style={{ ...textStyle("callout"), color: colors.danger }} role="alert">
            {error}
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}
