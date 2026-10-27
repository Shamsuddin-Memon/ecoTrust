/**
 * Offline field-data capture queue (scope: Field Data Capture -
 * "Offline data entry with synchronization facility").
 *
 * Field teams often work without connectivity. Submissions (form values +
 * photo/video files) are stored in IndexedDB and synchronised to the API
 * when the device is back online - automatically on the browser `online`
 * event or manually from the sync pill in the top bar.
 */
import api from './api';

const DB_NAME = 'ecotrust-offline';
const STORE = 'field-queue';
const EVENT = 'ecotrust:offline-changed';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB not available'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    const out = fn(store);
    t.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

function emit() {
  window.dispatchEvent(new Event(EVENT));
}

export const OFFLINE_EVENT = EVENT;

export function isNetworkError(err) {
  return !err?.response && (err?.code === 'ERR_NETWORK' || /network/i.test(err?.message || '') || !navigator.onLine);
}

/** Queue a field submission. `files` is a FileList/array of File objects. */
export async function enqueueSubmission({ projectId, projectTitle, treeCount, latitude, longitude, files }) {
  const db = await openDb();
  const item = {
    projectId, projectTitle, treeCount, latitude, longitude,
    capturedAt: new Date().toISOString(),
    files: [...files].slice(0, 10).map((f) => ({ name: f.name, type: f.type, blob: f })),
  };
  await tx(db, 'readwrite', (s) => s.add(item));
  emit();
  return item;
}

export async function listQueue() {
  try {
    const db = await openDb();
    return (await tx(db, 'readonly', (s) => s.getAll())) || [];
  } catch { return []; }
}

export async function removeQueued(id) {
  const db = await openDb();
  await tx(db, 'readwrite', (s) => s.delete(id));
  emit();
}

export async function queueCount() {
  return (await listQueue()).length;
}

/** Upload every queued submission. Resolves with per-item results. */
export async function syncQueue(onProgress) {
  const items = await listQueue();
  const results = [];
  for (const item of items) {
    const fd = new FormData();
    fd.append('projectId', item.projectId);
    fd.append('treeCount', item.treeCount);
    fd.append('latitude', item.latitude);
    fd.append('longitude', item.longitude);
    fd.append('capturedAt', item.capturedAt);
    item.files.forEach((f) => fd.append('images', new File([f.blob], f.name, { type: f.type })));
    try {
      const res = await api.post('/plantations', fd);
      await removeQueued(item.id);
      results.push({ ok: true, item, plantation: res.data.plantation, message: res.data.message });
    } catch (err) {
      const message = err?.response?.data?.message || err.message;
      // validation errors will never succeed - drop them so the queue does not stall
      if (err?.response && err.response.status >= 400 && err.response.status < 500) await removeQueued(item.id);
      results.push({ ok: false, item, message });
      if (isNetworkError(err)) break; // still offline - stop and retry later
    }
    onProgress?.(results);
  }
  emit();
  return results;
}
