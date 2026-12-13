"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  GST_ADDRESS_MAX,
  GST_NAME_MAX,
  addressLines,
  checkGstForStore,
  gstState,
  stateName,
  type GstDetails,
  type GstErrors,
} from "@zenzoo/pricing";
import { Button, Input, Sheet, Switch, Textarea, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type FormEvent } from "react";
import FormField from "../../components/FormField";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { StoreInputError, saveStoreGst, type ManagedStore } from "./stores";

interface GstSheetProps {
  /** The store being edited; null while closed. */
  store: ManagedStore | null;
  onClose: () => void;
  onSaved: (store: ManagedStore, enabled: boolean) => void;
}

const EMPTY: GstDetails = {
  enabled: false,
  gstin: "",
  businessName: "",
  address: "",
  addressSame: true,
};

/** The GSTIN's state, with a warning when it isn't the store's state (allowed, but worth a look). */
function gstinHint(gstin: string, storeStateCode: string): string | null {
  const state = gstState(gstin);
  const storeState = stateName(storeStateCode);
  if (!state || !storeState || gstin.slice(0, 2) === storeStateCode) return state;
  return `${state}. This store is in ${storeState}; check the GSTIN is right.`;
}

/** A store's GST switch and the details a GST bill carries. Can be opened and changed any time. */
export default function GstSheet({ store, onClose, onSaved }: GstSheetProps) {
  const { colors, radius, spacing } = useTheme();
  const [details, setDetails] = useState<GstDetails>(EMPTY);
  const [errors, setErrors] = useState<GstErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, run } = useSingleFlight();

  // Each opening starts from what is saved, so a cancelled edit leaves nothing behind.
  useEffect(() => {
    if (!store) return;
    setDetails({ ...store.gst, businessName: store.gst.businessName || store.name });
    setErrors({});
    setFailure(null);
  }, [store]);

  function change(patch: Partial<GstDetails>) {
    setDetails((current) => ({ ...current, ...patch }));
    setErrors({});
    setFailure(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!store) return;
    const problems = checkGstForStore(details, store.details);
    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }
    return run(async () => {
      try {
        await saveStoreGst(store, details);
      } catch (error) {
        setFailure(
          error instanceof StoreInputError ? error.message : "Couldn't save. Please try again.",
        );
        return;
      }
      onSaved(store, details.enabled);
      onClose();
    });
  }

  // Shown while GST is on, and also while it is off if details were saved before, so they can
  // still be corrected.
  const showFields = details.enabled || Boolean(store?.gst.gstin);
  const storeAddress = store ? addressLines(store.details) : [];

  return (
    <Sheet
      open={store !== null}
      onClose={onClose}
      title={store ? `GST - ${store.name}` : "GST"}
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
            form="gst-form"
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

        {details.enabled ? (
          <div
            role="note"
            style={{
              ...textStyle("footnote"),
              color: colors.warning,
              padding: `${spacing[3]}px ${spacing[4]}px`,
              border: `1px solid ${colors.border}`,
              borderRadius: radius.md,
            }}
          >
            <strong>GST applies to admin billing only.</strong> Sales on the till app are billed
            without GST, and they don&apos;t appear in the GST report.
          </div>
        ) : null}

        {showFields ? (
          <>
            <FormField
              id="gst-gstin"
              label="GSTIN"
              span={12}
              error={errors.gstin}
              hint={gstinHint(details.gstin, store?.details.stateCode ?? "")}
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
                maxLength={GST_NAME_MAX}
                value={details.businessName}
                aria-invalid={errors.businessName ? true : undefined}
                onChange={(event) => change({ businessName: event.target.value })}
              />
            </FormField>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing[4],
              }}
            >
              <div>
                <label
                  htmlFor="gst-address-same"
                  style={{ ...textStyle("body"), color: colors.ink }}
                >
                  Same as store address
                </label>
                <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                  {details.addressSame
                    ? "Bills follow the store's address when it changes."
                    : "Bills use the registered address typed below."}
                </div>
              </div>
              <Switch
                id="gst-address-same"
                checked={details.addressSame}
                onChange={(addressSame) => change({ addressSame })}
              />
            </div>

            {details.addressSame ? (
              <FormField id="gst-store-address" label="ADDRESS" span={12} error={errors.address}>
                <div
                  id="gst-store-address"
                  style={{
                    ...textStyle("body"),
                    color: storeAddress.length > 0 ? colors.ink : colors.inkMuted,
                    padding: `${spacing[3]}px ${spacing[4]}px`,
                    border: `1px solid ${colors.border}`,
                    borderRadius: radius.md,
                  }}
                >
                  {storeAddress.length > 0
                    ? storeAddress.map((line) => <div key={line}>{line}</div>)
                    : "No store address yet."}
                </div>
              </FormField>
            ) : (
              <FormField id="gst-address" label="ADDRESS" span={12} error={errors.address}>
                <Textarea
                  id="gst-address"
                  maxLength={GST_ADDRESS_MAX}
                  value={details.address}
                  aria-invalid={errors.address ? true : undefined}
                  onChange={(event) => change({ address: event.target.value })}
                />
              </FormField>
            )}
          </>
        ) : null}

        {failure ? (
          <div style={{ ...textStyle("callout"), color: colors.danger }} role="alert">
            {failure}
          </div>
        ) : null}
      </form>
    </Sheet>
  );
}
