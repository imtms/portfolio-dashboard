const previewData = {
  accounts: [
    { id: "aggregate", name: "All accounts" },
    { id: "long-term", name: "Long-term portfolio" },
    { id: "opportunistic", name: "Opportunistic account" },
  ],
  selectedAccountIds: ["aggregate", "long-term", "opportunistic"],
  stockHoldings: [
    { symbol: "BRK.B", name: "Berkshire Hathaway", netPerformancePercent: 0.1842, allocationInPercentage: 0.238 },
    { symbol: "AAPL", name: "Apple Inc.", netPerformancePercent: 0.1264, allocationInPercentage: 0.182 },
    { symbol: "MSFT", name: "Microsoft Corporation", netPerformancePercent: 0.0937, allocationInPercentage: 0.164 },
    { symbol: "VOO", name: "Vanguard S&P 500 ETF", netPerformancePercent: 0.0819, allocationInPercentage: 0.151 },
    { symbol: "NVDA", name: "NVIDIA Corporation", netPerformancePercent: 0.2841, allocationInPercentage: 0.102 },
    { symbol: "GOOGL", name: "Alphabet Inc.", netPerformancePercent: -0.0312, allocationInPercentage: 0.071 },
    { symbol: "TSM", name: "Taiwan Semiconductor", netPerformancePercent: 0.1176, allocationInPercentage: 0.052 },
    { symbol: "BND", name: "Vanguard Total Bond Market ETF", netPerformancePercent: -0.0084, allocationInPercentage: 0.04 },
  ],
  currencyHoldings: [
    { currency: "USD", percentage: 72.45 },
    { currency: "SGD", percentage: 12.2 },
    { currency: "HKD", percentage: 7.35 },
    { currency: "CNY", percentage: 4.6 },
    { currency: "EUR", percentage: 2.15 },
    { currency: "JPY", percentage: 1.25 },
  ],
  chart: [
    ["Jan 02", 0], ["Jan 16", 1.8], ["Feb 01", 1.1], ["Feb 15", 3.7], ["Mar 01", 2.9], ["Mar 15", 5.2], ["Apr 01", 4.4],
    ["Apr 15", 6.8], ["May 01", 7.5], ["May 15", 6.9], ["Jun 03", 9.2], ["Jun 17", 10.6], ["Jul 01", 9.8], ["Jul 15", 12.42],
  ].map(([date, netPerformanceInPercentage]) => ({ date, netPerformanceInPercentage })),
};

const finiteOr = (raw, fallback = 0) => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

function getHoldingQuantity(holding) {
  const raw = holding?.quantity ?? holding?.units ?? holding?.shares;
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function isActiveHolding(holding, valueInBaseCurrency) {
  const quantity = getHoldingQuantity(holding);
  return quantity !== null ? quantity !== 0 : valueInBaseCurrency !== 0;
}

const assetField = (holding, key) => holding?.assetProfile?.[key] ?? holding?.[key] ?? "";

const isLiquidity = (cls, sub) =>
  (cls && (cls === "LIQUIDITY" || (cls.length === 9 && String(cls).toUpperCase() === "LIQUIDITY"))) ||
  (sub && (sub === "CASH" || (sub.length === 4 && String(sub).toUpperCase() === "CASH")));

export function buildStockHoldings(holdings = []) {
  const result = [];
  for (let i = 0; i < holdings.length; i += 1) {
    const h = holdings[i];
    const value = finiteOr(h?.valueInBaseCurrency ?? h?.value, 0);
    if (!isActiveHolding(h, value)) continue;
    const ap = h?.assetProfile;
    const cls = ap?.assetClass ?? h?.assetClass ?? "";
    const sub = ap?.assetSubClass ?? h?.assetSubClass ?? "";
    if (isLiquidity(cls, sub)) continue;
    result.push({
      symbol: ap?.symbol ?? h?.symbol ?? "",
      name: ap?.name ?? h?.name ?? "",
      netPerformancePercent: finiteOr(h?.netPerformancePercent, 0),
      allocationInPercentage: finiteOr(h?.allocationInPercentage, 0),
    });
  }
  return result;
}

export function buildCurrencyHoldings(holdings = []) {
  const totals = new Map();
  let totalValue = 0;
  for (let i = 0; i < holdings.length; i += 1) {
    const h = holdings[i];
    const value = finiteOr(h?.valueInBaseCurrency ?? h?.value, 0);
    if (!isActiveHolding(h, value)) continue;
    const currency = assetField(h, "currency") || "UNKNOWN";
    totals.set(currency, (totals.get(currency) || 0) + value);
    totalValue += value;
  }
  const result = [];
  for (const [currency, bucketValue] of totals) {
    result.push({
      currency,
      percentage: totalValue > 0 ? (bucketValue / totalValue) * 100 : 0,
    });
  }
  return result;
}

export function getAvailableAccounts() {
  if (process.env.NODE_ENV === "development" && process.env.USE_MOCK_DATA === "true") return previewData.accounts;
  const raw = process.env.ACCOUNTS || "";
  if (!raw) return [];
  let accounts = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      accounts = parsed.filter(Boolean).map((item) => ({
        name: item.name || item.displayName || item.title || "",
        id: item.id || item.uuid || item.account || "",
      }));
    } else if (parsed && typeof parsed === "object") {
      accounts = Object.entries(parsed).map(([name, id]) => ({ name, id }));
    }
  } catch {
    accounts = raw.split(",").map((entry) => {
      const [name = "", id = ""] = entry.split(":");
      return { name: name.trim(), id: id.trim() };
    });
  }
  return accounts.filter((a) => a.id && a.name);
}

