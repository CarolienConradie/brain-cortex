/**
 * In-memory stand-in for AsyncStorage.
 *
 * The unit suite runs in plain Node, where the real module has no native
 * backing and throws on the first write. Mapping it here (see jest.config.js)
 * lets the persisted zustand stores — mistakes, fact mastery, calibration — be
 * tested for what they actually do, rather than only their pure helpers.
 */
const store = new Map<string, string>();

const AsyncStorageMock = {
  getItem: async (key: string): Promise<string | null> => store.get(key) ?? null,
  setItem: async (key: string, value: string): Promise<void> => { store.set(key, value); },
  removeItem: async (key: string): Promise<void> => { store.delete(key); },
  clear: async (): Promise<void> => { store.clear(); },
  getAllKeys: async (): Promise<string[]> => [...store.keys()],
  multiGet: async (keys: string[]): Promise<[string, string | null][]> =>
    keys.map((k) => [k, store.get(k) ?? null]),
  multiSet: async (pairs: [string, string][]): Promise<void> => {
    pairs.forEach(([k, v]) => store.set(k, v));
  },
  multiRemove: async (keys: string[]): Promise<void> => { keys.forEach((k) => store.delete(k)); },
};

export default AsyncStorageMock;
