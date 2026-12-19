"use client";
// Small localStorage-backed state hook built on useSyncExternalStore, so the
// server render and first client render agree (server snapshot = fallback).
import { useCallback, useSyncExternalStore } from "react";

const EVENT = "local-storage-change";

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => { window.removeEventListener("storage", cb); window.removeEventListener(EVENT, cb); };
}

export function useLocalStorage(key: string, fallback: string): [string, (v: string) => void] {
  const value = useSyncExternalStore(subscribe, () => localStorage.getItem(key) ?? fallback, () => fallback);
  const set = useCallback((v: string) => { localStorage.setItem(key, v); window.dispatchEvent(new Event(EVENT)); }, [key]);
  return [value, set];
}
