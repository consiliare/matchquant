/** Pure pricing helpers shared by the Node server and the Cloudflare Worker. */

/** Cost per report in USD. claude-opus-5-5 list prices plus $10 per 1k web searches. */
export const PRICES = { inputPerM: 4, outputPerM: 20, cacheReadPerM: 0.2, cacheWritePerM: 5, perSearch: 0.01 };

export function reportCostUsd(meta = {}) {
  const n = (v) => Number(v) || 0;
  return (n(meta.inputTokens) * PRICES.inputPerM + n(meta.outputTokens) * PRICES.outputPerM
    + n(meta.cacheRead) * PRICES.cacheReadPerM + n(meta.cacheWrite) * PRICES.cacheWritePerM) / 1e6
    + n(meta.searches) * PRICES.perSearch;
}

export const makeUsdToKes = (rate) => (usd) => Math.round(usd * rate * 100) / 100;

export function dayKey(tz, d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
