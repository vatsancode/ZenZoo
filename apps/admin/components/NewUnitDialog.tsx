"use client";

import { useTheme } from "@zenzoo/design-tokens";
import { Button, Input, Modal, Switch, textStyle } from "@zenzoo/ui-web";
import { useEffect, useState, type KeyboardEvent } from "react";
import type { Unit } from "../features/settings/units";
import { NAME_MAX } from "../lib/text";
import { useSingleFlight } from "../lib/useSingleFlight";
import FormField from "./FormField";

export interface NewUnitInput {
  code: string;
  name: string;
  allowDecimals: boolean;
}

/** null once saved; otherwise why it failed, or the unit that already has this code. */
export type CreateUnitResult = { error: string } | { existing: Unit } | null;

interface NewUnitDialogProps {
  open: boolean;
  /** Every unit of the shop, switched-off ones included, to spot one that already exists. */
  units: Unit[];
  /** What was typed in the dropdown's search box, if anything. */
  typed: string;
  /** Saves the unit. Once saved, the caller closes the dialog. */
  onSave: (input: NewUnitInput) => Promise<CreateUnitResult>;
  /**
   * Picks a unit that already exists, switching it on first if it is off. Resolves to the reason
   * it failed, or null once done (the caller then closes).
   */
  onUseExisting: (unit: Unit) => Promise<string | null>;
  onClose: () => void;
}

const VALID_CODE = /^[A-Za-z0-9]{1,10}$/;

/** The unit with this short code. Capitals don't matter, the same as on the server. */
export function findUnitByCode(units: Unit[], code: string): Unit | null {
  const wanted = code.trim().toLowerCase();
  return units.find((unit) => unit.code.toLowerCase() === wanted) ?? null;
}

/**
 * A small dialog that asks for everything a new unit needs and saves it, like NewCategoryDialog
 * does for categories, so the form behind it never grows extra fields. When the code is already
 * taken - often by a unit that is switched off, which the dropdown doesn't show - it says so and
 * offers that unit instead.
 */
export default function NewUnitDialog({
  open,
  units,
  typed,
  onSave,
  onUseExisting,
  onClose,
}: NewUnitDialogProps) {
  const { colors, spacing } = useTheme();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [allowDecimals, setAllowDecimals] = useState(false);
  const [touched, setTouched] = useState(false);
  const [existing, setExisting] = useState<Unit | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { busy: saving, run: runSave } = useSingleFlight();

  // Typed text that can't be a short code ("Half dozen") is taken as the name instead.
  const typedIsCode = VALID_CODE.test(typed);
  const typedExists = findUnitByCode(units, typed);
  // Only as the dialog opens: the name field comes and goes later, and must not grab the cursor.
  const startOnName = typedIsCode && !typedExists && !touched;

  useEffect(() => {
    if (open) {
      setCode(typedIsCode ? typed : "");
      setName(typedIsCode ? "" : typed);
      setAllowDecimals(false);
      setTouched(false);
      setExisting(typedExists);
      setSaveError(null);
    } else {
      setTouched(false);
    }
    // Only when it opens - not when the typed text changes behind it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const codeError = !VALID_CODE.test(code.trim()) ? "Use 1 to 10 letters or numbers." : null;
  const nameError = name.trim() === "" ? "Name the unit, like Kilogram." : null;

  function showExisting(unit: Unit) {
    setExisting(unit);
    // The field that had the cursor is about to go, and Escape needs it inside the dialog.
    document.getElementById("new-unit-code")?.focus();
  }

  function save() {
    return runSave(async () => {
      setTouched(true);
      // Say so before asking for a name that would not be used.
      const known = findUnitByCode(units, code);
      if (known) {
        showExisting(known);
        return;
      }
      if (codeError || nameError) return;
      setSaveError(null);
      const result = await onSave({ code: code.trim(), name: name.trim(), allowDecimals });
      if (!result) return;
      if ("error" in result) {
        setSaveError(result.error);
        return;
      }
      showExisting(result.existing);
    });
  }

  function takeExisting(unit: Unit) {
    return runSave(async () => {
      setTouched(true);
      setSaveError(null);
      setSaveError(await onUseExisting(unit));
    });
  }

  function confirm() {
    void (existing ? takeExisting(existing) : save());
  }

  // Not a <form>: this renders inside the product's form, and a nested submit would reach it.
  function saveOnEnter(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    confirm();
  }

  return (
    <Modal open={open} onClose={saving ? () => undefined : onClose}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: spacing[6],
          width: 360,
          maxWidth: "100%",
        }}
        // The dialog sits inside a Sheet, which closes on Escape - this one closes first.
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          if (!saving) onClose();
        }}
      >
        <div style={{ ...textStyle("title2"), color: colors.ink }}>New unit</div>
        <FormField
          id="new-unit-code"
          label="SHORT CODE"
          span={12}
          error={touched && !existing ? codeError : null}
        >
          <Input
            id="new-unit-code"
            autoFocus={!startOnName}
            autoComplete="off"
            placeholder="e.g. kg"
            maxLength={10}
            value={code}
            readOnly={saving}
            aria-invalid={touched && codeError ? true : undefined}
            onChange={(event) => {
              setCode(event.target.value);
              setExisting(null);
              setSaveError(null);
            }}
            onKeyDown={saveOnEnter}
          />
        </FormField>
        {existing ? (
          <div role="status" style={{ ...textStyle("body"), color: colors.ink }}>
            {existing.status === "active"
              ? `${existing.code} (${existing.name}) is already in your list.`
              : `${existing.code} (${existing.name}) already exists, but it's turned off.`}
          </div>
        ) : (
          <>
            <FormField id="new-unit-name" label="NAME" span={12} error={touched ? nameError : null}>
              <Input
                id="new-unit-name"
                autoFocus={startOnName}
                autoComplete="off"
                placeholder="e.g. Kilogram"
                maxLength={NAME_MAX}
                value={name}
                readOnly={saving}
                aria-invalid={touched && nameError ? true : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setSaveError(null);
                }}
                onKeyDown={saveOnEnter}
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
              <label
                htmlFor="new-unit-decimals"
                style={{ ...textStyle("body"), color: colors.ink }}
              >
                Allow decimals
                <span
                  style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}
                >
                  Turn on for things sold by weight or volume, like 1.5.
                </span>
              </label>
              <Switch
                id="new-unit-decimals"
                checked={allowDecimals}
                disabled={saving}
                onChange={setAllowDecimals}
              />
            </div>
          </>
        )}
        {saveError ? (
          <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
            {saveError}
          </div>
        ) : null}
        <div style={{ display: "flex", gap: spacing[3] }}>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={saving}
            style={{ flex: 1 }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={confirm}
            loading={saving}
            style={{ flex: existing ? 2 : 1 }}
          >
            {!existing
              ? "Add unit"
              : existing.status === "active"
                ? "Use it"
                : "Turn it on and use it"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
