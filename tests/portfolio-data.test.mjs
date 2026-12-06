import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  buildCurrencyHoldings,
  buildStockHoldings,
  getAvailableAccounts,
  selectAccountIds,
} from "../src/lib/portfolioData.js";

const originalEnv = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

test("buildStockHoldings excludes liquidity, cash, and zero-quantity sold positions", () => {
  const holdings = [
    {
      assetProfile: { assetClass: "EQUITY", assetSubClass: "STOCK", symbol: "AAPL", name: "Apple Inc", currency: "USD" },
      allocationInPercentage: 0.5,
      netPerformancePercent: 0.12,
      valueInBaseCurrency: 1000,
    },
    {
      assetProfile: { assetClass: "LIQUIDITY", assetSubClass: "CASH", symbol: "USD", name: "USD", currency: "USD" },
      allocationInPercentage: -0.1,
      netPerformancePercent: -0.2,
      valueInBaseCurrency: 500,
    },
    {
      assetProfile: { assetClass: "EQUITY", assetSubClass: "STOCK", symbol: "MSFT", name: "Microsoft", currency: "USD" },
      allocationInPercentage: 0.3,
      netPerformancePercent: 0.08,
      valueInBaseCurrency: 600,
    },
    {
      assetProfile: { assetClass: "EQUITY", assetSubClass: "STOCK", symbol: "SOLD.SZ", name: "Sold position", currency: "USD" },
      allocationInPercentage: 0,
      netPerformancePercent: 0.25,
      quantity: 0,
      valueInBaseCurrency: 0,
    },
  ];

  assert.deepEqual(buildStockHoldings(holdings), [
    { symbol: "AAPL", name: "Apple Inc", netPerformancePercent: 0.12, allocationInPercentage: 0.5 },
    { symbol: "MSFT", name: "Microsoft", netPerformancePercent: 0.08, allocationInPercentage: 0.3 },
  ]);
});

test("buildCurrencyHoldings groups active positions including liquidity and ignores sold positions", () => {
  const holdings = [
    { assetProfile: { currency: "USD", assetClass: "EQUITY" }, valueInBaseCurrency: 1000 },
    { assetProfile: { currency: "USD", assetClass: "LIQUIDITY" }, valueInBaseCurrency: 500 },
    { assetProfile: { currency: "EUR", assetClass: "EQUITY" }, valueInBaseCurrency: 500 },
    { assetProfile: { currency: "HKD", assetClass: "EQUITY" }, quantity: 0, valueInBaseCurrency: 999 },
  ];

  assert.deepEqual(buildCurrencyHoldings(holdings), [
    { currency: "USD", percentage: 75 },
    { currency: "EUR", percentage: 25 },
  ]);
});

test("getAvailableAccounts supports JSON array, JSON map, and Name:id CSV fallback", () => {
  process.env.NODE_ENV = "production";
  process.env.USE_MOCK_DATA = "false";

  process.env.ACCOUNTS = JSON.stringify([{ name: "Core", uuid: "acc-1" }, { displayName: "Sat", id: "acc-2" }]);
  assert.deepEqual(getAvailableAccounts(), [
    { name: "Core", id: "acc-1" },
    { name: "Sat", id: "acc-2" },
  ]);

  process.env.ACCOUNTS = JSON.stringify({ Main: "u-1", Alt: "u-2" });
  assert.deepEqual(getAvailableAccounts(), [
    { name: "Main", id: "u-1" },
    { name: "Alt", id: "u-2" },
  ]);

  process.env.ACCOUNTS = "First:a, Second:b";
  assert.deepEqual(getAvailableAccounts(), [
    { name: "First", id: "a" },
    { name: "Second", id: "b" },
  ]);
});

test("selectAccountIds canonicalizes, deduplicates, and falls back to all accounts", () => {
  const accounts = [{ name: "First", id: "b" }, { name: "Second", id: "a" }];
  assert.deepEqual(selectAccountIds(["b", "a", "a"], accounts), ["a", "b"]);
  assert.deepEqual(selectAccountIds(["unknown"], accounts), ["a", "b"]);
  assert.deepEqual(selectAccountIds(["b", "unknown"], accounts), ["b"]);
});
