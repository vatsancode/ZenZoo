"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, Sheet, Switch, Textarea, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type FormEvent } from "react";
import FormField from "../../components/FormField";
import { NAME_MAX } from "../../lib/text";
import {
  ADDRESS_MAX,
  checkGst,
  getGst,
  gstState,
  saveGst,
  type GstDetails,
  type GstErrors,
} from "./gst";
import type { ManagedStore } from "./stores";

interface GstSheetProps {
  /** The store being edited; null while closed. */
  store: ManagedStore | null;
  onClose: () => void;
  onSaved: (store: ManagedStore, enabled: boolean) => void;
}

const EMPTY: GstDetails = { enabled: false, gstin: "", businessName: "", address: "" };

/** A store's GST switch and the details a GST bill carries. Can be opened and changed any time. */
export default function GstSheet({ store, onClose, onSaved }: GstSheetProps) {
  const { colors, spacing } = useTheme();
  const [details, setDetails] = useState<GstDetails>(EMPTY);
  const [errors, setErrors] = useState<GstErrors>({});

  // Each opening starts from what is saved, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!store) return;
    setDetails(getGst(store.id) ?? { ...EMPTY, businessName: store.name });
    setErrors({});
  }, [store]);

  function change(patch: Partial<GstDetails>) {
    setDetails((current) => ({ ...current, ...patch }));
    setErrors({});
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const problems = checkGst(details);
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }
    saveGst(store.id, details);
    onSaved(store, details.enabled);
    onClose();
  }

  // Shown while GST is on, and also while it is off if details were saved before, so they can
  // still be corrected.
  const showFields = details.enabled || Boolean(store && getGst(store.id)?.gstin);

  return (
    <Sheet
      open={store !== null}
      onClose={onClose}
      title={store ? `GST - ${store.name}` : "GST"}
      width={480}
      footer={
        <div style={{ display: "flex", gap: spacing[3] }}>
          <Button type="button" variant="secondary" onClick={onClose} style={{ flex: 1 }}>
            Cancel
          </Button>
          <Button type="submit" form="gst-form" variant="primary" style={{ flex: 2 }}>
            Save
          </Button>
        </div>
      }
    >
      <form
        id="gst-form"
        onSubmit={submit}
        style={{ display: "flex", flexDirection: "column", gap: spacing[5] }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing[4],
          }}
        >
          <div>
            <label htmlFor="gst-enabled" style={{ ...textStyle("body"), color: colors.ink }}>
              GST on bills
            </label>
            <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              {details.enabled ? "New bills carry GST." : "Bills have no GST."}
            </div>
          </div>
          <Switch
            id="gst-enabled"
            checked={details.enabled}
            onChange={(enabled) => change({ enabled })}
          />
        </div>

        {showFields ? (
          <>
            <FormField
              id="gst-gstin"
              label="GSTIN"
              span={12}
              error={errors.gstin}
              hint={gstState(details.gstin)}
            >
              <Input
                id="gst-gstin"
                autoComplete="off"
                spellCheck={false}
                maxLength={15}
                placeholder="15 characters"
                value={details.gstin}
                aria-invalid={errors.gstin ? true : undefined}
                onChange={(event) =>
                  change({ gstin: event.target.value.toUpperCase().replace(/\s/g, "") })
                }
              />
            </FormField>

            <FormField
              id="gst-business-name"
              label="BUSINESS NAME"
              span={12}
              error={errors.businessName}
              hint="As registered for GST. Prints on the bill."
            >
              <Input
                id="gst-business-name"
                autoComplete="off"
                maxLength={NAME_MAX}
                value={details.businessName}
                aria-invalid={errors.businessName ? true : undefined}
                onChange={(event) => change({ businessName: event.target.value })}
              />
            </FormField>

            <FormField id="gst-address" label="ADDRESS" span={12} error={errors.address}>
              <Textarea
                id="gst-address"
                maxLength={ADDRESS_MAX}
                value={details.address}
                aria-invalid={errors.address ? true : undefined}
                onChange={(event) => change({ address: event.target.value })}
              />
            </FormField>
          </>
        ) : null}
      </form>
    </Sheet>
  );
}
