"use client";

import { Select } from "@zenzoo/ui-web";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { addUnit, setUnitEnabled, unitOptions, type Unit } from "../features/settings/units";
import { lookupUnits } from "../lib/lookups";
import FormField from "./FormField";
import NewUnitDialog, {
  findUnitByCode,
  type CreateUnitResult,
  type NewUnitInput,
} from "./NewUnitDialog";

interface UnitPickerProps {
  id: string;
  span: number;
  /** Every unit of the shop. Only the ones switched on are offered. */
  units: Unit[];
  /** The list as it is after a unit was added or switched on here. */
  onUnitsChanged: (units: Unit[]) => void;
  value: string;
  onChange: (unitId: string) => void;
  /** Offers "Add new unit" - pass the Settings edit check, since creating a unit is a Settings write. */
  canCreate: boolean;
  disabled?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** A note under the field. */
  children?: ReactNode;
}

/**
 * The unit dropdown of a product form. "Add new unit" opens a dialog that saves the unit and then
 * selects it, so saving the product itself never has to create one.
 */
export default function UnitPicker({
  id,
  span,
  units,
  onUnitsChanged,
  value,
  onChange,
  canCreate,
  disabled,
  onKeyDown,
  children,
}: UnitPickerProps) {
  // What was typed in the search box when "Add new unit" was chosen; null while the dialog is shut.
  const [adding, setAdding] = useState<string | null>(null);

  function closeDialog() {
    setAdding(null);
    setTimeout(() => document.getElementById(id)?.focus(), 0);
  }

  function pick(unitId: string) {
    onChange(unitId);
    closeDialog();
  }

  async function saveNew(input: NewUnitInput): Promise<CreateUnitResult> {
    const created = await addUnit(input.code, input.name, input.allowDecimals);
    const fresh = await lookupUnits();
    onUnitsChanged(fresh);
    if (typeof created === "string") {
      const existing = findUnitByCode(fresh, input.code);
      return existing ? { existing } : { error: created };
    }
    pick(created.id);
    return null;
  }

  async function pickExisting(unit: Unit): Promise<string | null> {
    if (unit.status === "disabled") {
      const problem = await setUnitEnabled(unit.id, true);
      if (problem) return problem;
      onUnitsChanged(await lookupUnits());
    }
    pick(unit.id);
    return null;
  }

  return (
    <>
      <FormField id={id} label="UNIT" span={span}>
        <Select
          id={id}
          options={unitOptions(units)}
          value={value}
          placeholder="Select a unit"
          creatable={canCreate}
          createLabel="Add new unit"
          hint={
            canCreate ? undefined : "Need a new unit? Ask someone with Settings access to add it."
          }
          onCreateRequest={setAdding}
          disabled={disabled}
          onChange={onChange}
          onKeyDown={onKeyDown}
        />
        {children}
      </FormField>
      <NewUnitDialog
        open={adding !== null}
        units={units}
        typed={adding ?? ""}
        onSave={saveNew}
        onUseExisting={pickExisting}
        onClose={closeDialog}
      />
    </>
  );
}
