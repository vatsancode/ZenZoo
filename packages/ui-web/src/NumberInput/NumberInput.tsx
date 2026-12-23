import { Input, type InputProps } from "../Input";

export interface NumberInputProps extends Omit<
  InputProps,
  "type" | "inputMode" | "value" | "defaultValue" | "onChange"
> {
  /** The number as typed, so "12." and "" can stay on screen while typing. */
  value: string;
  onChange: (value: string) => void;
  /** How many digits may follow the decimal point: 2 for money, 3 for quantities, 0 for whole numbers. */
  decimals?: number;
}

/**
 * An Input that only takes digits and, unless `decimals` is 0, one decimal point. Anything else is
 * ignored whole, so a pasted "12,5" can't turn into 125.
 */
export function NumberInput({ value, onChange, decimals = 2, ...props }: NumberInputProps) {
  const allowed = decimals > 0 ? new RegExp(`^\\d*(\\.\\d{0,${decimals}})?$`) : /^\d*$/;

  return (
    <Input
      {...props}
      type="text"
      inputMode={decimals > 0 ? "decimal" : "numeric"}
      value={value}
      onChange={(event) => {
        // A number copied from a sheet or a message often brings spaces along.
        const typed = event.target.value.trim();
        // Deleting is always fine, so a longer number that was already there can be corrected.
        const deleting = typed.length < value.length && /^\d*\.?\d*$/.test(typed);
        if (allowed.test(typed) || deleting) onChange(typed);
      }}
    />
  );
}
