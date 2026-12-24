"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Chips,
  DatePicker,
  IconButton,
  Input,
  LoadError,
  Modal,
  Notice,
  Pagination,
  Select,
  Sheet,
  SkeletonTable,
  Table,
  Tabs,
  textStyle,
  useScreenSize,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { accountLabel, rememberPaymentNames } from "../../lib/payment-options";
import {
  lookupAccounts,
  lookupVendors,
  type AccountLookup,
  type VendorLookup,
} from "../../lib/lookups";
import { useAccess } from "../../lib/access";
import { addVendor } from "../vendors/vendors";
import {
  addExpense,
  deleteExpense,
  editExpense,
  isOverdue,
  getExpensesSummary,
  listExpensesPage,
  type ExpenseQuery,
  type ExpensesPage,
  type ExpensesSummary,
  payExpense,
  type Expense,
  type ExpenseInput,
  type ExpenseRow,
} from "./expenses";
import {
  listExpenseCategories,
  resolveExpenseCategories,
  type ExpenseCategory,
} from "./expenseCategories";
import { formatDate, formatPrice } from "../../lib/stock-display";
import { PAYMENT_LABELS, PAYMENT_TONES } from "../../lib/paymentStatus";
import { useNavigate } from "../../lib/useNavigate";
import { datePresets, isoDate } from "../../lib/date-ranges";
import ExpenseFilterSheet, { NO_EXPENSE_FILTERS, type ExpenseFilters } from "./ExpenseFilterSheet";
import FilterPills, { type FilterGroup } from "../../components/FilterPills";
import FormField from "../../components/FormField";
import StatTile, { StatRow } from "../../components/StatTile";
import { useSingleFlight } from "../../lib/useSingleFlight";
import { cleanName } from "../../lib/text";

/** A line as typed: the amount stays a string until the bill is saved. */
interface LineRow {
  description: string;
  amount: string;
}

const blankLine = (): LineRow => ({ description: "", amount: "" });

const accountName = (id: string | undefined) => (id ? accountLabel(id) : "-");

type StatusTab = "all" | "pending" | "paid";

const STATUS_TABS: { id: StatusTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "To pay" },
  { id: "paid", label: "Paid" },
];

// Columns of a line in the form: description, amount, remove. The category is the bill's.
const LINE_COLUMNS = "minmax(0, 1fr) 160px 32px";
// On a phone: the description and remove on one line, the amount on the next.
const PHONE_LINE_COLUMNS = "minmax(0, 1fr) 36px";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const categoryText = (expense: Expense) => expense.category;

const PAGE_SIZES = [10, 25, 50];
// Asked for when a category in the address no longer exists: matches no bill.
const NO_SUCH_CATEGORY = "00000000-0000-0000-0000-000000000000";

/** The page opens on this year so far: a wide view, and Filters narrows it. */
function thisYear(): { from: string; to: string } {
  const today = isoDate(new Date());
  return { from: `${today.slice(0, 4)}-01-01`, to: today };
}

interface ListState {
  query: string;
  tab: StatusTab;
  filters: ExpenseFilters;
  page: number;
  pageSize: number;
}

/**
 * The search, tab, filters and page from the address, so Back returns to where you were. With no
 * dates in it the page opens on this year; "dates=all" means every date.
 */
function readListState(params: URLSearchParams): ListState {
  const day = (key: string) => {
    const value = params.get(key) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  };
  const dated = params.has("from") || params.has("to");
  const dates =
    params.get("dates") === "all"
      ? { from: "", to: "" }
      : dated
        ? { from: day("from"), to: day("to") }
        : thisYear();
  const status = params.get("status");
  const type = params.get("type");
  const page = Number(params.get("page"));
  const size = Number(params.get("size"));
  return {
    query: params.get("q") ?? "",
    tab: status === "pending" || status === "paid" ? status : "all",
    filters: {
      ...NO_EXPENSE_FILTERS,
      ...dates,
      type: type === "bill" || type === "purchase" ? type : "",
      categories: params.getAll("category").filter(Boolean),
      accounts: (params.get("accounts") ?? "").split(",").filter(Boolean),
    },
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PAGE_SIZES.includes(size) ? size : 10,
  };
}

function writeListState(state: ListState): void {
  const params = new URLSearchParams();
  const year = thisYear();
  if (state.query) params.set("q", state.query);
  if (state.tab !== "all") params.set("status", state.tab);
  if (!state.filters.from && !state.filters.to) params.set("dates", "all");
  else if (state.filters.from !== year.from || state.filters.to !== year.to) {
    if (state.filters.from) params.set("from", state.filters.from);
    if (state.filters.to) params.set("to", state.filters.to);
  }
  if (state.filters.type) params.set("type", state.filters.type);
  for (const name of state.filters.categories) params.append("category", name);
  if (state.filters.accounts.length) params.set("accounts", state.filters.accounts.join(","));
  if (state.page > 1) params.set("page", String(state.page));
  if (state.pageSize !== 10) params.set("size", String(state.pageSize));
  const search = params.toString();
  const next = `${window.location.pathname}${search ? `?${search}` : ""}`;
  if (next !== `${window.location.pathname}${window.location.search}`)
    window.history.replaceState(window.history.state, "", next);
}

