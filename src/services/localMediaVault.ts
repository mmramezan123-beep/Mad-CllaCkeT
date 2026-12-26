/**
 * IndexedDB Local Media Vault for Clacket V3.
 * Stores real large media files (MP4/WebM dailies, PDFs, location/continuity/receipt photos)
 * locally in the browser for instant offline on-set playback without hitting Firestore's 1MB doc limit.
 */

const DB_NAME = 'clacket_media_vault_v3';
const STORE_NAME = 'files';
const DB_VERSION = 1;

export interface StoredMediaRecord {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  savedAtIso: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB در این مرورگر در دسترس نیست.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('خطا در باز کردن مخزن فایل محلی'));
  });
}

export async function saveLocalMediaFile(file: File): Promise<{
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  objectUrl: string;
}> {
  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const db = await openVaultDb();
  const record: StoredMediaRecord = {
    id,
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    sizeBytes: file.size,
    blob: file,
    savedAtIso: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره فایل در مخزن محلی'));
  });
  db.close();

  const objectUrl = URL.createObjectURL(file);
  return {
    id,
    name: record.name,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    objectUrl,
  };
}

export async function getLocalMediaRecord(id: string): Promise<StoredMediaRecord | null> {
  if (!id) return null;
  try {
    const db = await openVaultDb();
    const record = await new Promise<StoredMediaRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredMediaRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function resolveLocalMediaObjectUrl(id?: string): Promise<string | null> {
  if (!id) return null;
  const rec = await getLocalMediaRecord(id);
  if (!rec) return null;
  return URL.createObjectURL(rec.blob);
}

export async function deleteLocalMediaFile(id: string): Promise<void> {
  if (!id) return;
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}
