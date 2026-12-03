// Áudios gravados por VISITANTES de um link publicado. Visitante não tem conta, então o áudio não vai para o Storage da dona:
// fica só neste aparelho, no IndexedDB (aguenta arquivos grandes, ao contrário do localStorage, que enche rápido).
// O comentário guarda apenas o id do áudio; quem toca busca o arquivo aqui.

const DB_NAME = "mednotes-note-audio";
const STORE = "audios";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("sem armazenamento local"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("indexeddb"));
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    const fail = () => {
      db.close();
      reject(tx.error ?? new Error("indexeddb"));
    };
    tx.onerror = fail;
    tx.onabort = fail;
  });
}

export async function putLocalAudio(id: string, blob: Blob): Promise<void> {
  await run("readwrite", (s) => s.put(blob, id));
}

export async function getLocalAudio(id: string): Promise<Blob | null> {
  const value = await run<unknown>("readonly", (s) => s.get(id));
  return value instanceof Blob ? value : null;
}

export async function deleteLocalAudio(id: string): Promise<void> {
  await run("readwrite", (s) => s.delete(id));
}