/**
 * The money going out: bills, each under its one category with the items it covered, and the stock
 * purchases beside them. A purchase is only shown here; clicking it opens it in Purchases.
 */
export default function ExpensesTable() {
  const { colors, radius, spacing } = useTheme();
  const screen = useScreenSize();
  const isDesktop = screen === "desktop";
  const isTablet = screen === "tablet";
  const isMobile = screen === "mobile";
  // On a phone the buttons share the row between them.
  const phoneButton = isMobile ? { flex: "1 1 auto", paddingInline: spacing[3] } : undefined;
  // The search, tab, filters and page live in the address too (see readListState).
  const searchParams = useSearchParams();
  const [initial] = useState(() => readListState(new URLSearchParams(searchParams.toString())));
  // null until the first answer; then the page on screen and the tiles over every matching bill.
  const [result, setResult] = useState<ExpensesPage | null>(null);
  const [summary, setSummary] = useState<ExpensesSummary | null>(null);
  const [listError, setListError] = useState(false);
  // Bumped after a save, so the page and tiles are asked for again.
  const [refreshKey, setRefreshKey] = useState(0);
  // null until loaded: the category filter waits for it, to turn names into ids.
  const [categoryList, setCategoryList] = useState<ExpenseCategory[] | null>(null);
  const categories = useMemo(() => (categoryList ?? []).map((item) => item.name), [categoryList]);
  const router = useNavigate();
  const { can } = useAccess();
  // The server leaves purchases out for a role that can't see them.
  const seesPurchases = can("purchases", "view");
  const canAddVendor = can("vendors", "edit");
  const canEdit = can("expenses", "edit");
  const canDelete = can("expenses", "delete");
  const [vendors, setVendors] = useState<VendorLookup[]>([]);
  const [accounts, setAccounts] = useState<AccountLookup[]>([]);
  const [tab, setTab] = useState<StatusTab>(initial.tab);
  const [query, setQuery] = useState(initial.query);
  // The search sent to the server: typing waits a moment so every keystroke isn't a request.
  const [search, setSearch] = useState(initial.query.trim());
  // Starts on this year (or what the address says); Filters changes it.
  const [filters, setFilters] = useState<ExpenseFilters>(initial.filters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(initial.page);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  // null = closed; an Expense = editing it; "new" = adding.
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  // The bill being marked paid, and what it is being paid with.
  const [paying, setPaying] = useState<Expense | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const { busy: saving, run: runSave } = useSingleFlight();
  const { busy: payingNow, run: runPay } = useSingleFlight();
  const { busy: deletingNow, run: runDelete } = useSingleFlight();
  const [notice, setNotice] = useState<string | null>(null);

  // The form's fields.
  const [date, setDate] = useState("");
  const [payee, setPayee] = useState("");
  const [reference, setReference] = useState("");
  const [status, setStatus] = useState<"paid" | "pending">("paid");
  const [dueDate, setDueDate] = useState("");
  const [paidDate, setPaidDate] = useState("");
  const [accountId, setAccountId] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState<LineRow[]>([blankLine()]);
  const [touched, setTouched] = useState(false);

  // Set when a fetch below failed. Before the list has loaded that replaces the table; after a
  // save it is a note above it, since the save itself went through.
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloading, setReloading] = useState(false);

  // True after a save until the list has been fetched again, so a failed refresh says the save
  // itself went through.
  const [savedSinceLoad, setSavedSinceLoad] = useState(false);

  /** The pick lists the form and filters need. They rarely change, so they load once. */
  async function loadLists() {
    setReloading(true);
    try {
      const [categoryItems, vendorItems, real] = await Promise.all([
        listExpenseCategories(),
        lookupVendors(),
        lookupAccounts(),
      ]);
      setCategoryList(categoryItems);
      setVendors([...vendorItems]);
      rememberPaymentNames([], real);
      setAccounts(real);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setReloading(false);
    }
  }

  /** After a save, payment or delete: only the page on screen and the tiles are asked for again. */
  function refreshAfterSave() {
    setSavedSinceLoad(true);
    setRefreshKey((key) => key + 1);
  }

  function retry() {
    if (loadFailed) void loadLists();
    setRefreshKey((key) => key + 1);
  }

  const accountOptions = accounts
    .filter((account) => account.status === "active")
    .map((account) => ({ value: account.id, label: account.name }));
  const today = isoDate(new Date());

  useEffect(() => {
    void loadLists();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => {
      setSearch(trimmed);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  // What the server is asked for. Null while category names wait for their ids.
  const expenseQuery = useMemo<ExpenseQuery | null>(() => {
    let categoryIds: string[] = [];
    if (filters.categories.length > 0) {
      if (categoryList === null) return null;
      const wanted = new Set(filters.categories.map((name) => name.toLowerCase()));
      categoryIds = categoryList
        .filter((item) => wanted.has(item.name.toLowerCase()))
        .map((item) => item.id);
      if (categoryIds.length === 0) categoryIds = [NO_SUCH_CATEGORY];
    }
    return {
      q: search,
      type: filters.type || undefined,
      status: tab === "all" ? undefined : tab,
      from: filters.from || undefined,
      to: filters.to || undefined,
      categories: categoryIds,
      accounts: filters.accounts,
    };
  }, [search, tab, filters, categoryList]);

  // One page at a time. Aborting the last request means a slow, older answer never overwrites a newer one.
  useEffect(() => {
    if (!expenseQuery) return;
    const controller = new AbortController();
    listExpensesPage(expenseQuery, page, pageSize, controller.signal)
      .then((next) => {
        setResult(next);
        setListError(false);
        setSavedSinceLoad(false);
        // The server sends the last real page when asked past the end; follow it.
        if (next.page !== page) setPage(next.page);
      })
      .catch(() => {
        if (!controller.signal.aborted) setListError(true);
      });
    return () => controller.abort();
  }, [expenseQuery, page, pageSize, refreshKey]);

  // The tiles cover every matching bill, so they change with the filters, not the page.
  useEffect(() => {
    if (!expenseQuery) return;
    const controller = new AbortController();
    getExpensesSummary(expenseQuery, controller.signal)
      .then(setSummary)
      .catch(() => {
        if (!controller.signal.aborted) setSummary(null);
      });
    return () => controller.abort();
  }, [expenseQuery, refreshKey]);

  useEffect(() => {
    writeListState({ query: search, tab, filters, page, pageSize });
  }, [search, tab, filters, page, pageSize]);

  const paidTotal = summary?.paid ?? 0;
  const owedTotal = summary?.toPay ?? 0;
  const owedBills = summary?.toPayBills ?? 0;
  const owedPurchases = summary?.toPayPurchases ?? 0;
  const overdueCount = summary?.overdueBills ?? 0;
  const biggest = summary?.biggestCategory ?? null;
  const total = result?.total ?? 0;

  const presetMatch = datePresets().find(
    (preset) => preset.from === filters.from && preset.to === filters.to,
  );
  const year = thisYear();
  const rangeLabel =
    filters.from === "" && filters.to === ""
      ? ""
      : filters.from === year.from && filters.to === year.to
        ? "This year"
        : presetMatch
          ? presetMatch.label
          : filters.from && filters.to
            ? filters.from === filters.to
              ? formatDate(filters.from)
              : `${formatDate(filters.from)} - ${formatDate(filters.to)}`
            : filters.from
              ? `From ${formatDate(filters.from)}`
              : `Until ${formatDate(filters.to)}`;
  // Says why the table is empty. The page opens on this year, so the dates are named when
  // they are the only thing narrowing it.
  const onlyDates =
    search === "" &&
    tab === "all" &&
    filters.type === "" &&
    filters.accounts.length === 0 &&
    filters.categories.length === 0;
  const emptyMessage =
    onlyDates && rangeLabel === ""
      ? "No expenses yet."
      : onlyDates
        ? `No expenses in this period (${rangeLabel}).`
        : "No expenses match your search or filters.";
  // One removable pill per active choice: the date range, each category, each account.
  // One pill per filter, however many values it holds.
  const groups: FilterGroup[] = [
    ...(rangeLabel
      ? [
          {
            key: "range",
            label: "Date",
            values: [rangeLabel],
            onClear: () => {
              setFilters({ ...filters, from: "", to: "" });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.type
      ? [
          {
            key: "type",
            label: "Show",
            values: [filters.type === "bill" ? "Bills" : "Purchases"],
            onClear: () => {
              setFilters({ ...filters, type: "" });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.categories.length > 0
      ? [
          {
            key: "categories",
            label: "Category",
            values: filters.categories,
            onClear: () => {
              setFilters({ ...filters, categories: [] });
              setPage(1);
            },
          },
        ]
      : []),
    ...(filters.accounts.length > 0
      ? [
          {
            key: "accounts",
            label: "Paid from",
            values: filters.accounts.map((id) => accountName(id)),
            onClear: () => {
              setFilters({ ...filters, accounts: [] });
              setPage(1);
            },
          },
        ]
      : []),
  ];

  function openForm(target: Expense | "new") {
    setEditing(target);
    setDate(target === "new" ? isoDate(new Date()) : target.date);
    setPayee(target === "new" ? "" : (target.payee ?? ""));
    setReference(target === "new" ? "" : (target.reference ?? ""));
    setStatus(target === "new" ? "paid" : target.status);
    setDueDate(target === "new" ? "" : (target.dueDate ?? ""));
    setPaidDate(target === "new" ? isoDate(new Date()) : (target.paidDate ?? isoDate(new Date())));
    setAccountId(target === "new" ? "" : (target.accountId ?? ""));
    setCategory(target === "new" ? "" : target.category);
    setNote(target === "new" ? "" : (target.note ?? ""));
    setLines(
      target === "new"
        ? [blankLine()]
        : target.lines.map((line) => ({
            description: line.description,
            amount: String(line.amount),
          })),
    );
    setTouched(false);
  }

  const lineAmount = (row: LineRow) => (row.amount.trim() === "" ? 0 : Number(row.amount));
  const formTotal =
    Math.round(lines.reduce((sum, row) => sum + (lineAmount(row) || 0), 0) * 100) / 100;
  const lineProblem = (row: LineRow) =>
    Number.isNaN(lineAmount(row)) || lineAmount(row) <= 0 ? "Enter the amount." : null;
  const problems = {
    date: date === "" ? "Choose the date." : null,
    category: category.trim() === "" ? "Choose a category." : null,
    account: status === "paid" && accountId === "" ? "Choose the account it was paid from." : null,
    // The picker stops later days; this catches a date kept from before midnight passed.
    paidDate:
      status === "paid" && paidDate > today ? "The paid date can't be in the future." : null,
    lines: lines.some((row) => lineProblem(row) !== null) ? "Every item needs an amount." : null,
  };
  const valid = Object.values(problems).every((item) => item === null);

  function submit() {
    return runSave(async () => {
      setTouched(true);
      if (!valid || !editing) return;
      // A category typed in on the fly is created for real before the bill is filed under it.
      const ids = await resolveExpenseCategories([category]);
      if (typeof ids === "string") {
        setNotice(ids);
        return;
      }
      const input: ExpenseInput = {
        date,
        payee,
        reference,
        note,
        status,
        dueDate: status === "pending" ? dueDate : "",
        accountId: status === "paid" ? accountId : "",
        paidDate: status === "paid" ? paidDate : "",
        categoryId: ids.get(cleanName(category).toLowerCase()) ?? "",
        lines: lines.map((row) => ({
          description: row.description,
          amount: lineAmount(row),
        })),
      };
      let message: string | null;
      if (editing === "new") {
        const result = await addExpense(input);
        message = typeof result === "string" ? result : null;
      } else {
        message = await editExpense(editing, input);
      }
      if (message) {
        setNotice(message);
        return;
      }
      if (editing === "new") {
        setPage(1);
        setNotice(
          status === "pending"
            ? `Bill of ${formatPrice(formTotal)} added to pay later.`
            : `Expense of ${formatPrice(formTotal)} added.`,
        );
      } else {
        setNotice("Expense updated.");
      }
      setEditing(null);
      // A category typed in just now was created on saving; fetch the list so it can be picked.
      if (!categories.some((name) => name.toLowerCase() === cleanName(category).toLowerCase())) {
        listExpenseCategories()
          .then(setCategoryList)
          .catch(() => undefined);
      }
      refreshAfterSave();
    });
  }

  function openPay(expense: Expense) {
    setPaying(expense);
    setPayAccountId("");
    setPayDate(today);
    setPayError(null);
  }

  function confirmPay() {
    if (!paying) return;
    if (payAccountId === "") {
      setPayError("Choose the account it was paid from.");
      return;
    }
    if (payDate === "") {
      setPayError("Choose the date it was paid.");
      return;
    }
    if (payDate > today) {
      setPayError("The paid date can't be in the future.");
      return;
    }
    return runPay(async () => {
      const message = await payExpense(paying, payAccountId, payDate);
      if (message) {
        setPayError(message);
        return;
      }
      setNotice(`${formatPrice(paying.total)} marked as paid from ${accountName(payAccountId)}.`);
      setPaying(null);
      refreshAfterSave();
    });
  }

  function confirmDelete() {
    if (!deleting) return;
    return runDelete(async () => {
      const message = await deleteExpense(deleting);
      setDeleting(null);
      setNotice(message ?? "Expense deleted.");
      refreshAfterSave();
    });
  }

  // Picking a name that is not a vendor yet creates the vendor (name only; the rest can be
  // filled in on the Vendors page).
  async function pickPayee(name: string) {
    const typed = name.trim();
    if (typed === "" || vendors.some((vendor) => vendor.name === typed)) {
      setPayee(typed);
      return;
    }
    if (!canAddVendor) return;
    const result = await addVendor({ name: typed, phone: "", email: "", taxId: "", mapUrl: "" });
    if (typeof result === "string") {
      setNotice(result);
      return;
    }
    setVendors((current) => [...current, result]);
    setPayee(result.name);
    setNotice(`${result.name} added to your vendors.`);
  }

  function updateLine(index: number, patch: Partial<LineRow>) {
    setLines((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function openRow(row: ExpenseRow) {
    if (row.type === "purchase") router.push(`/purchases/${encodeURIComponent(row.id)}`);
    else if (canEdit) openForm(row);
  }

  const markPaid = (expense: ExpenseRow) =>
    expense.type === "bill" && expense.status === "pending" && canEdit ? (
      <Button
        type="button"
        variant="secondary"
        onClick={(event) => {
          event.stopPropagation();
          openPay(expense);
        }}
        style={{
          ...textStyle("callout"),
          height: 32,
          paddingInline: spacing[4],
          whiteSpace: "nowrap",
          border: `1px solid ${colors.border}`,
          backgroundColor: "transparent",
        }}
      >
        Mark paid
      </Button>
    ) : null;

  const columns: TableColumn<ExpenseRow>[] = [
    {
      key: "date",
      header: "Date",
      width: "11%",
      phone: "subtitle",
      render: (expense) => formatDate(expense.date),
    },
    {
      key: "payee",
      header: "Vendor",
      phone: "title",
      render: (expense) => {
        const payee = expense.payee ? (
          <span>
            {expense.payee}
            {expense.reference ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                {expense.reference}
              </span>
            ) : null}
          </span>
        ) : (
          <span style={{ color: colors.inkFaint }}>-</span>
        );
        if (!isTablet) return payee;
        // No room for a date column on a tablet, so the date sits under the payee.
        return (
          <>
            {payee}
            <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
              {formatDate(expense.date)}
            </span>
          </>
        );
      },
    },
    {
      key: "items",
      header: "Items",
      render: (expense) =>
        expense.type === "purchase" ? (
          <Badge>Purchase</Badge>
        ) : (
          <span>
            {expense.lines[0]?.description || expense.category}
            {expense.lines.length > 1 ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                + {expense.lines.length - 1} more {expense.lines.length === 2 ? "item" : "items"}
              </span>
            ) : null}
            {/* A category column only fits on a phone's card, so elsewhere it sits here; not repeated
              when the item has no name of its own. */}
            {!isMobile && (expense.lines[0]?.description || expense.lines.length > 1) ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                {categoryText(expense)}
              </span>
            ) : null}
          </span>
        ),
    },
    {
      key: "category",
      header: "Category",
      render: (expense) => (expense.type === "purchase" ? "-" : categoryText(expense)),
    },
    {
      key: "status",
      header: "Status",
      width: "142px",
      render: (expense) => {
        if (expense.type === "purchase") {
          return (
            <span>
              <Badge tone={PAYMENT_TONES[expense.paymentStatus]}>
                {PAYMENT_LABELS[expense.paymentStatus]}
              </Badge>
              {expense.paymentStatus === "partly_paid" ? (
                <span
                  style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}
                >
                  {formatPrice(expense.owed)} to pay
                </span>
              ) : null}
            </span>
          );
        }
        if (expense.status === "paid") {
          return (
            <span>
              <Badge tone="success">Paid</Badge>
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                {accountName(expense.accountId)}
              </span>
            </span>
          );
        }
        const overdue = isOverdue(expense, today);
        return (
          <span>
            <Badge tone={overdue ? "danger" : "warning"}>{overdue ? "Overdue" : "To pay"}</Badge>
            {expense.dueDate ? (
              <span style={{ ...textStyle("footnote"), color: colors.inkMuted, display: "block" }}>
                Due {formatDate(expense.dueDate)}
              </span>
            ) : null}
            {isTablet && canEdit ? (
              <span style={{ display: "block", marginTop: spacing[2] }}>{markPaid(expense)}</span>
            ) : null}
          </span>
        );
      },
    },
    // Phone only: the fourth place beside the status, where a desktop has it with the row's icons.
    { key: "pay", header: "\u00a0", render: markPaid },
    {
      key: "total",
      header: "Total",
      align: "right",
      width: "142px",
      phone: "aside",
      render: (expense) => <span style={textStyle("data")}>{formatPrice(expense.total)}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      width: "220px",
      phone: "actions",
      // A purchase is changed on its own page, so its row has no buttons.
      render: (expense) =>
        expense.type === "purchase" ? null : (
          <span style={{ display: "inline-flex", alignItems: "center", gap: spacing[1] }}>
            {/* A fixed slot, so the edit and delete icons line up on paid and unpaid rows alike. */}
            {isDesktop ? (
              <span style={{ display: "inline-flex", justifyContent: "flex-end", width: 96 }}>
                {markPaid(expense)}
              </span>
            ) : null}
            {/* Tapping the row edits it too, so a phone leaves the icon out to fit the name. */}
            {isMobile ? null : (
              <IconButton
                icon="edit"
                label={`Edit expense of ${formatPrice(expense.total)}`}
                onClick={(event) => {
                  event.stopPropagation();
                  openForm(expense);
                }}
              />
            )}
            {canDelete ? (
              <IconButton
                icon="close"
                label={`Delete expense of ${formatPrice(expense.total)}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setDeleting(expense);
                }}
              />
            ) : null}
          </span>
        ),
    },
  ];

  const shownColumns = columns.filter((column) => {
    if (column.key === "actions") return canEdit && (!isMobile || canDelete);
    if (column.key === "pay") return canEdit && isMobile;
    if (column.key === "category") return isMobile;
    return !(isTablet && column.key === "date");
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      {/* One row: find on the left; filter and add on the right. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          // On a phone, search and Filters share the first line and Add expense takes the next.
          flexWrap: isMobile ? "wrap" : undefined,
          gap: isMobile ? spacing[3] : spacing[4],
        }}
      >
        <div style={isMobile ? { flex: "1 1 160px" } : { maxWidth: 360, width: "100%" }}>
          <Input
            type="search"
            placeholder="Search vendor, item, category..."
            aria-label="Search expenses"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div
          style={{
            display: isMobile ? "contents" : "flex",
            alignItems: "center",
            gap: spacing[3],
            flexShrink: isDesktop ? undefined : 0,
          }}
        >
          <Button
            type="button"
            variant="secondary"
            onClick={() => setFiltersOpen(true)}
            style={{ backgroundColor: "transparent", border: `1px solid ${colors.border}` }}
          >
            Filters{groups.length > 0 ? ` · ${groups.length}` : ""}
          </Button>
          {canEdit ? (
            <Button
              type="button"
              variant="primary"
              onClick={() => openForm("new")}
              style={isMobile ? { flex: "1 1 100%" } : undefined}
            >
              Add expense
            </Button>
          ) : null}
        </div>
      </div>

      <FilterPills
        groups={groups}
        onEdit={() => setFiltersOpen(true)}
        onClearAll={() => {
          setFilters(NO_EXPENSE_FILTERS);
          setPage(1);
        }}
      />

      <Tabs
        aria-label="Expenses by payment status"
        tabs={STATUS_TABS}
        value={tab}
        onChange={(next) => {
          setTab(next as StatusTab);
          setPage(1);
        }}
      />

      <StatRow>
        <StatTile
          label="Paid"
          value={summary ? formatPrice(paidTotal) : "-"}
          hint={
            summary && summary.paidPurchases > 0
              ? `Bills ${formatPrice(summary.paidBills)} · Purchases ${formatPrice(summary.paidPurchases)}`
              : rangeLabel || "All time"
          }
        />
        <StatTile
          label="To pay"
          value={summary ? formatPrice(owedTotal) : "-"}
          hint={
            // Every unpaid bill, whatever the dates: money owed shouldn't hide.
            !summary
              ? "All unpaid, any date"
              : owedBills + owedPurchases === 0
                ? "Nothing owed"
                : [
                    ...(owedBills > 0 ? [count(owedBills, "bill")] : []),
                    ...(owedPurchases > 0 ? [count(owedPurchases, "purchase")] : []),
                    ...(overdueCount > 0 ? [`${overdueCount} overdue`] : []),
                    "any date",
                  ].join(" · ")
          }
        />
        <StatTile
          label={seesPurchases ? "Bills and purchases" : "Bills"}
          value={summary ? String(summary.bills + summary.purchases) : "-"}
          hint={
            seesPurchases
              ? `${count(summary?.bills ?? 0, "bill")} · ${count(summary?.purchases ?? 0, "purchase")}`
              : `${summary?.items ?? 0} items in all`
          }
        />
        <StatTile
          label="Biggest category"
          value={biggest?.name ?? "-"}
          hint={biggest ? formatPrice(biggest.spent) : summary ? "Nothing spent" : ""}
        />
      </StatRow>

      {notice ? <Notice>{notice}</Notice> : null}

      {(loadFailed || listError) && result !== null ? (
        <LoadError
          message={
            savedSinceLoad
              ? "Saved, but couldn't refresh the list."
              : "Couldn't refresh the expenses."
          }
          onRetry={retry}
          retrying={reloading}
        />
      ) : null}

      {result === null && (loadFailed || listError) ? (
        <LoadError message="Couldn't load the expenses." onRetry={retry} retrying={reloading} />
      ) : result === null ? (
        <SkeletonTable columns={shownColumns} rows={5} />
      ) : result.items.length === 0 ? (
        <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
          {emptyMessage}
        </div>
      ) : (
        <div>
          <Table
            columns={shownColumns}
            rows={result.items}
            getRowKey={(expense) => expense.id}
            // The form is for changing a bill, so a role that can only view has just purchases to open.
            onRowClick={canEdit || seesPurchases ? openRow : undefined}
          />
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={total}
            onPageChange={setPage}
            pageSizeOptions={PAGE_SIZES}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      )}

      <ExpenseFilterSheet
        open={filtersOpen}
        filters={filters}
        categories={categories}
        accounts={accountOptions}
        hasPurchases={seesPurchases}
        onClose={() => setFiltersOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
          setFiltersOpen(false);
        }}
      />

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add expense" : "Edit expense"}
        width={680}
        footer={
          <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
            <div
              style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}
            >
              <span style={{ ...textStyle("body"), color: colors.inkMuted }}>
                Total · {lines.length} {lines.length === 1 ? "item" : "items"}
              </span>
              <span style={{ ...textStyle("title2"), color: colors.ink }}>
                {formatPrice(formTotal)}
              </span>
            </div>
            <div style={{ display: "flex", gap: spacing[3] }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(null)}
                style={{ flex: 1 }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="expense-form"
                variant="primary"
                disabled={saving}
                style={{ flex: 2 }}
              >
                {editing === "new"
                  ? status === "pending"
                    ? "Add bill to pay"
                    : "Add expense"
                  : "Save changes"}
              </Button>
            </div>
          </div>
        }
      >
        <form
          id="expense-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          style={{ display: "flex", flexDirection: "column", gap: spacing[8] }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              columnGap: spacing[4],
              rowGap: spacing[6],
              alignItems: "start",
            }}
          >
            <FormField id="expense-payee" label="VENDOR" span={1}>
              <Select
                id="expense-payee"
                options={[
                  ...vendors.map((vendor) => ({ value: vendor.name, label: vendor.name })),
                  // A name typed earlier, or from an older bill, stays selectable.
                  ...(payee !== "" && !vendors.some((vendor) => vendor.name === payee)
                    ? [{ value: payee, label: payee }]
                    : []),
                ]}
                value={payee}
                placeholder="Choose a vendor"
                // Typing a new payee creates a vendor, which is a Vendors action - only offered
                // to a role that has it (the API refuses it for anyone else regardless).
                creatable={canAddVendor}
                createLabel="Create new vendor"
                aria-label="Vendor"
                onChange={(next) => void pickPayee(next)}
              />
            </FormField>
            {/* One category for the whole bill; items from another category are a bill of their own. */}
            <FormField
              id="expense-category"
              label="CATEGORY"
              span={1}
              error={touched ? problems.category : null}
            >
              <Select
                id="expense-category"
                options={[
                  ...categories.map((name) => ({ value: name, label: name })),
                  // A name typed just now stays selectable until it is saved.
                  ...(category !== "" && !categories.includes(category)
                    ? [{ value: category, label: category }]
                    : []),
                ]}
                value={category}
                placeholder="Choose a category"
                creatable
                createLabel="Add new category"
                aria-label="Category"
                aria-invalid={touched && problems.category ? true : undefined}
                onChange={setCategory}
              />
            </FormField>
            <FormField id="expense-reference" label="BILL NUMBER (OPTIONAL)" span={1}>
              <Input
                id="expense-reference"
                autoComplete="off"
                placeholder="From the bill"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </FormField>
            <FormField
              id="expense-date"
              label="BILL DATE"
              span={1}
              error={touched ? problems.date : null}
            >
              <DatePicker
                id="expense-date"
                value={date}
                clearable={false}
                align="right"
                onChange={setDate}
              />
            </FormField>
            {/* The choice sits right above the one row it changes, and both choices fill that row,
                so nothing below moves when it is switched. */}
            <FormField id="expense-status" label="PAYMENT" span={2}>
              <Chips
                aria-label="Payment status"
                options={[
                  { value: "paid", label: "Paid now" },
                  { value: "pending", label: "Pay later" },
                ]}
                value={status}
                columns={2}
                onChange={(next) => setStatus(next === "pending" ? "pending" : "paid")}
              />
            </FormField>
            {status === "paid" ? (
              <>
                <FormField
                  id="expense-account"
                  label="PAID FROM"
                  span={1}
                  error={touched ? problems.account : null}
                >
                  <Select
                    id="expense-account"
                    options={accountOptions}
                    value={accountId}
                    placeholder="Choose an account"
                    searchable={false}
                    aria-invalid={touched && problems.account ? true : undefined}
                    onChange={setAccountId}
                  />
                </FormField>
                <FormField
                  id="expense-paid-date"
                  label="PAID ON"
                  span={1}
                  error={touched ? problems.paidDate : null}
                >
                  <DatePicker
                    id="expense-paid-date"
                    value={paidDate}
                    clearable={false}
                    align="right"
                    max={today}
                    onChange={setPaidDate}
                  />
                </FormField>
              </>
            ) : (
              <>
                <FormField id="expense-due-date" label="DUE ON (OPTIONAL)" span={1}>
                  <DatePicker
                    id="expense-due-date"
                    value={dueDate}
                    placeholder="No due date"
                    min={date || undefined}
                    onChange={setDueDate}
                  />
                </FormField>
                <div
                  style={{
                    ...textStyle("footnote"),
                    color: colors.inkMuted,
                    gridColumn: isMobile ? "1 / -1" : "span 1",
                    // Level with the date box beside it, not its label.
                    alignSelf: "end",
                    minHeight: isMobile ? undefined : 44,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  No money moves until you mark it paid.
                </div>
              </>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: spacing[4] }}>
            <div style={{ ...textStyle("headline"), color: colors.ink }}>Items</div>
            <div
              style={{
                display: isMobile ? "none" : "grid",
                gridTemplateColumns: LINE_COLUMNS,
                columnGap: spacing[3],
                ...textStyle("caption"),
                color: colors.inkMuted,
              }}
            >
              <span>DESCRIPTION</span>
              <span>AMOUNT (₹)</span>
              <span />
            </div>
            {lines.map((row, index) => {
              const bad = touched && lineProblem(row) !== null;
              return (
                <div
                  key={index}
                  style={{
                    display: "grid",
                    gridTemplateColumns: isMobile ? PHONE_LINE_COLUMNS : LINE_COLUMNS,
                    columnGap: spacing[3],
                    alignItems: "center",
                    ...(isMobile
                      ? {
                          rowGap: spacing[3],
                          paddingTop: index === 0 ? 0 : spacing[4],
                          borderTop: index === 0 ? "none" : `1px solid ${colors.border}`,
                        }
                      : null),
                  }}
                >
                  <Input
                    autoComplete="off"
                    placeholder="What was it"
                    aria-label={`Item ${index + 1} description`}
                    value={row.description}
                    style={
                      isMobile
                        ? { gridColumn: lines.length > 1 ? "1 / 2" : "1 / -1", order: -2 }
                        : undefined
                    }
                    onChange={(event) => updateLine(index, { description: event.target.value })}
                  />
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={isMobile ? "Amount (₹)" : "0.00"}
                    style={isMobile ? { gridColumn: "1 / -1" } : undefined}
                    aria-label={`Item ${index + 1} amount`}
                    value={row.amount}
                    aria-invalid={
                      bad && (Number.isNaN(lineAmount(row)) || lineAmount(row) <= 0)
                        ? true
                        : undefined
                    }
                    onChange={(event) => {
                      if (/^\d*\.?\d*$/.test(event.target.value))
                        updateLine(index, { amount: event.target.value });
                    }}
                  />
                  {lines.length > 1 ? (
                    <span style={isMobile ? { order: -1 } : { display: "contents" }}>
                      <IconButton
                        icon="close"
                        label={`Remove item ${index + 1}`}
                        onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                      />
                    </span>
                  ) : isMobile ? null : (
                    <span />
                  )}
                </div>
              );
            })}
            {touched && problems.lines ? (
              <div role="alert" style={{ ...textStyle("footnote"), color: colors.danger }}>
                {problems.lines}
              </div>
            ) : null}
            <div>
              <button
                type="button"
                onClick={() => setLines((current) => [...current, blankLine()])}
                style={{
                  ...textStyle("callout"),
                  height: 36,
                  paddingInline: spacing[4],
                  border: `1px dashed ${colors.border}`,
                  borderRadius: radius.full,
                  background: "transparent",
                  color: colors.inkMuted,
                  cursor: "pointer",
                }}
              >
                + Add item
              </button>
            </div>
          </div>

          <FormField id="expense-note" label="NOTE (OPTIONAL)" span={12}>
            <Input
              id="expense-note"
              autoComplete="off"
              placeholder="Anything worth remembering about this bill"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </FormField>
        </form>
      </Sheet>

      <Modal open={deleting !== null} onClose={() => setDeleting(null)}>
        <div style={{ width: 420, maxWidth: "100%" }}>
          <div style={{ ...textStyle("title3"), color: colors.ink }}>Delete this expense?</div>
          <p
            style={{ ...textStyle("body"), color: colors.inkMuted, margin: `${spacing[3]}px 0 0` }}
          >
            {deleting
              ? `${formatPrice(deleting.total)}${deleting.payee ? ` to ${deleting.payee}` : ""} on ${formatDate(deleting.date)}. ${deleting.status === "paid" ? `The money goes back into ${accountName(deleting.accountId)}.` : "It hasn't been paid, so no money moves."}`
              : ""}
          </p>
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: spacing[3],
              marginTop: spacing[6],
            }}
          >
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleting(null)}
              style={phoneButton}
            >
              Keep it
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deletingNow}
              onClick={() => void confirmDelete()}
              style={phoneButton}
            >
              Delete
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={paying !== null} onClose={() => setPaying(null)}>
        <div style={{ width: 420, maxWidth: "100%" }}>
          <div style={{ ...textStyle("title3"), color: colors.ink }}>Mark as paid</div>
          <p
            style={{ ...textStyle("body"), color: colors.inkMuted, margin: `${spacing[3]}px 0 0` }}
          >
            {paying
              ? `${formatPrice(paying.total)}${paying.payee ? ` to ${paying.payee}` : ""}. The money comes out of the account you choose.`
              : ""}
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              columnGap: spacing[4],
              rowGap: spacing[4],
              marginTop: spacing[5],
              alignItems: "start",
            }}
          >
            <FormField id="pay-account" label="PAID FROM" span={1}>
              <Select
                id="pay-account"
                options={accountOptions}
                value={payAccountId}
                placeholder="Choose an account"
                searchable={false}
                aria-invalid={payError && payAccountId === "" ? true : undefined}
                onChange={(next) => {
                  setPayAccountId(next);
                  setPayError(null);
                }}
              />
            </FormField>
            <FormField id="pay-date" label="PAID ON" span={1}>
              <DatePicker
                id="pay-date"
                value={payDate}
                clearable={false}
                align="right"
                max={today}
                onChange={setPayDate}
              />
            </FormField>
          </div>
          {payError ? (
            <div
              role="alert"
              style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[3] }}
            >
              {payError}
            </div>
          ) : null}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: spacing[3],
              marginTop: spacing[6],
            }}
          >
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPaying(null)}
              style={phoneButton}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={payingNow}
              onClick={() => void confirmPay()}
              style={phoneButton}
            >
              Mark paid
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
