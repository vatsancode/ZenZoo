export const vault = new Map<string, string>();

/** Makes the tablet's secure storage misbehave: `failing` writes throw, `onWrite` can hold one up. */
export const storage = {
  failing: 0,
  onWrite: undefined as (() => Promise<void>) | undefined,
};

export const getItemAsync = async (key: string) => vault.get(key) ?? null;
export const setItemAsync = async (key: string, value: string) => {
  await storage.onWrite?.();
  if (storage.failing > 0) {
    storage.failing -= 1;
    throw new Error("Could not write to the keystore");
  }
  vault.set(key, value);
};
export const deleteItemAsync = async (key: string) => void vault.delete(key);
