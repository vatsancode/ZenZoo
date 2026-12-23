"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Button,
  Card,
  LoadError,
  Select,
  Skeleton,
  Table,
  textStyle,
  useScreenSize,
} from "@zenzoo/ui-web";
import { useCallback, useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import StatTile, { StatRow } from "../../components/StatTile";
import { getGstReport, gstReportCsv, type GstReport } from "../../lib/gstReport";
import { formatDate, formatPrice } from "../../lib/stock-display";

const money = (value: string) => {
  const amount = Number(value);
  return amount < 0 ? `- ${formatPrice(-amount)}` : formatPrice(amount);
};

/** This month and the 23 before it, newest first, as YYYY-MM. */
function recentMonths(): { value: string; label: string }[] {
  const now = new Date();
  return Array.from({ length: 24 }, (_, back) => {
    const date = new Date(now.getFullYear(), now.getMonth() - back, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { value, label: date.toLocaleString("en-IN", { month: "long", year: "numeric" }) };
  });
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  // On a phone the rows bring their own side space, so the card around them adds none.
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  const padding = isMobile
    ? `${spacing[4]}px 0 0`
    : screen === "tablet"
      ? `${spacing[5]}px ${spacing[2]}px`
      : undefined;
  return (
    <Card style={padding ? { padding } : undefined}>
      <div
        style={{
          ...textStyle("headline"),
          color: colors.ink,
          marginBottom: isMobile ? 0 : spacing[4],
          paddingInline: isMobile ? spacing[4] : screen === "tablet" ? spacing[3] : undefined,
        }}
      >
        {title}
      </div>
      {children}
    </Card>
  );
}

/** A store's GST for one month: totals, by rate, by HSN, and every bill and return. */
export default function GstReportView() {
  const { colors, spacing } = useTheme();
  const screen = useScreenSize();
  const isMobile = screen === "mobile";
  const isTablet = screen === "tablet";
  const months = useMemo(recentMonths, []);
  const [month, setMonth] = useState(months[0]!.value);
  const [report, setReport] = useState<GstReport | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    setReport(null);
    setLoadError(null);
    getGstReport(month).then(setReport, (error: Error) => setLoadError(error.message));
  }, [month]);
  useEffect(load, [load]);

  function download() {
    if (!report) return;
    const blob = new Blob(["﻿" + gstReportCsv(report)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `gst-${report.month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const empty = report && report.bills.length === 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="GST report"
        subtitle={
          report?.gstin
            ? `GSTIN ${report.gstin}${report.businessName ? ` · ${report.businessName}` : ""}`
            : "Sales made with the store's GST on"
        }
        backHref="/sales"
        backLabel="Back to sales"
        actionBelow
        action={
          <div style={{ display: "flex", gap: spacing[3], alignItems: "center" }}>
            <div style={isMobile ? { flex: 1, minWidth: 0 } : { width: 200 }}>
              <Select
                id="gst-month"
                options={months}
                value={month}
                searchable={false}
                onChange={setMonth}
              />
            </div>
            <Button type="button" onClick={download} disabled={!report || !!empty}>
              Download
            </Button>
          </div>
        }
      />

      {loadError ? <LoadError message={loadError} onRetry={load} /> : null}
      {!report && !loadError ? <Skeleton text="title2" width="60%" /> : null}

      {report ? (
        <>
          <StatRow>
            <StatTile label="Taxable value" value={money(report.taxable)} hint="After returns" />
            <StatTile label="CGST" value={money(report.cgst)} />
            <StatTile label="SGST" value={money(report.sgst)} />
            <StatTile label="GST to pay" value={money(report.tax)} hint="CGST + SGST" />
          </StatRow>

          {Number(report.tillSales) > 0 ? (
            <div style={{ ...textStyle("footnote"), color: colors.warning }}>
              Till sales have no GST: {money(report.tillSales)} sold on the till this month is not
              in this report.
            </div>
          ) : null}

          {empty ? (
            <Card>
              <div style={{ ...textStyle("body"), color: colors.inkMuted }}>
                No sales or returns with GST in this month.
              </div>
            </Card>
          ) : (
            <>
              <Section title="By rate">
                <Table
                  rows={report.rates}
                  getRowKey={(row) => String(row.rate)}
                  columns={[
                    {
                      key: "rate",
                      header: "Rate",
                      phone: "title",
                      render: (row) => `${row.rate}%`,
                    },
                    {
                      key: "sold",
                      header: "Sold (taxable)",
                      align: "right",
                      render: (row) => money(row.soldTaxable),
                    },
                    {
                      key: "returned",
                      header: "Returned",
                      align: "right",
                      render: (row) =>
                        Number(row.returnedTaxable) > 0 ? `- ${money(row.returnedTaxable)}` : "-",
                    },
                    {
                      key: "net",
                      header: "Net taxable",
                      align: "right",
                      render: (row) => money(row.taxable),
                    },
                    {
                      key: "cgst",
                      header: "CGST",
                      align: "right",
                      render: (row) => money(row.cgst),
                    },
                    {
                      key: "sgst",
                      header: "SGST",
                      align: "right",
                      render: (row) => money(row.sgst),
                    },
                    { key: "tax", header: "GST", align: "right", render: (row) => money(row.tax) },
                  ]}
                />
              </Section>

              <Section title="By HSN code">
                <Table
                  rows={report.hsn}
                  getRowKey={(row) => row.hsn ?? "none"}
                  columns={[
                    {
                      key: "hsn",
                      header: "HSN",
                      phone: "title",
                      render: (row) => row.hsn ?? "No HSN",
                    },
                    {
                      key: "qty",
                      header: "Quantity",
                      align: "right",
                      render: (row) => row.quantity,
                    },
                    {
                      key: "taxable",
                      header: "Taxable",
                      align: "right",
                      render: (row) => money(row.taxable),
                    },
                    { key: "tax", header: "GST", align: "right", render: (row) => money(row.tax) },
                  ]}
                />
              </Section>

              <Section title="Bills and returns">
                <Table
                  rows={report.bills}
                  getRowKey={(row) => `${row.kind}:${row.number ?? ""}:${row.day}`}
                  columns={[
                    // On a tablet the date sits under the number, so every column fits.
                    ...(isTablet
                      ? []
                      : [
                          {
                            key: "day",
                            header: "Date",
                            render: (row: GstReport["bills"][number]) => formatDate(row.day),
                          },
                        ]),
                    {
                      key: "number",
                      header: "Number",
                      phone: "title",
                      render: (row) => {
                        const number =
                          row.kind === "return"
                            ? `${row.number ?? "Return"} (for ${row.saleNumber ?? "a sale"})`
                            : (row.number ?? "Sale");
                        if (!isTablet) return number;
                        return (
                          <>
                            {number}
                            <span
                              style={{
                                ...textStyle("footnote"),
                                color: colors.inkMuted,
                                display: "block",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {formatDate(row.day)}
                            </span>
                          </>
                        );
                      },
                    },
                    {
                      key: "customer",
                      header: "Customer",
                      phone: "subtitle",
                      render: (row) => row.customer,
                    },
                    {
                      key: "taxable",
                      header: "Taxable",
                      align: "right",
                      render: (row) => money(row.taxable),
                    },
                    {
                      key: "cgst",
                      header: "CGST",
                      align: "right",
                      render: (row) => money(row.cgst),
                    },
                    {
                      key: "sgst",
                      header: "SGST",
                      align: "right",
                      render: (row) => money(row.sgst),
                    },
                    {
                      key: "total",
                      header: "Total",
                      phone: "aside",
                      align: "right",
                      render: (row) => money(row.total),
                    },
                  ]}
                />
              </Section>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
