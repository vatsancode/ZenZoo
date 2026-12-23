"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Button,
  Card,
  Chips,
  IconButton,
  Input,
  Select,
  Switch,
  textStyle,
  useScreenSize,
} from "@zenzoo/ui-web";
import { useEffect, useState, type ReactNode } from "react";
import { useAccess } from "../../lib/access";
import { ON_ACCOUNT } from "../../lib/payment-options";
import type { TillPaymentOptions } from "../../lib/till";
import {
  cartTotals,
  saleProfit,
  type CartLine,
  type Customer,
  type DiscountType,
  type SalePayment,
} from "../sales/sales";
import { formatPrice } from "../../lib/stock-display";
import InfoTip from "../../components/InfoTip";
import { UnitToggle } from "./PosLines";
import ProfitBreakdown from "./ProfitBreakdown";
import QuickAddCustomer from "./QuickAddCustomer";
import { useSingleFlight } from "../../lib/useSingleFlight";

export interface CheckoutDetails {
  customerId?: string;
  customerName: string;
  /** Money taken now, one entry per way it was paid. Empty when credit or dues covered it all. */
  payments: SalePayment[];
  /** Left on the customer's account, to collect later. */
  dueAmount: number;
  /** Cash handed back to the customer across all cash payments. */
  changeGiven: number;
  billValue: string;
  billType: DiscountType;
  /** Store credit spent on this sale. */
  creditUsed: number;
}

interface PosCheckoutProps {
  lines: CartLine[];
  customers: Customer[];
  /** The active payment methods and this store's accounts - from the server, so real ids. */
  paymentOptions: TillPaymentOptions | null;
  /** Saves a customer added at the counter; resolves to them, or an error message. */
  onNewCustomer: (name: string, phone: string) => Promise<Customer | string>;
  /** Store credit a customer holds, in rupees. */
  creditBalanceOf: (customerId: string) => number;
  /** What a customer already owes on account, in rupees. */
  dueBalanceOf: (customerId: string) => number;
  /** Saves the sale; resolves to an error message to show, or null when it went through. */
  onComplete: (details: CheckoutDetails) => Promise<string | null>;
  /**
   * The bill discount, when it is set somewhere else (a bar under the cart). The Bill box is then
   * left out and the checkout is drawn plain, to sit inside a dialog instead of being a card.
   */
  bill?: { value: string; type: DiscountType };
}

const WALK_IN = "walk-in";

/** A payment as the cashier is filling it in. */
interface PayLine {
  method: string;
  accountId: string;
  /** What was typed; blank on the last line means "whatever is left". */
  amount: string;
  /** For cash: what the customer handed over. Blank means the exact amount. */
  tendered: string;
}

const blankLine = (): PayLine => ({ method: "", accountId: "", amount: "", tendered: "" });

const money = (value: number) => Math.round(value * 100) / 100;
const typed = (value: string) => (value.trim() === "" ? null : Number(value));

function Label({ children }: { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <div
      style={{
        ...textStyle("caption"),
        color: colors.inkMuted,
        textTransform: "uppercase",
        marginBottom: spacing[3],
      }}
    >
      {children}
    </div>
  );
}

