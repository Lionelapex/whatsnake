import type { Place, ScanResult, ScanSource } from './types'

/** A shared photo waiting on this device. `userId` null = shared while signed out. */
export type WaitingPhoto = {
  id: string
  userId: string | null
  scanId: string | null
  results: ScanResult[]
  source: ScanSource
  modelVersion: string
  consentVersion: string
  consentedAt: string
  place: Place | null
  /** Bytes, not a Blob: some iPhones lose Blobs kept in IndexedDB. */
  image: ArrayBuffer
  addedAt: number
}

export type PhotoStore = {
  /** Oldest first. */
  all(): Promise<WaitingPhoto[]>
  put(photo: WaitingPhoto): Promise<void>
  remove(id: string): Promise<void>
}

const byAge = (list: WaitingPhoto[]) => list.sort((a, b) => a.addedAt - b.addedAt)

export function memoryPhotoStore(): PhotoStore {
  const photos = new Map<string, WaitingPhoto>()
  return {
    all: async () => byAge([...photos.values()]),
    put: async (photo) => void photos.set(photo.id, photo),
    remove: async (id) => void photos.delete(id),
  }
}

/** IndexedDB, or memory when the browser blocks it (private mode, storage full). Never rejects. */
export function indexedDbPhotoStore(name = 'snakeid-photos'): PhotoStore {
  const memory = memoryPhotoStore()
  let opening: Promise<IDBDatabase> | null = null
  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' })
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        // The browser can close it at any time, for example after clearing site data.
        request.result.onclose = () => (opening = null)
        resolve(request.result)
      }
    })
    opening.catch(() => (opening = null))
    return opening
  }
  async function run<T>(mode: IDBTransactionMode, use: (photos: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('photos', mode)
      const request = use(transaction.objectStore('photos'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  }
  return {
    async all() {
      const saved = await run<WaitingPhoto[]>('readonly', (photos) => photos.getAll()).catch(() => [])
      return byAge([...saved, ...(await memory.all())])
    },
    put: (photo) => run('readwrite', (photos) => photos.put(photo)).then(() => {}, () => memory.put(photo)),
    async remove(id) {
      await memory.remove(id)
      await run('readwrite', (photos) => photos.delete(id)).catch(() => {})
    },
  }
}
