import { useTheme, type ColorTokens } from "@zenzoo/design-tokens";
import { textStyle } from "@zenzoo/ui-native";
import { Stack } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import MenuIcon from "../../components/MenuIcon";
import SideMenu from "../../components/SideMenu";
import { useScreen } from "../../components/useScreen";
import {
  minutesSince,
  ticketFor,
  type Column,
  type Ticket,
} from "../../services/kitchen/boardRules";
import { hideCategories } from "../../services/kitchen/kitchenBoard";
import FilterPanel from "./FilterPanel";
import TicketCard from "./TicketCard";
import { useNewOrderSound } from "./useNewOrderSound";
import { useBoard, useNow, useWithoutOldCancelled } from "./useBoard";

const COLUMNS: { id: Column; title: string; empty: string; color: keyof ColorTokens }[] = [
  { id: "new", title: "New", empty: "No new orders", color: "accent" },
  { id: "preparing", title: "Preparing", empty: "Nothing being prepared", color: "warning" },
  { id: "ready", title: "Ready", empty: "Nothing waiting to be served", color: "success" },
];

/** Three columns need this much width; narrower tablets show one at a time. */
const SIDE_BY_SIDE = 840;

/** What a kitchen tablet shows, all day long. No sign-in, prices or customers. */
export default function KitchenScreen() {
  const { colors, spacing } = useTheme();
  const { width, short } = useScreen();
  const board = useBoard();
  const now = useNow();
  const [filterOpen, setFilterOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shown, setShown] = useState<Column>("new");

  // A category deleted from the menu can't be unhidden any more, so it no longer hides anything.
  const hidden = board.hidden.filter((id) => board.categories.some((one) => one.id === id));
  useNewOrderSound(board, hidden);
  const tickets = useWithoutOldCancelled(
    board.orders.flatMap((order) => ticketFor(order, hidden) ?? []),
    now,
  );
  const inColumn = (column: Column) => tickets.filter((ticket) => ticket.column === column);
  const wide = width >= SIDE_BY_SIDE;
  const gap = short ? spacing[3] : spacing[4];
  const off = board.loaded && !board.enabled && board.orders.length === 0;

  const list = (column: (typeof COLUMNS)[number]) => (
    <TicketList
      tickets={inColumn(column.id)}
      empty={column.empty}
      now={now + board.clockOffset}
      padding={gap}
    />
  );

  return (
    <View style={{ flex: 1, gap, padding: gap, backgroundColor: colors.surfaceCanvas }}>
      <Stack.Screen options={{ headerShown: false }} />
      <Header
        stuck={board.stuck}
        now={now}
        filter={filterLabel(board.categories.length, hidden.length)}
        filtered={hidden.length > 0}
        onMenu={() => setMenuOpen(true)}
        onFilter={() => setFilterOpen(true)}
        onShowAll={() => hideCategories([])}
      />

      {board.stuck ? (
        <Notice>
          No connection. New orders can&apos;t arrive. What you tick here is saved and sent once it
          is back.
        </Notice>
      ) : null}

      {off ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing[2] }}>
          <Text style={[textStyle("title2"), { color: colors.ink, textAlign: "center" }]}>
            Kitchen orders are switched off
          </Text>
          <Text style={[textStyle("body"), { color: colors.inkMuted, textAlign: "center" }]}>
            Turn them on in ZenZoo admin, under Stores. This screen then starts by itself.
          </Text>
        </View>
      ) : wide ? (
        <View style={{ flex: 1, flexDirection: "row", gap }}>
          {COLUMNS.map((column) => (
            <Panel key={column.id}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing[3],
                  paddingHorizontal: gap,
                  paddingTop: gap,
                }}
              >
                <Dot color={colors[column.color]} size={12} />
                <Text style={[textStyle("title3"), { flex: 1, color: colors.ink }]}>
                  {column.title}
                </Text>
                <Text style={[textStyle("title3"), { color: colors.inkMuted }]}>
                  {inColumn(column.id).length}
                </Text>
              </View>
              {list(column)}
            </Panel>
          ))}
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: spacing[2] }}>
            {COLUMNS.map((column) => (
              <ColumnTab
                key={column.id}
                title={column.title}
                count={inColumn(column.id).length}
                color={colors[column.color]}
                active={column.id === shown}
                onPress={() => setShown(column.id)}
              />
            ))}
          </View>
          <Panel>{list(COLUMNS.find((column) => column.id === shown)!)}</Panel>
        </>
      )}

      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} current="kitchen" />
      <FilterPanel
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        categories={board.categories}
        hidden={hidden}
      />
    </View>
  );
}

