import { requireOptionalNativeModule } from "expo-modules-core";

/**
 * The till's link to receipt printers (android/.../ZenzooDevicesModule.kt). Null where the native
 * code isn't there: Expo Go, the web preview and tests. Nothing outside services/printer uses this.
 */
export interface FoundDevice {
  id: string;
  name: string;
}

export interface PrinterState {
  coverOpen: boolean;
  paperOut: boolean;
  paperLow: boolean;
  error: boolean;
}

export type LinkKind = "tcp" | "bluetooth" | "usb";

export interface ZenzooDevices {
  networkScan(port: number, timeoutMs: number): Promise<string[]>;
  bondedBluetooth(): Promise<FoundDevice[]>;
  hasBluetoothPermission(): Promise<boolean>;
  requestBluetoothPermission(): Promise<boolean>;
  usbDevices(): Promise<FoundDevice[]>;
  send(
    kind: LinkKind,
    address: string,
    port: number,
    dataBase64: string,
    chunkSize: number,
    chunkDelayMs: number,
    timeoutMs: number,
  ): Promise<void>;
  status(kind: LinkKind, address: string, port: number, timeoutMs: number): Promise<PrinterState | null>;
  disconnectAll(): Promise<void>;
}

export const devices = requireOptionalNativeModule<ZenzooDevices>("ZenzooDevices");
