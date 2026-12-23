"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  ADDRESS_LINE_MAX,
  CITY_MAX,
  EMAIL_MAX,
  STATE_OPTIONS,
  type StoreDetails,
  type StoreDetailsErrors,
} from "@zenzoo/pricing";
import { Input, Select } from "@zenzoo/ui-web";
import FormField from "../../components/FormField";
import { cleanPhoneInput } from "./users";

interface StoreAddressFieldsProps {
  /** Used to make the ids unique when two of these are on one page. */
  idPrefix: string;
  values: StoreDetails;
  errors: StoreDetailsErrors;
  disabled?: boolean;
  onChange: (patch: Partial<StoreDetails>) => void;
}

const STATE_CHOICES = STATE_OPTIONS.map((state) => ({ value: state.code, label: state.name }));

/** A store's address, phone and email. Decides nothing: it shows what it is given and reports edits. */
export default function StoreAddressFields({
  idPrefix,
  values,
  errors,
  disabled,
  onChange,
}: StoreAddressFieldsProps) {
  const { spacing } = useTheme();
  const id = (name: string) => `${idPrefix}-${name}`;
  const pair = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: spacing[4] } as const;

  return (
    <>
      <FormField id={id("line1")} label="ADDRESS LINE 1" span={12} error={errors.addressLine1}>
        <Input
          id={id("line1")}
          autoComplete="off"
          maxLength={ADDRESS_LINE_MAX}
          placeholder="Building and street"
          value={values.addressLine1}
          disabled={disabled}
          aria-invalid={errors.addressLine1 ? true : undefined}
          onChange={(event) => onChange({ addressLine1: event.target.value })}
        />
      </FormField>

      <FormField
        id={id("line2")}
        label="ADDRESS LINE 2 (OPTIONAL)"
        span={12}
        error={errors.addressLine2}
      >
        <Input
          id={id("line2")}
          autoComplete="off"
          maxLength={ADDRESS_LINE_MAX}
          placeholder="Landmark or area"
          value={values.addressLine2}
          disabled={disabled}
          aria-invalid={errors.addressLine2 ? true : undefined}
          onChange={(event) => onChange({ addressLine2: event.target.value })}
        />
      </FormField>

      <div style={pair}>
        <FormField id={id("city")} label="CITY" span={12} error={errors.city}>
          <Input
            id={id("city")}
            autoComplete="off"
            maxLength={CITY_MAX}
            value={values.city}
            disabled={disabled}
            aria-invalid={errors.city ? true : undefined}
            onChange={(event) => onChange({ city: event.target.value })}
          />
        </FormField>
        <FormField id={id("state")} label="STATE" span={12} error={errors.stateCode}>
          <Select
            id={id("state")}
            options={STATE_CHOICES}
            value={values.stateCode}
            placeholder="Choose"
            disabled={disabled}
            aria-invalid={errors.stateCode ? true : undefined}
            onChange={(stateCode) => onChange({ stateCode })}
          />
        </FormField>
      </div>

      <div style={pair}>
        <FormField id={id("pin")} label="PIN CODE" span={12} error={errors.pinCode}>
          <Input
            id={id("pin")}
            autoComplete="off"
            inputMode="numeric"
            maxLength={6}
            value={values.pinCode}
            disabled={disabled}
            aria-invalid={errors.pinCode ? true : undefined}
            onChange={(event) => onChange({ pinCode: event.target.value.replace(/\D/g, "") })}
          />
        </FormField>
        <FormField id={id("phone")} label="PHONE (OPTIONAL)" span={12} error={errors.phone}>
          <Input
            id={id("phone")}
            type="tel"
            autoComplete="off"
            maxLength={25}
            value={values.phone}
            disabled={disabled}
            aria-invalid={errors.phone ? true : undefined}
            onChange={(event) => onChange({ phone: cleanPhoneInput(event.target.value) })}
          />
        </FormField>
      </div>

      <FormField id={id("email")} label="EMAIL (OPTIONAL)" span={12} error={errors.email}>
        <Input
          id={id("email")}
          type="email"
          autoComplete="off"
          maxLength={EMAIL_MAX}
          value={values.email}
          disabled={disabled}
          aria-invalid={errors.email ? true : undefined}
          onChange={(event) => onChange({ email: event.target.value })}
        />
      </FormField>
    </>
  );
}
