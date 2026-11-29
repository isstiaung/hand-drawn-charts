import { create } from "zustand";
import type { StateStorage } from "zustand/middleware";

/**
 * Whether the chart is being saved between visits.
 *
 *   saving ⇄ unsaved
 *
 * It goes `unsaved` when the browser blocks site data (touching
 * localStorage throws) or a write fails (storage full), and back to
 * `saving` when a write succeeds. Meanwhile the chart lives in memory for
 * the session instead of the app failing to start.
 */
export type StorageStatus = "saving" | "unsaved";

export const useStorageStatus = create<{ status: StorageStatus }>(() => ({
  status: "saving",
}));

function setStatus(status: StorageStatus) {
  if (useStorageStatus.getState().status !== status) {
    useStorageStatus.setState({ status });
  }
}

// Keys whose last write failed. Several stores share this storage (the open
// chart, My Charts), so one key's write succeeding mustn't hide another's
// failing: it's "saving" only once none is failing
const failing = new Set<string>();

function wrote(name: string, ok: boolean) {
  if (ok) failing.delete(name);
  else failing.add(name);
  setStatus(failing.size ? "unsaved" : "saving");
}

function memoryStorage(): StateStorage {
  const items = new Map<string, string>();
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => {
      items.set(name, value);
    },
    removeItem: (name) => {
      items.delete(name);
    },
  };
}

/** LocalStorage where the browser allows it, memory where it doesn't; never throws. */
export function chartStorage(): StateStorage {
  const memory = memoryStorage();
  // Prerendering on the server: nothing to save to, and nothing to report
  if (typeof window === "undefined") return memory;

  let local: Storage;
  try {
    local = window.localStorage;
  } catch {
    setStatus("unsaved");
    return memory;
  }

  return {
    getItem: (name) => {
      try {
        return local.getItem(name);
      } catch {
        setStatus("unsaved");
        return memory.getItem(name);
      }
    },
    setItem: (name, value) => {
      try {
        local.setItem(name, value);
        wrote(name, true);
      } catch {
        wrote(name, false);
        memory.setItem(name, value);
      }
    },
    removeItem: (name) => {
      try {
        local.removeItem(name);
      } catch {
        memory.removeItem(name);
      }
    },
  };
}
