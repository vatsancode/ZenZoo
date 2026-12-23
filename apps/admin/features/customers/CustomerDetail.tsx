"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Card,
  Notice,
  Pagination,
  Table,
  Tabs,
  textStyle,
  useScreenSize,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useNavigate } from "../../lib/useNavigate";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSingleFlight } from "../../lib/useSingleFlight";
import DetailPageLoading from "../../components/DetailPageLoading";
import { useAccess } from "../../lib/access";
import { paymentMethodLabel } from "../../lib/payment-options";
import {
  dueEntries,
  SALE_STATUS_LABEL,
  salePaymentLabel,
  saleRefundTotal,
  saleStatus,
  type DueCollection,
  type Sale,
} from "../sales/sales";
import {
  creditOf,
  editCustomer,
  getCustomer,
  listCollections,
  listCustomerPaymentOptions,
  listCustomers,
  getCustomerSalesInsights,
  listCustomerSalesPage,
  type CustomerSalesInsights,
  type CustomerSalesPage,
  owesOf,
  receivePayment,
  setCustomerArchived,
  type Customer,
} from "../../lib/customers";
import type { TillPaymentOptions } from "../../lib/till";
import { formatDate, formatPrice } from "../../lib/stock-display";
import CustomerDues from "./CustomerDues";
import RecordPaymentModal from "./RecordPaymentModal";
import CustomerStatement from "./CustomerStatement";
import CustomerSheet from "./CustomerSheet";
import PageHeader from "../../components/PageHeader";
import StatTile, { StatRow } from "../../components/StatTile";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "history", label: "Purchase history" },
  { id: "statement", label: "Account statement" },
];

