"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_CHANGE_EVENT = "ordersaathi-storage-change";

function subscribeToKey(key: string, callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === key) {
      callback();
    }
  };
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<{ key?: string }>).detail;
    if (!detail?.key || detail.key === key) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(STORAGE_CHANGE_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STORAGE_CHANGE_EVENT, onCustom);
  };
}

export function readStorage(key: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  try {
    const val = window.localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

export function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
    window.dispatchEvent(new CustomEvent(STORAGE_CHANGE_EVENT, { detail: { key } }));
  } catch {
    // Ignore quota or storage restriction errors cleanly
  }
}

export function useLocalStorageValue(key: string, fallback = ""): [string, (next: string) => void] {
  const value = useSyncExternalStore(
    (cb) => subscribeToKey(key, cb),
    () => readStorage(key, fallback),
    () => fallback,
  );

  const setValue = useCallback(
    (next: string) => {
      writeStorage(key, next);
    },
    [key],
  );

  return [value, setValue];
}

export function useBooleanFlag(key: string, defaultValue = false): [boolean, (next: boolean) => void] {
  const [raw, setRaw] = useLocalStorageValue(key, defaultValue ? "true" : "false");
  const flag = raw === "true";
  const setFlag = useCallback((next: boolean) => setRaw(next ? "true" : "false"), [setRaw]);
  return [flag, setFlag];
}
