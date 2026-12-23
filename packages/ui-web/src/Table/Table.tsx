"use client";

import { useTheme } from "@zenzoo/design-tokens";
import type { HTMLAttributes, ReactNode } from "react";
import { textStyle } from "../internal/textStyle";
import { useScreenSize } from "../useScreenSize";

export interface TableColumn<Row> {
  key: string;
  header: ReactNode;
  render: (row: Row) => ReactNode;
  align?: "left" | "right";
  /** Any CSS width (e.g. "30%", "80px"). Columns without one share the remaining width equally. */
  width?: string;
  /**
   * Where this column goes when the table is shown as cards on a phone: the card's heading, a line
   * under it, its top right corner, or the buttons beside that. Columns without one are listed
   * below as label and value. Giving any column a place turns on the cards, and columns sized to
   * their content on a tablet.
   */
  phone?: "title" | "subtitle" | "aside" | "actions";
}

export interface TableProps<Row> {
  columns: TableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => string;
  /** Makes each row clickable (and reachable with Enter from the keyboard). */
  onRowClick?: (row: Row) => void;
  /** Extra props for a row, such as the drag handlers and look of a reorderable list. */
  rowProps?: (row: Row, index: number) => HTMLAttributes<HTMLTableRowElement>;
}

export function Table<Row>({ columns, rows, getRowKey, onRowClick, rowProps }: TableProps<Row>) {
  const { colors, radius, spacing } = useTheme();
  const screen = useScreenSize();
  const adapts = screen !== "desktop" && columns.some((column) => column.phone);

  if (adapts && screen === "mobile") {
    return (
      <TableCards columns={columns} rows={rows} getRowKey={getRowKey} onRowClick={onRowClick} />
    );
  }

  const cellPadding = adapts ? spacing[3] : spacing[5];
  const table = (
    <table
      style={{
        width: "100%",
        tableLayout: adapts ? "auto" : "fixed",
        borderCollapse: "collapse",
        backgroundColor: colors.surfaceRaised,
        borderRadius: radius.lg,
      }}
    >
      <colgroup>
        {columns.map((column) => (
          <col
            key={column.key}
            style={column.width && !adapts ? { width: column.width } : undefined}
          />
        ))}
      </colgroup>
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              style={{
                ...textStyle("caption"),
                textAlign: column.align ?? "left",
                textTransform: "uppercase",
                color: colors.inkMuted,
                padding: `${spacing[3]}px ${cellPadding}px`,
                borderBottom: `1px solid ${colors.border}`,
              }}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const extra = rowProps?.(row, index);
          return (
            <tr
              key={getRowKey(row)}
              {...extra}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === "Enter" && event.target === event.currentTarget)
                        onRowClick(row);
                    }
                  : undefined
              }
              tabIndex={onRowClick ? 0 : undefined}
              style={
                onRowClick || extra?.style
                  ? { ...(onRowClick ? { cursor: "pointer" } : null), ...extra?.style }
                  : undefined
              }
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  style={{
                    ...textStyle("body"),
                    textAlign: column.align ?? "left",
                    color: colors.ink,
                    padding: `${spacing[4]}px ${cellPadding}px`,
                    borderBottom: index === rows.length - 1 ? "none" : `1px solid ${colors.border}`,
                  }}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  // A last resort for content that still can't fit: the table scrolls, not the whole page.
  return adapts ? <div style={{ overflowX: "auto", borderRadius: radius.lg }}>{table}</div> : table;
}

/** The same rows on a phone, one block each, instead of columns too narrow to read. */
function TableCards<Row>({
  columns,
  rows,
  getRowKey,
  onRowClick,
}: Pick<TableProps<Row>, "columns" | "rows" | "getRowKey" | "onRowClick">) {
  const { colors, radius, spacing } = useTheme();
  const place = (name: TableColumn<Row>["phone"]) =>
    columns.filter((column) => column.phone === name);
  const details = place(undefined);
  const corner = [...place("aside"), ...place("actions")];

  return (
    <div
      role="list"
      data-table-cards=""
      style={{
        backgroundColor: colors.surfaceRaised,
        borderRadius: radius.lg,
        padding: `0 ${spacing[4]}px`,
      }}
    >
      {rows.map((row, index) => (
        <div key={getRowKey(row)} role="listitem">
          <div
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={
              onRowClick
                ? (event) => {
                    if (event.key === "Enter" && event.target === event.currentTarget)
                      onRowClick(row);
                  }
                : undefined
            }
            tabIndex={onRowClick ? 0 : undefined}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: spacing[3],
              padding: `${spacing[4]}px 0`,
              borderTop: index === 0 ? "none" : `1px solid ${colors.border}`,
              cursor: onRowClick ? "pointer" : undefined,
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: spacing[3] }}>
              <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                {place("title").map((column) => (
                  <div key={column.key} style={{ ...textStyle("bodyMedium"), color: colors.ink }}>
                    {column.render(row)}
                  </div>
                ))}
                {place("subtitle").map((column) => (
                  <div
                    key={column.key}
                    style={{
                      ...textStyle("footnote"),
                      color: colors.inkMuted,
                      marginTop: spacing[1],
                    }}
                  >
                    {column.render(row)}
                  </div>
                ))}
              </div>
              {corner.length > 0 ? (
                <div
                  style={{ display: "flex", alignItems: "center", gap: spacing[2], flex: "none" }}
                >
                  {corner.map((column) => (
                    <div key={column.key} style={{ textAlign: column.align }}>
                      {column.render(row)}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            {details.length > 0 ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: spacing[3],
                }}
              >
                {details.map((column) => (
                  <div key={column.key} style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <div
                      style={{
                        ...textStyle("caption"),
                        textTransform: "uppercase",
                        color: colors.inkMuted,
                      }}
                    >
                      {column.header}
                    </div>
                    <div style={{ ...textStyle("body"), color: colors.ink, marginTop: spacing[1] }}>
                      {column.render(row)}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