export function selectAccountIds(requested = [], accounts = getAvailableAccounts()) {
  const allowed = accounts.length > 0 ? new Set(accounts.map((a) => a.id)) : null;
  const valid = [];
  for (let i = 0; i < requested.length; i += 1) {
    const raw = requested[i];
    if (typeof raw !== "string") continue;
    const id = raw.trim();
    if (id && (!allowed || allowed.has(id))) valid.push(id);
  }
  return [...new Set(valid.length > 0 ? valid : accounts.map((a) => a.id))].sort();
}

async function fetchJson(endpoint, options) {
  const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(25000), ...options });
  if (!response.ok) {
    console.error(`Error: Upstream request failed, Status code: ${response.status}`);
    throw new Error(`Upstream request failed (${response.status})`);
  }
  return response.json();
}

export async function fetchPortfolioData(accountIds) {
  const accounts = getAvailableAccounts();
  if (process.env.NODE_ENV === "development" && process.env.USE_MOCK_DATA === "true") {
    return { ...previewData, selectedAccountIds: accountIds, updatedAt: new Date().toISOString() };
  }

  const { ACCESS_TOKEN, AUTH_API_ENDPOINT, HOLDINGS_API_ENDPOINT, PERFORMANCE_API_ENDPOINT } = process.env;
  if (!ACCESS_TOKEN || !AUTH_API_ENDPOINT || !HOLDINGS_API_ENDPOINT || !PERFORMANCE_API_ENDPOINT) {
    throw new Error("Missing environment variables");
  }

  const authData = await fetchJson(AUTH_API_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken: ACCESS_TOKEN }),
  });
  const jwtToken = authData?.authToken;
  if (!jwtToken) throw new Error("Failed to fetch JWT token");

  const withAccounts = (endpoint) => {
    const url = new URL(endpoint);
    if (accountIds.length > 0) url.searchParams.set("accounts", accountIds.join(","));
    return url.toString();
  };
  const headers = { Authorization: `Bearer ${jwtToken}`, "Content-Type": "application/json" };
  const [holdingsData, performanceData] = await Promise.all([
    fetchJson(withAccounts(HOLDINGS_API_ENDPOINT), { method: "GET", headers }),
    fetchJson(withAccounts(PERFORMANCE_API_ENDPOINT), { method: "GET", headers }),
  ]);
  if (!Array.isArray(holdingsData?.holdings) || !Array.isArray(performanceData?.chart)) {
    throw new Error("Invalid portfolio response");
  }

  return {
    stockHoldings: buildStockHoldings(holdingsData.holdings),
    currencyHoldings: buildCurrencyHoldings(holdingsData.holdings),
    chart: performanceData.chart.map((item) => ({
      date: item.date,
      netPerformanceInPercentage: finiteOr(item.netPerformanceInPercentage, 0) * 100,
    })),
    accounts,
    selectedAccountIds: accountIds,
    updatedAt: new Date().toISOString(),
  };
}