/** The customer, the bill with its discount and total, and how it is paid: one way, or split. */
export default function PosCheckout({
  lines,
  customers,
  paymentOptions,
  onNewCustomer,
  creditBalanceOf,
  dueBalanceOf,
  onComplete,
  bill,
}: PosCheckoutProps) {
  const { colors, radius, spacing } = useTheme();
  const canSell = useAccess().can("pos", "edit");
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isMobile = screen === "mobile";
  // dvh leaves out a phone or tablet browser's own bars, which 100vh would hide the button behind.
  const screenHeight = isDesktop ? "100vh" : "100dvh";
  const [customerId, setCustomerId] = useState(WALK_IN);
  // What was typed into "Add new customer" while the quick-add popup is open; null when closed.
  const [newCustomer, setNewCustomer] = useState<string | null>(null);
  const [ownBillValue, setBillValue] = useState("");
  const [ownBillType, setBillType] = useState<DiscountType>("amount");
  const billValue = bill?.value ?? ownBillValue;
  const billType = bill?.type ?? ownBillType;
  const [pay, setPay] = useState<PayLine[]>([blankLine()]);
  const [useCredit, setUseCredit] = useState(false);
  // Typed over the most that can be used; null means as much as possible.
  const [creditTyped, setCreditTyped] = useState<string | null>(null);
  const { busy: submitting, run: runComplete } = useSingleFlight();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const methods = paymentOptions?.methods ?? [];
  const accounts = paymentOptions?.accounts ?? [];
  // Each method lands in the account it is linked to in Settings, so the cashier never picks one.
  const defaultAccountFor = (code: string) =>
    methods.find((method) => method.code === code)?.accountId ?? "";

  const totals = cartTotals(lines, billValue, billType);
  const customer = customers.find((item) => item.id === customerId);
  const hasLines = lines.length > 0;

  // Store credit the customer holds, and how much of it this sale takes.
  const balance = customer ? creditBalanceOf(customer.id) : 0;
  const owes = customer ? dueBalanceOf(customer.id) : 0;
  const maxCredit = money(Math.min(balance, totals.total));
  const typedCredit = creditTyped === null ? maxCredit : Number(creditTyped);
  const creditUsed =
    useCredit && maxCredit > 0
      ? money(Math.max(0, Math.min(Number.isNaN(typedCredit) ? 0 : typedCredit, maxCredit)))
      : 0;
  const payNow = money(totals.total - creditUsed);
  const coveredByCredit = hasLines && creditUsed > 0 && payNow === 0;
  // A bill that comes to nothing (say a 100% discount) has no payment to choose or send.
  const freeBill = hasLines && totals.total === 0;
  const noPayment = freeBill || coveredByCredit;

  // What each line is for: a typed amount, or on the last line whatever is still left.
  const typedOthers = (index: number) =>
    pay.reduce((sum, line, i) => (i === index ? sum : sum + (typed(line.amount) ?? 0)), 0);
  const amountOf = (index: number): number => {
    const own = typed(pay[index]!.amount);
    if (own !== null) return Number.isNaN(own) ? 0 : own;
    return index === pay.length - 1 ? Math.max(money(payNow - typedOthers(index)), 0) : 0;
  };
  const amounts = pay.map((_, index) => amountOf(index));
  const covered = money(amounts.reduce((sum, value) => sum + value, 0));
  const remaining = money(payNow - covered);

  const onAccount = money(
    pay.reduce((sum, line, index) => (line.method === ON_ACCOUNT ? sum + amounts[index]! : sum), 0),
  );
  const changeGiven = money(
    pay.reduce((sum, line, index) => {
      const given = typed(line.tendered);
      return line.method === "CASH" && given !== null && given > amounts[index]!
        ? sum + (given - amounts[index]!)
        : sum;
    }, 0),
  );

  const methodChips = [
    ...methods.map((method) => ({
      value: method.code,
      label: method.code === "BANK_TRANSFER" ? "Bank" : method.name,
    })),
    ...(customer ? [{ value: ON_ACCOUNT, label: "Pay later" }] : []),
  ];
  const methodOptions = [
    ...methods.map((method) => ({ value: method.code, label: method.name })),
    ...(customer ? [{ value: ON_ACCOUNT, label: "Pay later (on account)" }] : []),
  ];

  // The first thing still wrong with the payment, in the order the panel reads.
  function problemWithPayment(): string | null {
    if (noPayment) return null;
    // One balance means owing and holding credit cancel out, so anything put on account would
    // quietly use the credit up. Make the cashier use it first so the bill says what happened.
    if (onAccount > 0 && money(balance - creditUsed) > 0) {
      return `${formatPrice(money(balance - creditUsed))} store credit is still available - use it before paying later.`;
    }
    for (let index = 0; index < pay.length; index += 1) {
      const line = pay[index]!;
      const which = pay.length > 1 ? ` for payment ${index + 1}` : "";
      if (line.method === "") return `Choose how the customer is paying${which}.`;
      if (amounts[index]! <= 0) return `Enter the amount${which}.`;
      if (line.method !== ON_ACCOUNT && line.accountId === "") {
        return `Choose the account the money goes into${which}.`;
      }
      const given = typed(line.tendered);
      if (line.method === "CASH" && given !== null && given < amounts[index]!) {
        return `The cash handed over is less than the amount${which}.`;
      }
    }
    if (remaining > 0) return `${formatPrice(remaining)} is still to be paid.`;
    if (remaining < 0) return `The payments are ${formatPrice(-remaining)} more than the bill.`;
    return null;
  }

  const unpriced = lines.find((line) => line.customPrice && line.unitPrice <= 0);
  const missing = !hasLines
    ? "Add an item to start the sale."
    : unpriced
      ? `Enter the price for ${unpriced.name}.`
      : !paymentOptions
        ? "Loading the payment options..."
        : methods.length === 0 || accounts.length === 0
          ? "Set up a payment method and an account in Settings first."
          : problemWithPayment();

  // Whatever the server said about the last attempt no longer applies once the payment is changed.
  // The cart's lines are left out on purpose: when the server says prices or stock moved, the till
  // refreshes the lines at the same moment it shows the message, and that must not wipe it.
  useEffect(() => {
    setSubmitError(null);
  }, [billValue, billType, pay, customerId, useCredit, creditTyped]);

  function pickCustomer(value: string) {
    setUseCredit(false);
    setCreditTyped(null);
    // "Pay later" only makes sense for a known customer, so a change of customer starts the payment over.
    setPay([blankLine()]);
    if (value === WALK_IN || customers.some((item) => item.id === value)) {
      setCustomerId(value);
    } else if (value.trim() !== "") {
      // Not in the list: the cashier typed a new customer - confirm name and phone first.
      setNewCustomer(value);
    }
  }

  function updateLine(index: number, patch: Partial<PayLine>) {
    setPay((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function chooseMethod(index: number, method: string) {
    updateLine(index, {
      method,
      accountId: method === ON_ACCOUNT ? "" : defaultAccountFor(method),
      tendered: "",
    });
  }

  function addLine() {
    // Fix the last line at what it covers now, so the new one picks up whatever is left.
    setPay((current) => [
      ...current.map((line, index) =>
        index === current.length - 1 ? { ...line, amount: String(amounts[index] ?? 0) } : line,
      ),
      blankLine(),
    ]);
  }

  function complete() {
    if (missing) return;
    const money_ = pay
      .map((line, index) => ({ line, amount: amounts[index]! }))
      .filter(({ line }) => line.method !== ON_ACCOUNT);
    return runComplete(async () => {
      setSubmitError(null);
      const failure = await onComplete({
        customerId: customer?.id,
        customerName: customer?.name ?? "Walk-in customer",
        payments: noPayment
          ? []
          : money_.map(({ line, amount }) => ({
              method: line.method,
              accountId: line.accountId,
              amount,
              tendered:
                line.method === "CASH" &&
                typed(line.tendered) !== null &&
                typed(line.tendered)! > amount
                  ? typed(line.tendered)!
                  : undefined,
            })),
        dueAmount: noPayment ? 0 : onAccount,
        changeGiven: noPayment ? 0 : changeGiven,
        billValue,
        billType,
        creditUsed,
      });
      if (failure) setSubmitError(failure);
    });
  }

  const row = (text: string, value: ReactNode, muted = true) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ ...textStyle("body"), color: muted ? colors.inkMuted : colors.ink }}>
        {text}
      </span>
      <span style={{ ...textStyle("data"), color: colors.ink }}>{value}</span>
    </div>
  );

  const takenNow = money(payNow - onAccount);

  const content = (
    <>
      <div>
        <Label>Customer</Label>
        <Select
          options={[
            { value: WALK_IN, label: "Walk-in customer" },
            ...customers.map((item) => ({
              value: item.id,
              label: item.phone ? `${item.name} · ${item.phone}` : item.name,
            })),
          ]}
          value={customerId}
          creatable={canSell}
          createLabel="Add new customer"
          aria-label="Customer"
          onChange={pickCustomer}
        />
        <QuickAddCustomer
          typed={newCustomer}
          onClose={() => setNewCustomer(null)}
          onSave={onNewCustomer}
          onAdded={(added) => {
            setNewCustomer(null);
            setCustomerId(added.id);
          }}
        />
        {owes > 0 ? (
          <div style={{ ...textStyle("footnote"), color: colors.warning, marginTop: spacing[2] }}>
            Already owes {formatPrice(owes)} on account
          </div>
        ) : null}
      </div>

      {bill && totals.tax > 0 ? (
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
          {totals.addedTax > 0
            ? `CGST ${formatPrice(totals.addedTax / 2)} + SGST ${formatPrice(totals.addedTax / 2)} added. `
            : ""}
          {totals.includedTax > 0
            ? `Includes ${formatPrice(totals.includedTax)} GST already in prices.`
            : ""}
        </div>
      ) : null}

      {bill ? (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ ...textStyle("bodyMedium"), color: colors.ink }}>Total</span>
          <span style={{ ...textStyle("title2"), color: colors.ink }}>
            {formatPrice(totals.total)}
          </span>
        </div>
      ) : (
        /* The bill: what it adds up to, the discount on all of it, and the total to take. */
        <div>
          <Label>Bill</Label>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: spacing[4],
              padding: isDesktop ? spacing[5] : spacing[4],
              backgroundColor: colors.surfaceSunken,
              borderRadius: radius.lg,
            }}
          >
            {row("Subtotal", formatPrice(totals.subtotal))}
            {totals.lineDiscounts > 0
              ? row("Item discounts", `- ${formatPrice(totals.lineDiscounts)}`)
              : null}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing[3],
                flexWrap: isDesktop ? undefined : "wrap",
              }}
            >
              <label
                htmlFor="bill-discount"
                style={{ ...textStyle("body"), color: colors.inkMuted }}
              >
                Bill discount
              </label>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: spacing[2],
                  marginLeft: isDesktop ? undefined : "auto",
                }}
              >
                {totals.billDiscount > 0 ? (
                  <span style={{ ...textStyle("footnote"), color: colors.success }}>
                    - {formatPrice(totals.billDiscount)}
                  </span>
                ) : null}
                <div style={{ width: 80 }}>
                  <Input
                    id="bill-discount"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    aria-label="Discount on the whole bill"
                    value={billValue}
                    disabled={!hasLines}
                    style={{ height: 36, borderColor: colors.border, textAlign: "right" }}
                    onChange={(event) => {
                      if (/^\d*\.?\d*$/.test(event.target.value)) setBillValue(event.target.value);
                    }}
                  />
                </div>
                <UnitToggle type={billType} onChange={setBillType} />
              </div>
            </div>

            {totals.addedTax > 0 ? (
              <>
                {row("CGST", formatPrice(totals.addedTax / 2))}
                {row("SGST", formatPrice(totals.addedTax / 2))}
              </>
            ) : null}

            <hr
              style={{
                width: "100%",
                height: 0,
                margin: 0,
                border: "none",
                borderTop: `1px solid ${colors.border}`,
              }}
            />
            <div
              style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}
            >
              <span
                style={{
                  ...textStyle("bodyMedium"),
                  color: colors.ink,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: spacing[2],
                }}
              >
                Total
                {hasLines ? (
                  <InfoTip label="Profit on this sale" mode="click" width={260}>
                    <ProfitBreakdown
                      title="Profit on this sale"
                      profit={saleProfit(lines, billValue, billType)}
                      note="After every discount, including the bill discount."
                    />
                  </InfoTip>
                ) : null}
              </span>
              <span style={{ ...textStyle("title1"), color: colors.ink }}>
                {formatPrice(totals.total)}
              </span>
            </div>
            {totals.includedTax > 0 ? (
              <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                Includes {formatPrice(totals.includedTax)} GST already in prices
              </div>
            ) : null}
            {creditUsed > 0 ? (
              <>
                {row("Store credit", `- ${formatPrice(creditUsed)}`)}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                  }}
                >
                  <span style={{ ...textStyle("bodyMedium"), color: colors.ink }}>To pay now</span>
                  <span style={{ ...textStyle("title2"), color: colors.ink }}>
                    {formatPrice(payNow)}
                  </span>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Only shown when this customer holds store credit, and there is something to pay. */}
      {balance > 0 && hasLines ? (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing[4],
            }}
          >
            <label htmlFor="use-credit" style={{ ...textStyle("body"), color: colors.ink }}>
              Use store credit
              <span style={{ ...textStyle("footnote"), color: colors.success, display: "block" }}>
                {formatPrice(balance)} available
              </span>
            </label>
            <Switch id="use-credit" checked={useCredit} onChange={setUseCredit} />
          </div>
          {useCredit ? (
            <div style={{ display: "flex", alignItems: "center", gap: spacing[3] }}>
              <div style={{ width: 140 }}>
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label="Store credit to use"
                  value={creditTyped ?? String(maxCredit)}
                  onChange={(event) => {
                    if (/^\d*\.?\d*$/.test(event.target.value)) setCreditTyped(event.target.value);
                  }}
                />
              </div>
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                Up to {formatPrice(maxCredit)} on this bill
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {noPayment ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          {freeBill ? "Nothing to pay." : "Paid in full with store credit. No money to take."}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
          <Label>{pay.length > 1 ? "Payments" : "Payment"}</Label>

          {pay.map((line, index) => {
            const amount = amounts[index]!;
            const isCash = line.method === "CASH";
            const given = typed(line.tendered);
            const change = isCash && given !== null && given > amount ? money(given - amount) : 0;
            return (
              <div
                key={index}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: spacing[3],
                  padding: pay.length > 1 || line.method !== "" ? spacing[4] : 0,
                  borderRadius: radius.lg,
                  backgroundColor:
                    pay.length > 1 || line.method !== "" ? colors.surfaceSunken : "transparent",
                }}
              >
                {line.method === "" ? (
                  <>
                    <Chips
                      aria-label={`Payment ${index + 1} method`}
                      options={methodChips}
                      value=""
                      columns={3}
                      onChange={(next) => chooseMethod(index, next)}
                    />
                    {!customer ? (
                      <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                        To pay later, choose a customer above first.
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: spacing[2] }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Select
                          options={methodOptions}
                          value={line.method}
                          searchable={false}
                          aria-label={`Payment ${index + 1} method`}
                          onChange={(next) => chooseMethod(index, next)}
                        />
                      </div>
                      <div style={{ width: 112 }}>
                        <Input
                          inputMode="decimal"
                          autoComplete="off"
                          aria-label={`Payment ${index + 1} amount`}
                          placeholder="0.00"
                          value={line.amount === "" ? String(amount || "") : line.amount}
                          style={{ borderColor: colors.border, textAlign: "right" }}
                          onChange={(event) => {
                            if (/^\d*\.?\d*$/.test(event.target.value)) {
                              updateLine(index, { amount: event.target.value });
                            }
                          }}
                        />
                      </div>
                      {pay.length > 1 ? (
                        <IconButton
                          icon="close"
                          label={`Remove payment ${index + 1}`}
                          onClick={() => setPay((current) => current.filter((_, i) => i !== index))}
                        />
                      ) : null}
                    </div>

                    {line.method === ON_ACCOUNT ? (
                      <div style={{ ...textStyle("footnote"), color: colors.warning }}>
                        {formatPrice(amount)} goes on {customer?.name ?? "the customer"}&apos;s
                        account, to collect later.
                      </div>
                    ) : (
                      <Select
                        options={accounts.map((account) => ({
                          value: account.id,
                          label: account.name,
                        }))}
                        value={line.accountId}
                        placeholder="Received into"
                        searchable={false}
                        disabled
                        aria-label={`Payment ${index + 1} goes into this account`}
                        onChange={() => undefined}
                      />
                    )}

                    {isCash ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: spacing[3],
                        }}
                      >
                        <label
                          htmlFor={`tendered-${index}`}
                          style={{ ...textStyle("body"), color: colors.inkMuted }}
                        >
                          Cash received
                        </label>
                        <div style={{ width: 112 }}>
                          <Input
                            id={`tendered-${index}`}
                            inputMode="decimal"
                            autoComplete="off"
                            placeholder={String(amount || "")}
                            value={line.tendered}
                            aria-invalid={given !== null && given < amount ? true : undefined}
                            style={{ borderColor: colors.border, textAlign: "right" }}
                            onChange={(event) => {
                              if (/^\d*\.?\d*$/.test(event.target.value)) {
                                updateLine(index, { tendered: event.target.value });
                              }
                            }}
                          />
                        </div>
                      </div>
                    ) : null}
                    {isCash && change > 0 ? (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                        }}
                      >
                        <span style={{ ...textStyle("bodyMedium"), color: colors.ink }}>
                          Change to give back
                        </span>
                        <span style={{ ...textStyle("title3"), color: colors.success }}>
                          {formatPrice(change)}
                        </span>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            );
          })}

          {pay[pay.length - 1]!.method !== "" ? (
            <button
              type="button"
              onClick={addLine}
              style={{
                ...textStyle("callout"),
                height: 40,
                border: `1px dashed ${colors.border}`,
                borderRadius: radius.full,
                background: "transparent",
                color: colors.inkMuted,
                cursor: "pointer",
              }}
            >
              {remaining > 0
                ? `+ Add another payment · ${formatPrice(remaining)} left`
                : "+ Split payment"}
            </button>
          ) : null}
        </div>
      )}
    </>
  );

  // Kept apart from the fields above, so it stays on screen while they scroll.
  const footer = (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[3], flexShrink: 0 }}>
      <Button
        type="button"
        variant="primary"
        disabled={missing !== null || submitting || !canSell}
        onClick={() => void complete()}
      >
        {submitting
          ? "Saving the sale..."
          : coveredByCredit
            ? "Complete sale · paid by store credit"
            : !noPayment && onAccount > 0 && takenNow === 0
              ? `Complete sale · ${formatPrice(onAccount)} on account`
              : `Complete sale · ${formatPrice(payNow)}`}
      </Button>
      <div
        style={{
          ...textStyle("footnote"),
          color: colors.inkMuted,
          textAlign: "center",
          minHeight: 18,
        }}
      >
        {!canSell ? (
          "Your role can look at the till but not complete sales."
        ) : submitError ? (
          <span role="alert" style={{ color: colors.danger }}>
            {submitError}
          </span>
        ) : missing && hasLines ? (
          missing
        ) : !noPayment && onAccount > 0 && takenNow > 0 ? (
          `${formatPrice(takenNow)} now, ${formatPrice(onAccount)} on account`
        ) : (
          ""
        )}
      </div>
    </div>
  );

  // The panel never grows past the screen: the fields scroll and the button stays at the bottom.
  const scrollArea = {
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    overflowY: "auto",
  } as const;

  // On a phone the page itself scrolls, and the button rests along the bottom of the screen.
  if (isMobile && !bill) {
    return (
      <>
        <Card
          style={{
            display: "flex",
            flexDirection: "column",
            gap: spacing[6],
            padding: spacing[4],
          }}
        >
          {content}
        </Card>
        <div
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 5,
            margin: "0 calc(-1 * var(--page-padding)) calc(-1 * var(--page-padding))",
            padding: `${spacing[3]}px var(--page-padding)`,
            borderTop: `1px solid ${colors.border}`,
            backgroundColor: colors.surfaceRaised,
          }}
        >
          {footer}
        </div>
      </>
    );
  }

  return bill ? (
    // In the popup: the screen less the popup's padding and heading.
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: spacing[6],
        maxHeight: `calc(${screenHeight} - ${spacing[8] * 4 + 64}px)`,
      }}
    >
      <div style={{ ...scrollArea, gap: spacing[6], padding: spacing[1] }}>{content}</div>
      {footer}
    </div>
  ) : (
    <Card
      style={{
        display: "flex",
        flexDirection: "column",
        padding: 0,
        position: "sticky",
        top: spacing[6],
        // The screen less the page's padding and heading, so the button shows before any scrolling.
        maxHeight: `calc(${screenHeight} - ${spacing[10] * 2 + spacing[6] + 40}px)`,
      }}
    >
      <div style={{ ...scrollArea, gap: spacing[8], padding: spacing[6] }}>{content}</div>
      <div
        style={{
          flexShrink: 0,
          padding: `${spacing[5]}px ${spacing[6]}px`,
          borderTop: `1px solid ${colors.border}`,
        }}
      >
        {footer}
      </div>
    </Card>
  );
}
