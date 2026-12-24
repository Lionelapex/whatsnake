import type { KeyValueStore } from './storage'
import type { Feedback, NewScan } from './types'

/** A scan waiting on this device. `userId` null = made while signed out, sent as anonymous. */
export type QueuedScan = NewScan & {
  id: string
  userId: string | null
  scannedAt: string
  feedback: Feedback | null
  suggestedClassId: string | null
  /** Failures other than "offline" and "rate limited". */
  tries: number
}

const KEY = 'snakeid.scanQueue'
const MAX_ITEMS = 50

export function createQueue(store: KeyValueStore) {
  // Read fresh every time: another tab may have changed it.
  function all(): QueuedScan[] {
    try {
      const list: unknown = JSON.parse(store.getItem(KEY) ?? '[]')
      return Array.isArray(list) ? list.filter((x) => x && typeof x.id === 'string') : []
    } catch {
      return []
    }
  }
  function save(list: QueuedScan[]) {
    if (list.length) store.setItem(KEY, JSON.stringify(list.slice(-MAX_ITEMS)))
    else store.removeItem(KEY)
  }
  return {
    all,
    has: (id: string) => all().some((x) => x.id === id),
    add: (item: QueuedScan) => save([...all(), item]),
    /** False if it was not in the queue. */
    remove(id: string): boolean {
      const list = all()
      const rest = list.filter((x) => x.id !== id)
      if (rest.length === list.length) return false
      save(rest)
      return true
    },
    update(id: string, change: Partial<QueuedScan>): boolean {
      const list = all()
      if (!list.some((x) => x.id === id)) return false
      save(list.map((x) => (x.id === id ? { ...x, ...change } : x)))
      return true
    },
    removeUser: (userId: string) => save(all().filter((x) => x.userId !== userId)),
  }
}
