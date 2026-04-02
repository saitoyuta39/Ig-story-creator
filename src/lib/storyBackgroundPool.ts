import type { AccountProfile, LaunchPhase } from "@/types";
import { ALL_LAUNCH_PHASES } from "@/types";

const DB_NAME = "instagram-story-creator-story-bgs";
const DB_VERSION = 1;
const STORE = "pools";

type PoolPayload = {
  fingerprint: string;
  /** 各フェーズの PNG 等 Blob（structured clone） */
  blobsByPhase: Partial<Record<LaunchPhase, Blob[]>>;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error("indexedDB open failed"));
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
  });
}

export function accountProfileFingerprint(profile: AccountProfile): string {
  return `${profile.username}|${profile.analyzedAt}`;
}

function poolKey(projectId: string): string {
  return `bg-pool:${projectId}`;
}

export async function loadStoryBackgroundPool(
  projectId: string,
  profile: AccountProfile
): Promise<Partial<Record<LaunchPhase, string[]>> | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  const fingerprint = accountProfileFingerprint(profile);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    tx.onerror = () => reject(tx.error ?? new Error("get failed"));
    const r = tx.objectStore(STORE).get(poolKey(projectId));
    r.onsuccess = () => {
      const raw = r.result as PoolPayload | undefined;
      if (!raw || raw.fingerprint !== fingerprint) {
        resolve(null);
        return;
      }
      const out: Partial<Record<LaunchPhase, string[]>> = {};
      for (const phase of ALL_LAUNCH_PHASES) {
        const blobs = raw.blobsByPhase[phase];
        if (blobs?.length) {
          out[phase] = blobs.map((b) => URL.createObjectURL(b));
        }
      }
      resolve(out);
    };
  });
}

export async function saveStoryBackgroundPool(
  projectId: string,
  profile: AccountProfile,
  blobsByPhase: Partial<Record<LaunchPhase, Blob[]>>
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  const payload: PoolPayload = {
    fingerprint: accountProfileFingerprint(profile),
    blobsByPhase,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("put failed"));
    tx.objectStore(STORE).put(payload, poolKey(projectId));
  });
}

export async function clearStoryBackgroundPool(projectId: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("delete failed"));
    tx.objectStore(STORE).delete(poolKey(projectId));
  });
}
