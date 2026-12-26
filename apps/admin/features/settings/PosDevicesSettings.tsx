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
  useToast,
  type TableColumn,
} from "@zenzoo/ui-web";
import { useEffect, useMemo, useState } from "react";
import PageHeader from "../../components/PageHeader";
import { useAccess } from "../../lib/access";
import { NAME_MAX } from "../../lib/text";
import { useSingleFlight } from "../../lib/useSingleFlight";
import AddPosDeviceSheet from "./AddPosDeviceSheet";
import TillPinCard from "./TillPinCard";
import { getTillPinStatus, type TillPinStatus } from "./tillPin";
import {
  POS_DEVICE_TYPES,
  PosDeviceInputError,
  codeExpired,
  listPosDevices,
  regeneratePairingCode,
  rePairPosDevice,
  renamePosDevice,
  revokePosDevice,
  type PairingCode,
  type PosDevice,
} from "./posDevices";

/** "2 min ago", "3 days ago" - or "Never" for a till that has not connected yet. */
function lastSeen(iso: string | null): string {
  if (!iso) return "Never";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

function StatusBadge({ device }: { device: PosDevice }) {
  if (device.status === "active") return <Badge tone="success">Active</Badge>;
  if (device.status === "revoked") return <Badge tone="danger">Revoked</Badge>;
  return codeExpired(device) ? (
    <Badge tone="warning">Code expired</Badge>
  ) : (
    <Badge tone="warning">Waiting to pair</Badge>
  );
}

/** Every till paired (or waiting to be paired) to your stores, with a way to add another. */
export default function PosDevicesSettings() {
  const { colors, spacing } = useTheme();
  const canEdit = useAccess().can("settings", "edit");
  const [devices, setDevices] = useState<PosDevice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [pinStatus, setPinStatus] = useState<TillPinStatus | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  // "Add device" with no PIN set opens the PIN dialog first, then carries on to the sheet.
  const [addAfterPin, setAddAfterPin] = useState(false);
  // A code made by "New code" - the sheet opens straight on it.
  const [reissued, setReissued] = useState<PairingCode | null>(null);
  const toast = useToast();
  const [dialog, setDialog] = useState<{ kind: "rename" | "revoke"; device: PosDevice } | null>(
    null,
  );
  const [draftName, setDraftName] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const { busy: saving, run } = useSingleFlight();

  async function reload() {
    try {
      setDevices(await listPosDevices());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    void reload();
    void getTillPinStatus().then(setPinStatus);
  }, []);

  function startAdd() {
    if (pinStatus && !pinStatus.isSet) {
      setAddAfterPin(true);
      setPinOpen(true);
      return;
    }
    setAdding(true);
  }

  function openRename(device: PosDevice) {
    setDraftName(device.name);
    setDialogError(null);
    setDialog({ kind: "rename", device });
  }

  function openRevoke(device: PosDevice) {
    setDialogError(null);
    setDialog({ kind: "revoke", device });
  }

  function newCode(device: PosDevice) {
    return run(async () => {
      try {
        setReissued(await regeneratePairingCode(device));
        setAdding(true);
        void reload();
      } catch (error) {
        if (error instanceof PosDeviceInputError) {
          toast.show(error.message, { tone: "error" });
          return;
        }
        throw error;
      }
    });
  }

  /** Brings a revoked device back as the same device and shows its new one-time code. */
  function pairAgain(device: PosDevice) {
    return run(async () => {
      try {
        setReissued(await rePairPosDevice(device));
        setAdding(true);
        void reload();
      } catch (error) {
        if (error instanceof PosDeviceInputError) {
          toast.show(error.message, { tone: "error" });
          return;
        }
        throw error;
      }
    });
  }

  function submitDialog() {
    return run(async () => {
      if (!dialog) return;
      const { kind, device } = dialog;
      try {
        if (kind === "rename") {
          const name = await renamePosDevice(device, draftName);
          if (name !== device.name)
            toast.show(`Renamed ${device.name} to ${name}.`, { tone: "success" });
        } else {
          await revokePosDevice(device);
          toast.show(`${device.name} is revoked.`, { tone: "success" });
        }
      } catch (error) {
        if (error instanceof PosDeviceInputError) {
          setDialogError(error.message);
          return;
        }
        throw error;
      }
      setDialog(null);
      void reload();
    });
  }

  function closeSheet() {
    setAdding(false);
    setReissued(null);
  }

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!devices || !needle) return devices ?? [];
    return devices.filter((device) =>
      [device.name, device.storeName].some((field) => field.toLowerCase().includes(needle)),
    );
  }, [devices, query]);

  const muted = (value: string) => (
    <span style={{ ...textStyle("dataSmall"), color: colors.inkMuted }}>{value}</span>
  );

  const columns: TableColumn<PosDevice>[] = [
    {
      key: "name",
      header: "Device",
      width: "26%",
      render: (device) => (
        <span style={{ color: device.status === "revoked" ? colors.inkMuted : colors.ink }}>
          {device.name}
        </span>
      ),
    },
    {
      key: "type",
      header: "Used as",
      width: "14%",
      render: (device) =>
        muted(POS_DEVICE_TYPES.find((type) => type.value === device.type)?.label ?? "Till"),
    },
    { key: "store", header: "Store", render: (device) => muted(device.storeName || "-") },
    {
      key: "status",
      header: "Status",
      width: "18%",
      render: (device) => <StatusBadge device={device} />,
    },
    { key: "seen", header: "Last seen", render: (device) => muted(lastSeen(device.lastSeenAt)) },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      width: "88px",
      render: (device) => (
        <Menu
          label={`Actions for ${device.name}`}
          items={[
            { label: "Rename device", onSelect: () => openRename(device) },
            ...(device.status === "pending"
              ? [{ label: "New pairing code", onSelect: () => void newCode(device) }]
              : []),
            ...(device.status === "revoked"
              ? [
                  {
                    label: "Pair again",
                    onSelect: () => void pairAgain(device),
                  },
                ]
              : []),
            {
              label: "Revoke device",
              tone: "danger" as const,
              disabled: device.status === "revoked",
              onSelect: () => openRevoke(device),
            },
          ]}
        />
      ),
    },
  ];
  const shownColumns = canEdit ? columns : columns.filter((column) => column.key !== "actions");

  const note = (text: string) => (
    <div style={{ ...textStyle("callout"), color: colors.inkMuted, padding: spacing[6] }}>
      {text}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: spacing[6] }}>
      <PageHeader
        title="POS devices"
        subtitle="The tills and tablets paired to your stores."
        backHref="/settings"
        backLabel="Back to settings"
      />

      <TillPinCard
        status={pinStatus}
        canEdit={canEdit}
        open={pinOpen}
        onOpenChange={(open) => {
          setPinOpen(open);
          if (!open) setAddAfterPin(false);
        }}
        onSaved={(saved) => {
          setPinStatus(saved);
          if (addAfterPin) setAdding(true);
        }}
      />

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
            aria-label="Search devices"
            placeholder="Search device or store..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {canEdit ? (
          <Button type="button" variant="primary" onClick={startAdd}>
            Add device
          </Button>
        ) : null}
      </div>

      {failed ? (
        <Notice>
          We couldn&apos;t load your devices.{" "}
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
      ) : devices === null ? (
        <SkeletonTable columns={shownColumns} rows={3} />
      ) : visible.length === 0 ? (
        note(
          query.trim()
            ? "No device matches that search."
            : "No devices yet. Add one to pair a tablet to a store.",
        )
      ) : (
        <Table columns={shownColumns} rows={visible} getRowKey={(device) => device.id} />
      )}

      <Modal open={dialog !== null} onClose={() => setDialog(null)}>
        <form
          style={{ width: 420, maxWidth: "100%" }}
          onSubmit={(event) => {
            event.preventDefault();
            void submitDialog();
          }}
        >
          {dialog?.kind === "rename" ? (
            <>
              <div style={{ ...textStyle("title3"), color: colors.ink }}>
                Rename {dialog.device.name}
              </div>
              <div style={{ marginTop: spacing[5] }}>
                <Input
                  autoFocus
                  autoComplete="off"
                  aria-label="Device name"
                  maxLength={NAME_MAX}
                  value={draftName}
                  disabled={saving}
                  aria-invalid={dialogError ? true : undefined}
                  onChange={(event) => {
                    setDraftName(event.target.value);
                    setDialogError(null);
                  }}
                />
              </div>
            </>
          ) : dialog ? (
            <>
              <div style={{ ...textStyle("title3"), color: colors.ink }}>
                Revoke {dialog.device.name}?
              </div>
              <div
                style={{ ...textStyle("callout"), color: colors.inkMuted, marginTop: spacing[3] }}
              >
                {dialog.device.type === "kitchen"
                  ? "The kitchen screen will stop showing orders until it is paired again."
                  : dialog.device.type === "table"
                    ? "The tablet will be signed out and can't take orders until it is paired again. Bills it already sent stay at the counter."
                    : "The till will be signed out and can't sell until it is paired again."}{" "}
                You can bring it back later with &quot;Pair again&quot;.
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
              variant={dialog?.kind === "revoke" ? "danger" : "primary"}
              loading={saving}
            >
              {dialog?.kind === "rename" ? "Save" : "Revoke"}
            </Button>
          </div>
        </form>
      </Modal>

      <AddPosDeviceSheet
        open={adding}
        onClose={closeSheet}
        issuedCode={reissued}
        onCreated={(device) => {
          toast.show(`${device.name} added. Enter its code on the tablet.`, { tone: "success" });
          void reload();
        }}
      />
    </div>
  );
}
