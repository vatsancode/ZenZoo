"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, Modal, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState } from "react";
import FormField from "../../components/FormField";
import type { VendorLookup } from "../../lib/lookups";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { cleanPhoneInput } from "../settings/users";
import { addVendor, phoneProblem, setVendorStatus, type Vendor } from "./vendors";

interface NewVendorDialogProps {
  /** What was typed in the dropdown's search box; null = closed. */
  typed: string | null;
  /** Every vendor, archived ones included, to spot a name that is already there. */
  vendors: VendorLookup[];
  onClose: () => void;
  /** The vendor to use: just added, brought back from the archive, or already in the list. */
  onPicked: (vendor: Pick<Vendor, "id" | "name" | "status">) => void;
}

/**
 * Adds a vendor from a dropdown without leaving the form behind it: only what is on the bill in
 * hand, the rest is filled in later from Vendors. Offer it only with the Vendors edit permission.
 *
 * Two vendors may share a name (branches), so a repeat is pointed out with a way to use the one
 * that exists - often an archived one, which the dropdown doesn't show - but never refused.
 */
export default function NewVendorDialog({
  typed,
  vendors,
  onClose,
  onPicked,
}: NewVendorDialogProps) {
  const { colors, radius, spacing } = useTheme();
  const open = typed !== null;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [taxId, setTaxId] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy: adding, run: runAdd } = useSingleFlight();
  const { busy: reusing, run: runReuse } = useSingleFlight();
  const busy = adding || reusing;

  useEffect(() => {
    if (typed === null) return;
    setName(typed);
    setPhone("");
    setTaxId("");
    setTouched(false);
    setError(null);
  }, [typed]);

  const wanted = name.trim().toLowerCase();
  const sameName = vendors.filter((vendor) => vendor.name.trim().toLowerCase() === wanted);
  const existing = sameName.find((vendor) => vendor.status === "active") ?? sameName[0];

  const nameError = wanted === "" ? "Enter the vendor name." : null;
  const phoneError = phoneProblem(phone);

  function add() {
    if (busy) return;
    setTouched(true);
    if (nameError || phoneError) return;
    return runAdd(async () => {
      setError(null);
      const result = await addVendor({ name, phone, taxId, email: "", mapUrl: "" });
      if (typeof result === "string") setError(result);
      else onPicked(result);
    });
  }

  function reuse(vendor: VendorLookup) {
    if (busy) return;
    return runReuse(async () => {
      setError(null);
      if (vendor.status === "active") {
        onPicked(vendor);
        return;
      }
      const result = await setVendorStatus(vendor.id, false);
      if (typeof result === "string") setError(result);
      else onPicked(result);
    });
  }

  function close() {
    if (!busy) onClose();
  }

  return (
    <Modal open={open} onClose={close}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          close();
        }}
        style={{
          width: 400,
          maxWidth: "100%",
          display: "flex",
          flexDirection: "column",
          gap: spacing[6],
        }}
      >
        <div style={{ ...textStyle("title2"), color: colors.ink }}>New vendor</div>
        <FormField
          id="new-vendor-name"
          label="VENDOR NAME"
          span={12}
          error={touched ? nameError : null}
        >
          <Input
            id="new-vendor-name"
            autoFocus
            autoComplete="off"
            placeholder="e.g. Kumaran Silks"
            maxLength={200}
            value={name}
            readOnly={busy}
            aria-invalid={touched && nameError ? true : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
        </FormField>
        {existing ? (
          <div
            role="status"
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: spacing[3],
              padding: spacing[4],
              borderRadius: radius.md,
              border: `1px solid ${colors.border}`,
            }}
          >
            <span style={{ ...textStyle("callout"), color: colors.ink }}>
              {existing.status === "active"
                ? `${existing.name} is already in your list.`
                : `${existing.name} already exists, but it's archived.`}
            </span>
            <Button
              type="button"
              variant="secondary"
              loading={reusing}
              disabled={adding}
              onClick={() => void reuse(existing)}
            >
              {existing.status === "active" ? "Use it" : "Bring it back and use it"}
            </Button>
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
              Different vendor with the same name? Carry on and add it.
            </span>
          </div>
        ) : null}
        <FormField
          id="new-vendor-phone"
          label="PHONE (OPTIONAL)"
          span={12}
          error={touched ? phoneError : null}
        >
          <Input
            id="new-vendor-phone"
            type="tel"
            autoComplete="off"
            maxLength={20}
            placeholder="+91 98765 43210"
            value={phone}
            readOnly={busy}
            aria-invalid={touched && phoneError ? true : undefined}
            onChange={(event) => setPhone(cleanPhoneInput(event.target.value))}
          />
        </FormField>
        <FormField id="new-vendor-tax-id" label="GSTIN (OPTIONAL)" span={12}>
          <Input
            id="new-vendor-tax-id"
            autoComplete="off"
            placeholder="e.g. 33AABCK1234F1Z5"
            maxLength={50}
            value={taxId}
            readOnly={busy}
            onChange={(event) => {
              setTaxId(event.target.value);
              setError(null);
            }}
          />
        </FormField>
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          Email and map link can be added later from Vendors.
        </div>
        {error ? (
          <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
            {error}
          </div>
        ) : null}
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
            variant="primary"
            loading={adding}
            disabled={reusing}
            style={{ flex: 1 }}
          >
            Add vendor
          </Button>
        </div>
      </form>
    </Modal>
  );
}
