import { useCallback, useEffect, useRef, useState } from "react";

const REQUEST_TIMEOUT_MS = 25_000;
const makeSignal = (ctrl) =>
  typeof AbortSignal !== "undefined" && typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.any([ctrl.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    : ctrl.signal;

export function usePortfolioData() {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const activeRequest = useRef(null);
  const requestId = useRef(0);
  const staleChecks = useRef(0);
  const selection = useRef([]);

  const loadDataForAccounts = useCallback(async (accountIds = [], { refresh = false, background = false } = {}) => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    const id = ++requestId.current;
    selection.current = accountIds;
    if (!background) staleChecks.current = 0;
    setIsLoading(!refresh && !background);
    setIsRefreshing(refresh || background);
    setError(null);

    try {
      const query = accountIds.length ? `?${new URLSearchParams({ accounts: accountIds.join(",") })}` : "";
      const response = await fetch(`/api/data${query}`, {
        method: refresh ? "POST" : "GET",
        cache: "no-store",
        signal: makeSignal(controller),
        ...(background ? { priority: "low" } : {}),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = await response.json();
      if (id !== requestId.current) return;
      setData(next);
      selection.current = next.selectedAccountIds || [];
      try { localStorage.setItem("selectedAccountIds", JSON.stringify(selection.current)); } catch {}
    } catch (err) {
      if (id !== requestId.current || (err?.name === "AbortError" && controller.signal.aborted)) return;
      setError(err?.name === "TimeoutError" ? "Portfolio data request timed out. Please try again." : "Unable to update portfolio data. Please try again.");
    } finally {
      if (id === requestId.current) { setIsLoading(false); setIsRefreshing(false); }
    }
  }, []);

  const cancelLoad = useCallback(() => {
    ++requestId.current;
    activeRequest.current?.abort();
  }, []);

  useEffect(() => {
    let persisted = [];
    try {
      const saved = JSON.parse(localStorage.getItem("selectedAccountIds"));
      if (Array.isArray(saved)) persisted = saved.filter((id) => typeof id === "string");
    } catch {}
    let active = true;
    queueMicrotask(() => { if (active) loadDataForAccounts(persisted); });
    return () => { active = false; cancelLoad(); };
  }, [cancelLoad, loadDataForAccounts]);

  useEffect(() => {
    if (!data?.isStale || error || isLoading || isRefreshing || staleChecks.current >= 12) return undefined;
    const timer = setTimeout(() => { ++staleChecks.current; loadDataForAccounts(selection.current, { background: true }); }, 5000);
    return () => clearTimeout(timer);
  }, [data, error, isLoading, isRefreshing, loadDataForAccounts]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible" || isLoading || isRefreshing) return;
      staleChecks.current = 0;
      loadDataForAccounts(selection.current, { background: true });
    };
    const timer = setInterval(check, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [isLoading, isRefreshing, loadDataForAccounts]);

  const refreshData = useCallback(() => loadDataForAccounts(selection.current, { refresh: true }), [loadDataForAccounts]);

  return {
    stockHoldings: data?.stockHoldings || [],
    currencyHoldings: data?.currencyHoldings || [],
    chart: data?.chart || [],
    accounts: data?.accounts || [],
    selectedAccountIds: data?.selectedAccountIds || [],
    updatedAt: data?.updatedAt,
    isStale: data?.isStale || false,
    isLoading,
    isRefreshing,
    error,
    loadDataForAccounts,
    refreshData,
  };
}
