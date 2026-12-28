/** The one saved city, in the browser's own database. */
const NAME = 'plotlines', STORE = 'city'

const opened = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(NAME, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(STORE)
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
export const read = async <T>(key: string): Promise<T | undefined> => {
  const db = await opened()
  try { return await new Promise<T | undefined>((ok, no) => { const r = db.transaction(STORE).objectStore(STORE).get(key); r.onsuccess = () => ok(r.result as T | undefined); r.onerror = () => no(r.error) }) } finally { db.close() }
}
/** all or nothing: what is undefined is removed */
export const write = async (all: Record<string, unknown>) => {
  const db = await opened()
  try {
    await new Promise<void>((ok, no) => {
      const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE)
      t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error)
      for (const [k, v] of Object.entries(all)) if (v === undefined) s.delete(k); else s.put(v, k)
    })
  } finally { db.close() }
}
