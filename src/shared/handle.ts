// FA-2: the file handle lives in IndexedDB, because chrome.storage cannot hold it. Thin on purpose: no logic, so no unit test.
const DB = 'watchmark';
const STORE = 'handles';
const KEY = 'file';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, make: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = make(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadHandle(): Promise<FileSystemFileHandle | null> {
  return (await run<FileSystemFileHandle | undefined>('readonly', (s) => s.get(KEY))) ?? null;
}
export const storeHandle = (h: FileSystemFileHandle): Promise<void> => run('readwrite', (s) => s.put(h, KEY)).then(() => {});
export const forgetHandle = (): Promise<void> => run('readwrite', (s) => s.delete(KEY)).then(() => {});
