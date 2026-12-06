import { useCallback, useEffect, useSyncExternalStore } from "react";

const STORAGE_KEY = "portfolio-theme";
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

const getStored = () => {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "dark" || v === "light" ? v : null;
  } catch { return null; }
};
const getSystemDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
const readTheme = () => (typeof window === "undefined" ? false : (getStored() ? getStored() === "dark" : getSystemDark()));

function applyDom(isDark, explicit = getStored()) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", explicit ?? "light dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isDark ? "#0b0f13" : "#f3f5f6");
}

function subscribe(listener) {
  listeners.add(listener);
  if (typeof window === "undefined") return () => listeners.delete(listener);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const onMedia = (e) => { if (!getStored()) { applyDom(e.matches, null); notify(); } };
  const onStorage = (e) => {
    if (e.key !== STORAGE_KEY) return;
    const stored = e.newValue === "dark" || e.newValue === "light" ? e.newValue : null;
    applyDom(stored ? stored === "dark" : getSystemDark(), stored);
    notify();
  };
  mq.addEventListener?.("change", onMedia);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    mq.removeEventListener?.("change", onMedia);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTheme() {
  const darkMode = useSyncExternalStore(subscribe, readTheme, () => false);
  useEffect(() => { applyDom(readTheme(), getStored()); }, [darkMode]);
  const toggleDarkMode = useCallback(() => {
    const nextDark = !readTheme();
    const nextStored = nextDark === getSystemDark() ? null : (nextDark ? "dark" : "light");
    try {
      if (nextStored) window.localStorage.setItem(STORAGE_KEY, nextStored);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {}
    applyDom(nextDark, nextStored);
    notify();
  }, []);
  return { darkMode, toggleDarkMode };
}
