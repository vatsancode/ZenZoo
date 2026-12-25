export const vault = new Map<string, string>();
export const getItemAsync = async (key: string) => vault.get(key) ?? null;
export const setItemAsync = async (key: string, value: string) => void vault.set(key, value);
export const deleteItemAsync = async (key: string) => void vault.delete(key);
