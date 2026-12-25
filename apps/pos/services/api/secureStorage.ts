import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Small secrets kept on the device: in the platform's secure storage (Keychain / Keystore), or on
 * the web, which has none, in localStorage so the browser preview still works. Only services/api
 * uses this.
 */
export async function readSecret(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") return localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function writeSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function removeSecret(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  } catch {
    // Nothing left to remove.
  }
}
