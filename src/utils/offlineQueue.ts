import { DepartmentId, VoiceWasteUrgency } from '../types/clacket';

const DB_NAME = 'clacket_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'voice_waste_queue';

export interface OfflineVoiceQueueItem {
  id: string;
  projectId: string;
  title: string;
  transcript: string;
  department: DepartmentId;
  urgency: VoiceWasteUrgency;
  sceneNumber: string;
  source: 'voice' | 'text' | 'quick_text';
  createdByName: string;
  createdByUid: string;
  createdAtIso: string;
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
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
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function enqueueOfflineVoiceTask(item: OfflineVoiceQueueItem): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const raw = localStorage.getItem(STORE_NAME);
      const list = raw ? (JSON.parse(raw) as OfflineVoiceQueueItem[]) : [];
      list.push(item);
      localStorage.setItem(STORE_NAME, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export async function listOfflineVoiceQueue(): Promise<OfflineVoiceQueueItem[]> {
  try {
    const db = await openQueueDb();
    const items = await new Promise<OfflineVoiceQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineVoiceQueueItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items;
  } catch {
    try {
      const raw = localStorage.getItem(STORE_NAME);
      return raw ? (JSON.parse(raw) as OfflineVoiceQueueItem[]) : [];
    } catch {
      return [];
    }
  }
}

export async function removeOfflineVoiceQueueItem(id: string): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const raw = localStorage.getItem(STORE_NAME);
      const list = raw ? (JSON.parse(raw) as OfflineVoiceQueueItem[]) : [];
      localStorage.setItem(STORE_NAME, JSON.stringify(list.filter((i) => i.id !== id)));
    } catch {
      // Ignore storage fallback error
    }
  }
}
