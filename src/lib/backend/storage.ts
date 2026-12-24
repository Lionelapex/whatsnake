/** The part of localStorage we use. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** localStorage, or memory when the browser blocks it (private mode, storage full). Never throws. */
export function safeStorage(getStore: () => KeyValueStore = () => localStorage): KeyValueStore {
  const memory = new Map<string, string>()
  let store: KeyValueStore | null = null
  try {
    store = getStore()
  } catch {
    // Blocked: use memory.
  }
  return {
    getItem(key) {
      if (memory.has(key)) return memory.get(key)!
      try {
        return store?.getItem(key) ?? null
      } catch {
        return null
      }
    },
    setItem(key, value) {
      try {
        if (!store) throw new Error('no storage')
        store.setItem(key, value)
        memory.delete(key)
      } catch {
        memory.set(key, value)
      }
    },
    removeItem(key) {
      memory.delete(key)
      try {
        store?.removeItem(key)
      } catch {
        // Nothing to remove.
      }
    },
  }
}
