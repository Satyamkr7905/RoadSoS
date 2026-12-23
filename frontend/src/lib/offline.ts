/**
 * Offline emergency queue.
 *
 * When the device has no network, SOS reports are stored in IndexedDB and
 * automatically replayed once connectivity returns. This is the web equivalent
 * of the Flutter hive/sqflite offline mode from the spec.
 */

import { useEffect, useState } from "react";
import { api } from "./api";

const DB_NAME = "roadsos";
const STORE = "pending_sos";
const DB_VERSION = 1;

export interface PendingSOS {
  id: string;
  createdAt: number;
  payload: {
    description: string;
    location?: { lat: number; lng: number };
    location_text?: string;
    reporter_phone?: string;
    source?: "voice" | "text" | "vision" | "auto";
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueSOS(payload: PendingSOS["payload"]): Promise<PendingSOS> {
  const item: PendingSOS = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    payload,
  };
  await tx("readwrite", (s) => s.put(item));
  return item;
}

export async function getQueued(): Promise<PendingSOS[]> {
  try {
    const all = await tx<PendingSOS[]>("readonly", (s) => s.getAll());
    return all || [];
  } catch {
    return [];
  }
}

async function remove(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
}

/** Try to send everything queued. Returns the number successfully flushed. */
export async function flushQueue(): Promise<number> {
  const items = await getQueued();
  let sent = 0;
  for (const item of items) {
    try {
      await api.reportIncident(item.payload);
      await remove(item.id);
      sent++;
    } catch {
      // Still offline / server down — stop and retry later.
      break;
    }
  }
  if (sent > 0) {
    window.dispatchEvent(new CustomEvent("roadsos:flushed", { detail: { sent } }));
  }
  return sent;
}

/** React hook exposing online status + pending count, with auto-flush. */
export function useOfflineQueue() {
  const [online, setOnline] = useState<boolean>(navigator.onLine);
  const [pending, setPending] = useState<number>(0);

  async function refreshPending() {
    setPending((await getQueued()).length);
  }

  useEffect(() => {
    refreshPending();
    const goOnline = async () => {
      setOnline(true);
      await flushQueue();
      await refreshPending();
    };
    const goOffline = () => setOnline(false);
    const onFlushed = () => refreshPending();
    const onQueued = () => refreshPending();

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    window.addEventListener("roadsos:flushed", onFlushed);
    window.addEventListener("roadsos:queued", onQueued);

    // Attempt a flush on mount in case items are pending from a previous session.
    if (navigator.onLine) flushQueue().then(refreshPending);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("roadsos:flushed", onFlushed);
      window.removeEventListener("roadsos:queued", onQueued);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { online, pending, refreshPending };
}
