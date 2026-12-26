"use client";

import { useTheme } from "@zenzoo/design-tokens";
import {
  Badge,
  Button,
  Input,
  Menu,
  Modal,
  Notice,
  SkeletonTable,
  Table,
  textStyle,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { useAccess } from "../../lib/access";
import { useSingleFlight } from "../../lib/useSingleFlight";
import CreateStoreSheet from "./CreateStoreSheet";
import EditStoreSheet from "./EditStoreSheet";
import GstSheet from "./GstSheet";
import {
  StoreInputError,
  listStores,
  setStoreKitchen,
  setStoreStatus,
  type ManagedStore,
} from "./stores";

/** What the confirming popup says before a store, or its kitchen orders, go off or back on. */
function confirmText(kind: "status" | "kitchen", store: ManagedStore) {
  if (kind === "kitchen") {
    return store.kitchenEnabled
      ? {
          title: `Turn off kitchen orders for ${store.name}?`,
          body: "Its tills can't send new orders to the kitchen. Orders already sent can still be finished.",
          action: "Turn off",
          danger: true,
        }
      : {
          title: `Turn on kitchen orders for ${store.name}?`,
          body: "Its tills can send orders to a kitchen screen. Add the kitchen's tablet under POS devices.",
          action: "Turn on",
          danger: false,
        };
  }
  return store.status === "active"
    ? {
        title: `Disable ${store.name}?`,
        body: "It will no longer show at the till or in store lists. Its past sales and stock are kept, and you can turn it back on any time.",
        action: "Disable",
        danger: true,
      }
    : {
        title: `Enable ${store.name}?`,
        body: "It will show again at the till and in store lists.",
        action: "Enable",
        danger: false,
      };
}

/** Every store in the shop, with a search and a way to add another. */
export default function StoresSettings() {
  const { colors, spacing } = useTheme();
  const canEdit = useAccess().can("settings", "edit");
  const [stores, setStores] = useState<ManagedStore[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [gstStore, setGstStore] = useState<ManagedStore | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<ManagedStore | null>(null);
  // The popup that is open: confirming that a store, or its kitchen orders, go off (or back on).
  const [dialog, setDialog] = useState<{
    kind: "status" | "kitchen";
    store: ManagedStore;
  } | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const { busy: saving, run } = useSingleFlight();

  function openDialog(kind: "status" | "kitchen", store: ManagedStore) {
    setDialogError(null);
    setDialog({ kind, store });
  }

  function submitDialog() {
    return run(async () => {
      if (!dialog) return;
      const { kind, store } = dialog;
      try {
        if (kind === "kitchen") {
          await setStoreKitchen(store, !store.kitchenEnabled);
          setMessage(`Kitchen orders ${store.kitchenEnabled ? "off" : "on"} for ${store.name}.`);
        } else {
          const turningOff = store.status === "active";
          await setStoreStatus(store, turningOff ? "disabled" : "active");
          setMessage(turningOff ? `${store.name} is disabled.` : `${store.name} is back on.`);
        }
      } catch (error) {
        if (error instanceof StoreInputError) {
          setDialogError(error.message);
          return;
        }
        throw error;
      }
      setDialog(null);
      void reload();
    });
  }

  async function reload() {
    try {
      setStores(await listStores());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!stores || !needle) return stores ?? [];
    return stores.filter((store) =>
      [store.name, store.code, store.typeName].some((field) =>
        field.toLowerCase().includes(needle),
      ),
    );
  }, [stores, query]);

  const muted = (value: string) => (
    <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>{value}</span>
  );

  const columns: TableColumn<ManagedStore>[] = [
    {
      key: "name",
      header: "Store",
      width: "36%",
      render: (store) => (
        <span
          style={{
            display: "inline-flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: spacing[2],
          }}
        >
          <span style={{ color: store.status === "active" ? colors.ink : colors.inkMuted }}>
            {store.name}
          </span>
          {stores?.[0]?.id === store.id ? <Badge tone="success">Main</Badge> : null}
          {store.status === "disabled" ? <Badge>Disabled</Badge> : null}
          {store.gst.enabled ? <Badge>GST</Badge> : null}
          {store.kitchenEnabled ? <Badge>Kitchen</Badge> : null}
        </span>
      ),
    },
    { key: "code", header: "Code", render: (store) => muted(store.code) },
    { key: "type", header: "Type", render: (store) => muted(store.typeName) },
    {
      key: "city",
      header: "City",
      render: (store) =>
        store.details.city ? (
          muted(store.details.city)
        ) : canEdit ? (
          <button
            type="button"
            onClick={() => setEditing(store)}
            style={{
              ...textStyle("dataSmall"),
              padding: 0,
              border: "none",
              background: "none",
              color: colors.accent,
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            Add address
          </button>
        ) : (
          muted("-")
        ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      width: "88px",
      render: (store) => (
        <Menu
          label={`Actions for ${store.name}`}
          items={[
            { label: "Edit store", onSelect: () => setEditing(store) },
            { label: "GST details", onSelect: () => setGstStore(store) },
            {
              label: store.kitchenEnabled ? "Turn off kitchen orders" : "Turn on kitchen orders",
              onSelect: () => openDialog("kitchen", store),
            },
            store.status === "active"
              ? {
                  label: "Disable store",
                  tone: "danger",
                  // The other stores borrow from the main store, so it stays on.
                  disabled: stores?.[0]?.id === store.id,
                  onSelect: () => openDialog("status", store),
                }
              : { label: "Enable store", onSelect: () => openDialog("status", store) },
          ]}
        />
      ),
    },
  ];
  const shownColumns = canEdit ? columns : columns.filter((column) => column.key !== "actions");

  const confirm = dialog ? confirmText(dialog.kind, dialog.store) : null;

  const note = (text: string) => (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
      {text}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="Stores"
        subtitle="The shops you run."
        backHref="/settings"
        backLabel="Back to settings"
      />

      {message ? <Notice>{message}</Notice> : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: spacing[4],
        }}
      >
        <div style={{ maxWidth: 360, width: "100%" }}>
          <Input
            type="search"
            aria-label="Search stores"
            placeholder="Search name, code or type..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {canEdit ? (
          <Button type="button" variant="primary" onClick={() => setCreating(true)}>
            Create store
          </Button>
        ) : null}
      </div>

      {failed ? (
        <Notice>
          We couldn&apos;t load your stores.{" "}
          <button
            type="button"
            onClick={() => void reload()}
            style={{
              padding: 0,
              border: "none",
              background: "none",
              color: "inherit",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </Notice>
      ) : stores === null ? (
        <SkeletonTable columns={shownColumns} rows={3} />
      ) : visible.length === 0 ? (
        note(query.trim() ? "No store matches that search." : "No stores yet.")
      ) : (
        <Table columns={shownColumns} rows={visible} getRowKey={(store) => store.id} />
      )}

      <Modal open={dialog !== null} onClose={() => setDialog(null)}>
        <form
          style={{ width: 420, maxWidth: "100%" }}
          onSubmit={(event) => {
            event.preventDefault();
            void submitDialog();
          }}
        >
          {confirm ? (
            <>
              <div style={{ ...textStyle("title3"), color: colors.ink }}>{confirm.title}</div>
              <div
                style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[3] }}
              >
                {confirm.body}
              </div>
            </>
          ) : null}
          {dialogError ? (
            <div
              role="alert"
              style={{ ...textStyle("footnote"), color: colors.danger, marginTop: spacing[2] }}
            >
              {dialogError}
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
              onClick={() => setDialog(null)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={confirm?.danger ? "danger" : "primary"}
              loading={saving}
            >
              {confirm?.action}
            </Button>
          </div>
        </form>
      </Modal>

      <EditStoreSheet
        store={editing}
        onClose={() => setEditing(null)}
        onSaved={(store) => {
          setMessage(`${store.name} saved.`);
          void reload();
        }}
      />

      <GstSheet
        store={gstStore}
        onClose={() => setGstStore(null)}
        onSaved={(store, enabled) => {
          setMessage(`GST ${enabled ? "on" : "off"} for ${store.name}.`);
          void reload();
        }}
      />

      <CreateStoreSheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(store) => {
          setMessage(`${store.name} added.`);
          void reload();
        }}
      />
    </div>
  );
}