function filterLabel(all: number, hidden: number): string {
  return hidden === 0 ? "All dishes" : `${all - hidden} of ${all} categories`;
}

function Header({
  stuck,
  now,
  filter,
  filtered,
  onMenu,
  onFilter,
  onShowAll,
}: {
  stuck: boolean;
  now: number;
  filter: string;
  filtered: boolean;
  onMenu: () => void;
  onFilter: () => void;
  onShowAll: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  const { phone } = useScreen();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing[3] }}>
      <Pressable
        onPress={onMenu}
        accessibilityRole="button"
        accessibilityLabel="Open menu"
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.surfaceSunken,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <MenuIcon color={colors.ink} />
      </Pressable>
      <Text style={[textStyle("title1"), { color: colors.ink }]}>Kitchen</Text>
      <View style={{ flexGrow: 1, flexDirection: "row", gap: spacing[2] }}>
        <HeaderButton label={filter} filled={filtered} onPress={onFilter} />
        {filtered ? <HeaderButton label="Show all" onPress={onShowAll} /> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing[2] }}>
        <Dot color={stuck ? colors.danger : colors.success} size={8} />
        <Text style={[textStyle("callout"), { color: stuck ? colors.danger : colors.inkMuted }]}>
          {stuck ? "No connection" : "Connected"}
        </Text>
      </View>
      {/* No room on a phone, whose status bar has a clock anyway. */}
      {phone ? null : (
        <Text style={[textStyle("title3"), { color: colors.ink }]}>{timeOfDay(now)}</Text>
      )}
    </View>
  );
}

/** "8:42 pm" */
function timeOfDay(at: number): string {
  const date = new Date(at);
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${date.getHours() % 12 || 12}:${minutes} ${date.getHours() < 12 ? "am" : "pm"}`;
}

function HeaderButton({
  label,
  filled,
  onPress,
}: {
  label: string;
  /** Stands out: this screen isn't showing everything. */
  filled?: boolean;
  onPress: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: spacing[5],
        borderRadius: radius.md,
        justifyContent: "center",
        backgroundColor: filled ? colors.accent : colors.surfaceSunken,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text
        style={[
          textStyle("callout"),
          { color: filled ? colors.onAccent : colors.ink, fontWeight: "600" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: spacing[4],
        borderRadius: radius.md,
        borderWidth: 2,
        borderColor: colors.danger,
        backgroundColor: colors.surfaceRaised,
      }}
    >
      <Text style={[textStyle("body"), { color: colors.ink, fontWeight: "600" }]}>{children}</Text>
    </View>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        overflow: "hidden",
        borderRadius: radius.lg,
        backgroundColor: colors.surfaceSunken,
      }}
    >
      {children}
    </View>
  );
}

function TicketList({
  tickets,
  empty,
  now,
  padding,
}: {
  tickets: Ticket[];
  empty: string;
  now: number;
  padding: number;
}) {
  const { colors, spacing } = useTheme();
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding, gap: spacing[3] }}
      showsVerticalScrollIndicator={false}
    >
      {tickets.length === 0 ? (
        <Text
          style={[
            textStyle("body"),
            { color: colors.inkMuted, textAlign: "center", paddingVertical: spacing[8] },
          ]}
        >
          {empty}
        </Text>
      ) : (
        tickets.map((ticket) => (
          <TicketCard
            key={ticket.order.id}
            ticket={ticket}
            minutes={minutesSince(ticket.order.sentAt, now)}
          />
        ))
      )}
    </ScrollView>
  );
}

function ColumnTab({
  title,
  count,
  color,
  active,
  onPress,
}: {
  title: string;
  count: number;
  color: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={{
        flex: 1,
        minHeight: 56,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing[2],
        borderRadius: radius.md,
        backgroundColor: active ? colors.ink : colors.surfaceSunken,
      }}
    >
      <Dot color={color} size={8} />
      <Text
        numberOfLines={1}
        style={[
          textStyle("callout"),
          { color: active ? colors.surfaceCanvas : colors.ink, fontWeight: "700" },
        ]}
      >
        {title} {count}
      </Text>
    </Pressable>
  );
}

function Dot({ color, size }: { color: string; size: number }) {
  const { radius } = useTheme();
  return (
    <View
      style={{ width: size, height: size, borderRadius: radius.full, backgroundColor: color }}
    />
  );
}
