// Days as the tablet sees them (its own time zone), for the Sales screen's dates and filters.

const pad = (value: number) => String(value).padStart(2, "0");

export const isoDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDate(date);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-12" -> "12 Nov 2026". */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS[month - 1] ?? ""} ${year}`;
}

export interface DatePreset {
  id: string;
  label: string;
  from: string;
  to: string;
}

export function datePresets(): DatePreset[] {
  const now = new Date();
  const monthStart = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastMonthStart = isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const lastMonthEnd = isoDate(new Date(now.getFullYear(), now.getMonth(), 0));
  return [
    { id: "today", label: "Today", from: daysAgo(0), to: daysAgo(0) },
    { id: "yesterday", label: "Yesterday", from: daysAgo(1), to: daysAgo(1) },
    { id: "7d", label: "Last 7 days", from: daysAgo(6), to: daysAgo(0) },
    { id: "30d", label: "Last 30 days", from: daysAgo(29), to: daysAgo(0) },
    { id: "month", label: "This month", from: monthStart, to: daysAgo(0) },
    { id: "lastMonth", label: "Last month", from: lastMonthStart, to: lastMonthEnd },
  ];
}

/** A saved sale's time as "12 Nov 2026, 4:42 PM" in the tablet's time. */
export function formatDateTime(isoTime: string): string {
  const date = new Date(isoTime);
  if (Number.isNaN(date.getTime())) return isoTime;
  const hours = date.getHours();
  return `${formatDate(isoDate(date))}, ${hours % 12 || 12}:${pad(date.getMinutes())} ${hours < 12 ? "AM" : "PM"}`;
}
