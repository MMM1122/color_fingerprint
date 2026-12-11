/**
 * My World Gallery: captured artworks kept in this browser's IndexedDB, never uploaded or synced.
 * The store is bounded: adding beyond GALLERY_LIMIT removes the oldest pieces.
 */
export const GALLERY_LIMIT = 24;
export interface SavedArtwork {
  id: string;
  name: string;
  world: string;
  track?: string;
  palette: string[];
  created: number;
  image: Blob;
}
const DB = 'color-fingerprint-art';
const STORE = 'artworks';

function open(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Local gallery unavailable.'));
  });
}
function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => Promise<T>): Promise<T> {
  const db = await open();
  try {
    const tx = db.transaction(STORE, mode);
    // Listen before issuing requests: a short transaction can complete before run() resolves.
    const complete = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Local gallery unavailable.'));
    });
    const result = await run(tx.objectStore(STORE));
    await complete;
    return result;
  } finally {
    db.close();
  }
}
export async function listArtworks(): Promise<SavedArtwork[]> {
  const all = await withStore('readonly', (s) => done(s.getAll() as IDBRequest<SavedArtwork[]>));
  return all.sort((a, b) => b.created - a.created);
}
/** Returns the ids that were removed to stay within the limit. */
export function overflow(items: Pick<SavedArtwork, 'id' | 'created'>[], limit = GALLERY_LIMIT): string[] {
  return items
    .slice()
    .sort((a, b) => b.created - a.created)
    .slice(limit)
    .map((a) => a.id);
}
export async function saveArtwork(art: Omit<SavedArtwork, 'id' | 'created'>): Promise<SavedArtwork> {
  const saved: SavedArtwork = { ...art, name: art.name.trim().slice(0, 80) || 'Untitled', id: crypto.randomUUID(), created: Date.now() };
  await withStore('readwrite', async (s) => {
    await done(s.put(saved));
    const keys = (await done(s.getAll())) as SavedArtwork[];
    for (const id of overflow(keys)) await done(s.delete(id));
  });
  return saved;
}
export async function renameArtwork(id: string, name: string) {
  await withStore('readwrite', async (s) => {
    const art = (await done(s.get(id))) as SavedArtwork | undefined;
    if (art) await done(s.put({ ...art, name: name.trim().slice(0, 80) || 'Untitled' }));
  });
}
export async function deleteArtwork(id: string) {
  await withStore('readwrite', (s) => done(s.delete(id)));
}