function CardTitle({ children, hint }: { children: ReactNode; hint?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <div style={{ marginBottom: spacing[5] }}>
      <div style={{ ...textStyle("headline"), color: colors.ink }}>{children}</div>
      {hint ? (
        <div style={{ ...textStyle("footnote"), color: colors.inkMuted, marginTop: spacing[1] }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}

const NO_PREFERENCES: CustomerSalesInsights["preferences"] = {
  categories: [],
  items: [],
  methods: [],
  discountPercent: 0,
};

/** One customer: who they are, their store credit, what they like to buy, and everything they have bought. */
export default function CustomerDetail({ customerId }: { customerId: string }) {
  const { colors, radius, spacing } = useTheme();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isMobile = screen === "mobile";
  const router = useNavigate();
  const { can } = useAccess();
  // undefined while loading, null when there is no such customer.
  const [customer, setCustomer] = useState<Customer | null | undefined>(undefined);
  // Worked out on the server over every sale; null until it arrives.
  const [insights, setInsights] = useState<CustomerSalesInsights | null>(null);
  // One page of the purchase history at a time.
  const [history, setHistory] = useState<CustomerSalesPage | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [collections, setCollections] = useState<DueCollection[]>([]);
  const [tab, setTab] = useState("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [everyone, setEveryone] = useState<Customer[]>([]);
  const [archiving, setArchiving] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentOptions, setPaymentOptions] = useState<TillPaymentOptions | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loadFailed, setLoadFailed] = useState(false);
  // Bumped when something changes the customer's account, so the statement tab loads it again.
  const [statementVersion, setStatementVersion] = useState(0);
  const { busy: loading, run: runLoad } = useSingleFlight();

  const loadCustomer = useCallback(
    () =>
      runLoad(async () => {
        setLoadFailed(false);
        try {
          setCustomer(await getCustomer(customerId));
        } catch {
          setLoadFailed(true);
        }
      }),
    [runLoad, customerId],
  );

  useEffect(() => {
    void loadCustomer();
    // Only to point at whoever holds a phone number that's already taken, so failing is fine.
    listCustomers(true)
      .then(setEveryone)
      .catch(() => setEveryone([]));
    setInsights(null);
    getCustomerSalesInsights(customerId)
      .then(setInsights)
      .catch(() => setInsights(null));
    listCollections(customerId)
      .then(setCollections)
      .catch(() => setCollections([]));
    // Only needed to take a payment, which needs customers:edit - fine to be missing otherwise.
    listCustomerPaymentOptions()
      .then(setPaymentOptions)
      .catch(() => setPaymentOptions(null));
  }, [customerId, loadCustomer]);

  // Asking for a newer page while one is loading: only the newest answer is kept.
  useEffect(() => {
    let current = true;
    listCustomerSalesPage(customerId, page, pageSize)
      .then((next) => {
        if (!current) return;
        setHistory(next);
        setHistoryError(null);
        // The server sends the last real page when asked past the end; follow it.
        if (next.page !== page) setPage(next.page);
      })
      .catch((reason: unknown) => {
        if (current)
          setHistoryError(reason instanceof Error ? reason.message : "Couldn't load purchases.");
      });
    return () => {
      current = false;
    };
  }, [customerId, page, pageSize]);

  const entries = useMemo(() => insights?.credit ?? [], [insights]);
  const dues = useMemo(
    () =>
      dueEntries(
        insights?.owed ?? [],
        collections.filter((item) => item.customerId === customerId),
      ),
    [insights, collections, customerId],
  );
  const preferences = insights?.preferences ?? NO_PREFERENCES;
  const saleCount = insights?.count ?? 0;
  const lastPurchase = insights?.lastPurchase ?? null;

  if (customer === undefined) {
    return (
      <DetailPageLoading
        backHref="/customers"
        backLabel="Back to customers"
        failed={loadFailed}
        failedTitle="Customer"
        failedMessage="Couldn't load this customer."
        onRetry={() => void loadCustomer()}
        retrying={loading}
      />
    );
  }

  if (customer === null) {
    return (
      <>
        <PageHeader
          title="Customer not found"
          backHref="/customers"
          backLabel="Back to customers"
        />
        <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>
          This customer doesn&apos;t exist, or you don&apos;t have access to customers.
        </div>
      </>
    );
  }

  // What they spent, from the server's own total - not added up from the sales listed here.
  const spent = Number(customer.spent);
  // What they owe, or the store credit they hold, comes from the server's ledger total.
  const balance = creditOf(customer);
  const owed = owesOf(customer);
  const issued = entries
    .filter((entry) => entry.amount > 0)
    .reduce((sum, entry) => sum + entry.amount, 0);
  const spentCredit = entries
    .filter((entry) => entry.amount < 0)
    .reduce((sum, entry) => sum - entry.amount, 0);
  const average = customer.purchases > 0 ? Math.round(spent / customer.purchases) : 0;
  const visible = history?.items ?? [];

  const historyColumns: TableColumn<Sale>[] = [
    {
      key: "number",
      header: "Invoice",
      width: "14%",
      phone: "title",
      render: (sale) => (
        <span
          style={{
            ...textStyle("dataSmall"),
            color: colors.inkMuted,
            whiteSpace: isDesktop ? undefined : "nowrap",
          }}
        >
          {sale.number}
          {screen === "tablet" ? (
            <span style={{ ...textStyle("footnote"), display: "block" }}>
              {formatDate(sale.date)}
            </span>
          ) : null}
        </span>
      ),
    },
    { key: "date", header: "Date", phone: "subtitle", render: (sale) => formatDate(sale.date) },
    {
      key: "items",
      header: "Items",
      width: "30%",
      render: (sale) => {
        const units = sale.lines.reduce((sum, line) => sum + line.quantity, 0);
        return (
          <span>
            {units} {units === 1 ? "item" : "items"}
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
              {sale.lines.map((line) => line.name).join(", ")}
            </span>
          </span>
        );
      },
    },
    {
      key: "payment",
      header: "Payment",
      render: (sale) => salePaymentLabel(sale),
    },
    {
      key: "status",
      header: "Status",
      render: (sale) => {
        const status = saleStatus(sale);
        return (
          <span style={isDesktop ? undefined : { whiteSpace: "nowrap" }}>
            <Badge tone={status === "completed" ? "success" : "warning"}>
              {SALE_STATUS_LABEL[status]}
            </Badge>
          </span>
        );
      },
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      phone: "aside",
      render: (sale) => (
        <span>
          <span style={textStyle("data")}>{formatPrice(sale.total)}</span>
          {saleRefundTotal(sale) > 0 ? (
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
              {formatPrice(saleRefundTotal(sale))} returned
            </span>
          ) : null}
        </span>
      ),
    },
  ];

  // A thin bar whose width is the share, so the favourites read at a glance.
  const bar = (share: number) => (
    <div
      aria-hidden="true"
      style={{
        height: 6,
        marginTop: spacing[2],
        borderRadius: radius.full,
        backgroundColor: colors.surfaceSunken,
        overflow: "hidden",
      }}
    >
      <div style={{ width: `${share}%`, height: "100%", backgroundColor: colors.accent }} />
    </div>
  );

  async function toggleArchived() {
    if (!customer) return;
    setArchiving(true);
    const archive = customer.status === "active";
    const result = await setCustomerArchived(customer.id, archive);
    setArchiving(false);
    if (typeof result === "string") {
      setNotice(result);
      return;
    }
    setCustomer(result);
    setNotice(
      archive
        ? `${result.name} archived. They no longer appear at the till; restore them any time.`
        : `${result.name} restored.`,
    );
  }

  // On a phone the buttons share the row between them.
  const phoneButton = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;

  const nothingYet = (text: string) => (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted }}>{text}</div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title={customer.name}
        subtitle={
          [customer.phone, customer.email].filter(Boolean).join(" · ") || "No contact details"
        }
        backHref="/customers"
        backLabel="Back to customers"
        actionBelow
        action={
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: isDesktop ? undefined : "wrap",
              gap: spacing[3],
            }}
          >
            {customer.status === "archived" ? <Badge tone="neutral">Archived</Badge> : null}
            {owed > 0 ? <Badge tone="warning">{formatPrice(owed)} due</Badge> : null}
            {balance > 0 ? <Badge tone="success">{formatPrice(balance)} store credit</Badge> : null}
            {can("customers", "edit") ? (
              <Button
                type="button"
                variant="primary"
                onClick={() => setPaymentOpen(true)}
                style={phoneButton}
              >
                Record payment
              </Button>
            ) : null}
            {can("customers", "edit") ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditOpen(true)}
                style={{
                  backgroundColor: "transparent",
                  border: `1px solid ${colors.border}`,
                  ...phoneButton,
                }}
              >
                Edit customer
              </Button>
            ) : null}
            {can("customers", "delete") ? (
              <Button
                type="button"
                variant="secondary"
                disabled={archiving}
                onClick={() => void toggleArchived()}
                style={{
                  backgroundColor: "transparent",
                  border: `1px solid ${colors.border}`,
                  ...phoneButton,
                }}
              >
                {customer.status === "archived" ? "Restore" : "Archive"}
              </Button>
            ) : null}
          </div>
        }
      />

      {notice ? <Notice>{notice}</Notice> : null}

      <Tabs aria-label="Customer sections" tabs={TABS} value={tab} onChange={setTab} />

      <div
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}
      >
        {tab === "overview" ? (
          <>
            <StatRow>
              <StatTile
                label="Total spent"
                value={formatPrice(spent)}
                hint={customer.purchases > 0 ? "After returns" : "No purchases yet"}
              />
              <StatTile
                label="Purchases"
                value={String(customer.purchases)}
                hint={lastPurchase ? `Last on ${formatDate(lastPurchase)}` : "-"}
              />
              <StatTile
                label="Average bill"
                value={customer.purchases > 0 ? formatPrice(average) : "-"}
                hint={
                  preferences.discountPercent > 0
                    ? `${preferences.discountPercent}% usually off`
                    : "Rarely discounted"
                }
              />
              <StatTile
                label="Store credit"
                value={formatPrice(balance)}
                hint={balance > 0 ? "Available to spend at the till" : "No credit"}
              />
              <StatTile
                label="Owes you"
                value={formatPrice(owed)}
                hint={owed > 0 ? "Left on account" : "Nothing due"}
              />
            </StatRow>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: isDesktop
                  ? "minmax(280px, 1fr) minmax(320px, 2fr)"
                  : "repeat(auto-fit, minmax(min(400px, 100%), 1fr))",
                gap: spacing[6],
                alignItems: "stretch",
              }}
            >
              <Card style={{ display: "flex", flexDirection: "column" }}>
                <CardTitle>Details</CardTitle>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    justifyContent: "space-between",
                  }}
                >
                  {[
                    { label: "Phone", value: customer.phone ?? "-" },
                    { label: "Email", value: customer.email ?? "-" },
                    { label: "Address", value: customer.address ?? "-" },
                    { label: "Notes", value: customer.notes ?? "-" },
                    {
                      label: "Customer since",
                      value: formatDate(customer.since),
                    },
                    {
                      label: "Last purchase",
                      value: lastPurchase ? formatDate(lastPurchase) : "-",
                    },
                  ].map((row, index) => (
                    <div
                      key={row.label}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: spacing[4],
                        flex: 1,
                        minHeight: 52,
                        paddingBlock: isDesktop ? undefined : spacing[2],
                        borderTop: index === 0 ? `1px solid ${colors.border}` : "none",
                        borderBottom: `1px solid ${colors.border}`,
                      }}
                    >
                      <span style={{ ...textStyle("body"), color: colors.inkMuted }}>
                        {row.label}
                      </span>
                      <span
                        style={{
                          ...textStyle("body"),
                          color: colors.ink,
                          textAlign: "right",
                          ...(isDesktop ? null : { minWidth: 0, overflowWrap: "anywhere" }),
                        }}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card style={{ display: "flex", flexDirection: "column" }}>
                <CardTitle hint="Credit from returns, less what has been spent.">
                  Store credit
                </CardTitle>

                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    justifyContent: "space-between",
                    gap: spacing[6],
                    flexWrap: "wrap",
                    paddingBottom: spacing[6],
                  }}
                >
                  <div>
                    <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>BALANCE</div>
                    <div
                      style={{
                        ...textStyle("display"),
                        color: balance > 0 ? colors.success : colors.ink,
                        marginTop: spacing[1],
                      }}
                    >
                      {formatPrice(balance)}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: spacing[8] }}>
                    {[
                      { label: "ISSUED", value: issued },
                      { label: "SPENT", value: spentCredit },
                    ].map((fact) => (
                      <div key={fact.label}>
                        <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>
                          {fact.label}
                        </div>
                        <div
                          style={{
                            ...textStyle("title3"),
                            color: colors.ink,
                            marginTop: spacing[1],
                          }}
                        >
                          {formatPrice(fact.value)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {entries.length === 0 ? (
                  nothingYet("No store credit has been issued to this customer.")
                ) : (
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {entries.map((entry, index) => (
                      <div
                        key={`${entry.kind}-${entry.reference}`}
                        style={{
                          display: "grid",
                          gridTemplateColumns: isMobile
                            ? "minmax(0, 1fr) auto"
                            : "96px minmax(0, 1fr) auto",
                          columnGap: spacing[4],
                          ...(isMobile ? { rowGap: spacing[1], paddingBlock: spacing[3] } : null),
                          alignItems: "center",
                          minHeight: 60,
                          borderTop: index === 0 ? `1px solid ${colors.border}` : "none",
                          borderBottom: `1px solid ${colors.border}`,
                        }}
                      >
                        <span
                          style={{
                            ...textStyle("dataSmall"),
                            color: colors.inkMuted,
                            gridColumn: isMobile ? "1 / -1" : undefined,
                          }}
                        >
                          {formatDate(entry.date)}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ ...textStyle("body"), color: colors.ink }}>
                            {entry.kind === "issued"
                              ? `Credit for return ${entry.reference}`
                              : `Used on sale ${entry.reference}`}
                          </div>
                          <div style={{ ...textStyle("footnote"), color: colors.inkMuted }}>
                            {entry.detail}
                          </div>
                        </div>
                        <span
                          style={{
                            ...textStyle("data"),
                            color: entry.amount > 0 ? colors.success : colors.warning,
                          }}
                        >
                          {entry.amount > 0 ? "+" : "-"} {formatPrice(Math.abs(entry.amount))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {dues.length > 0 || owed > 0 ? (
              <CustomerDues
                entries={dues}
                owed={owed}
                onRecord={can("customers", "edit") ? () => setPaymentOpen(true) : undefined}
              />
            ) : null}

            <Card>
              <CardTitle hint="Worked out from what they have bought, after returns.">
                Purchase preferences
              </CardTitle>
              {saleCount === 0 ? (
                nothingYet("Preferences appear once this customer has made a purchase.")
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))",
                    // Off desktop the groups can wrap, so space separates them instead of lines.
                    gap: isDesktop ? undefined : spacing[8],
                    alignItems: "start",
                  }}
                >
                  {[
                    {
                      key: "categories",
                      title: "FAVOURITE CATEGORIES",
                      body: preferences.categories.map((category) => (
                        <div key={category.name}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: spacing[3],
                            }}
                          >
                            <span style={{ ...textStyle("body"), color: colors.ink }}>
                              {category.name}
                            </span>
                            <span style={{ ...textStyle("data"), color: colors.inkMuted }}>
                              {formatPrice(category.spend)} · {category.share}%
                            </span>
                          </div>
                          {bar(category.share)}
                        </div>
                      )),
                    },
                    {
                      key: "items",
                      title: "MOST BOUGHT",
                      body: preferences.items.map((item, index) => (
                        <div
                          key={item.name}
                          style={{ display: "flex", alignItems: "center", gap: spacing[3] }}
                        >
                          <span
                            style={{
                              ...textStyle("caption"),
                              width: 24,
                              height: 24,
                              flex: "none",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              borderRadius: radius.full,
                              backgroundColor: colors.surfaceSunken,
                              color: colors.inkMuted,
                            }}
                          >
                            {index + 1}
                          </span>
                          <span
                            style={{
                              ...textStyle("body"),
                              color: colors.ink,
                              flex: 1,
                              minWidth: 0,
                            }}
                          >
                            {item.name}
                          </span>
                          <span style={{ ...textStyle("data"), color: colors.inkMuted }}>
                            {item.units} {item.units === 1 ? "pc" : "pcs"}
                          </span>
                        </div>
                      )),
                    },
                    {
                      key: "methods",
                      title: "HOW THEY PAY",
                      body: preferences.methods.map((method) => (
                        <div key={method.code}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              gap: spacing[3],
                            }}
                          >
                            <span style={{ ...textStyle("body"), color: colors.ink }}>
                              {paymentMethodLabel(method.code)}
                            </span>
                            <span style={{ ...textStyle("data"), color: colors.inkMuted }}>
                              {method.count} of {saleCount} · {method.share}%
                            </span>
                          </div>
                          {bar(method.share)}
                        </div>
                      )),
                    },
                  ].map((column, index) => (
                    <div
                      key={column.key}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: spacing[5],
                        ...(isDesktop
                          ? {
                              padding: `0 ${spacing[6]}px`,
                              paddingLeft: index === 0 ? 0 : spacing[6],
                              borderLeft: index === 0 ? "none" : `1px solid ${colors.border}`,
                            }
                          : null),
                      }}
                    >
                      <div style={{ ...textStyle("caption"), color: colors.inkMuted }}>
                        {column.title}
                      </div>
                      {column.body}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        ) : tab === "statement" ? (
          <CustomerStatement customerId={customerId} refreshKey={statementVersion} />
        ) : (
          <Card
            style={
              isDesktop
                ? undefined
                : { padding: isMobile ? spacing[4] : `${spacing[5]}px ${spacing[3]}px` }
            }
          >
            <CardTitle>Purchase history</CardTitle>
            {history === null ? (
              nothingYet(historyError ?? "Loading purchases...")
            ) : history.total === 0 ? (
              nothingYet("This customer hasn't bought anything yet.")
            ) : (
              <>
                {/* On a phone the rows bring their own side space, so they reach the card's edges. */}
                <div
                  style={isMobile ? { margin: `-${spacing[4]}px -${spacing[4]}px 0` } : undefined}
                >
                  <Table
                    // On a tablet the date sits under the invoice number, so every column fits.
                    columns={
                      screen === "tablet"
                        ? historyColumns.filter((column) => column.key !== "date")
                        : historyColumns
                    }
                    rows={visible}
                    getRowKey={(sale) => sale.id}
                    // The sale itself is a Sales page, so only a role with Sales gets the link.
                    onRowClick={
                      can("sales", "view")
                        ? (sale) => router.push(`/sales/${encodeURIComponent(sale.id)}`)
                        : undefined
                    }
                  />
                </div>
                <Pagination
                  page={history.page}
                  pageSize={pageSize}
                  total={history.total}
                  onPageChange={setPage}
                  pageSizeOptions={[10, 25, 50]}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                />
              </>
            )}
          </Card>
        )}
      </div>

      <RecordPaymentModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        customerName={customer.name}
        owed={owed}
        options={paymentOptions}
        onSave={async (input) => {
          const result = await receivePayment(customerId, {
            amount: input.amount,
            paymentMethodId: input.methodId,
            paymentAccountId: input.accountId,
            note: input.note,
            keepExtraAsCredit: input.keepExtraAsCredit,
          });
          if (typeof result === "string") return result;
          // Their balance, the list of payments and the statement have all changed.
          getCustomer(customerId).then(setCustomer);
          listCollections(customerId)
            .then(setCollections)
            .catch(() => undefined);
          setStatementVersion((version) => version + 1);
          setPaymentOpen(false);
          setNotice(
            result.keptAsCredit > 0
              ? `Recorded ${formatPrice(input.amount)} received. ${formatPrice(result.keptAsCredit)} is kept as store credit.`
              : `Recorded ${formatPrice(input.amount)} received.`,
          );
          return null;
        }}
      />

      <CustomerSheet
        open={editOpen}
        customer={customer}
        existing={everyone}
        onClose={() => setEditOpen(false)}
        onOpenCustomer={(id) => {
          setEditOpen(false);
          router.push(`/customers/${encodeURIComponent(id)}`);
        }}
        onSubmit={async (input) => {
          const result = await editCustomer(customer.id, input);
          if (typeof result === "string") return result;
          setCustomer(result);
          setEditOpen(false);
          setNotice("Customer updated.");
          return null;
        }}
      />
    </div>
  );
}
