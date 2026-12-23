import { AsyncLocalStorage } from "node:async_hooks";

/** Set for a request whose sender has confirmed that an account may go below zero. */
export const negativeBalanceAllowed = new AsyncLocalStorage<boolean>();

/** The admin web app matches this exact text to ask for that confirmation (lib/apiFetch.ts). */
export const NEGATIVE_BALANCE_MESSAGE = "This will take the account below ₹0.";
