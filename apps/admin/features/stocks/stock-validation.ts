import { wholeNumbersOnly } from "../../lib/unitRules";
import type { Unit } from "./stocks";
import { hasQuantityPrecision } from "@zenzoo/pricing";

export const MAX_QUANTITY = 100000;

/** `allowZero` is for editing existing stock, where "none left" is a valid answer. */
export function quantityProblem(value: string, unit: Unit, allowZero = false): string | null {
  const number = Number(value);
  if (value.trim() === "") return "Enter how many you have.";
  if (Number.isNaN(number) || number < 0 || (number === 0 && !allowZero)) {
    return allowZero ? "Enter 0 or more." : "Enter a number above 0.";
  }
  if (wholeNumbersOnly(unit) && !Number.isInteger(number)) {
    return unit ? `${unit} is counted in whole numbers.` : "Enter a whole number.";
  }
  if (!hasQuantityPrecision(number)) return "Use at most 3 decimal places, like 1.25.";
  if (number > MAX_QUANTITY) {
    return `The most you can add at once is ${MAX_QUANTITY.toLocaleString()}.`;
  }
  return null;
}

export function priceProblem(value: string): string | null {
  if (value.trim() === "") return null;
  const number = Number(value);
  return Number.isNaN(number) || number < 0 ? "Enter a price like 499 or 499.50." : null;
}

/** The least a batch started by hand may cost per unit - the server refuses less. */
export const MIN_BATCH_UNIT_COST = 1;

/** Cost per unit for a new batch of stock: required, at least ₹1, at most 2 decimal places. */
export function unitCostProblem(value: string): string | null {
  if (value.trim() === "") return "Enter the cost per unit, at least ₹1.";
  const number = Number(value);
  if (Number.isNaN(number)) return "Enter a price like 499 or 499.50.";
  if (number < MIN_BATCH_UNIT_COST) return "The cost per unit must be at least ₹1.";
  if (Number(number.toFixed(2)) !== number) return "Use at most 2 decimal places, like 49.50.";
  return null;
}

export function toPrice(value: string): number {
  return value.trim() === "" ? 0 : Number(value);
}
