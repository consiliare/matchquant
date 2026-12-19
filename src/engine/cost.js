/**
 * Research cost helpers. The server is the source of truth (report.cost and
 * health.spend); the estimate below is only a fallback for old reports.
 * Prices: claude-opus-5-5 list rates + $10 per 1k web searches.
 */
export const PRICES = { inputPerM: 4, outputPerM: 20, cacheReadPerM: 0.2, cacheWritePerM: 5, perSearch: 0.01 };
export const DEFAULT_KES_PER_USD = 130;

export function estimateCostUsd(meta) {
  if (!meta) return null;
  const n = (v) => Number(v) || 0;
  return (n(meta.inputTokens) * PRICES.inputPerM + n(meta.outputTokens) * PRICES.outputPerM
    + n(meta.cacheRead) * PRICES.cacheReadPerM + n(meta.cacheWrite) * PRICES.cacheWritePerM) / 1e6
    + n(meta.searches) * PRICES.perSearch;
}

/** Cost of one report in USD: server figure if present, else an estimate from usage. */
export function reportCostUsd(report) {
  if (!report || report.mock) return 0;
  if (report.cost && Number.isFinite(report.cost.usd)) return report.cost.usd;
  return estimateCostUsd(report.meta) || 0;
}

export function reportCostKes(report, kesPerUsd = DEFAULT_KES_PER_USD) {
  if (!report || report.mock) return 0;
  if (report.cost && Number.isFinite(report.cost.kes)) return report.cost.kes;
  return reportCostUsd(report) * kesPerUsd;
}

export function slateCost(fixtures, kesPerUsd = DEFAULT_KES_PER_USD) {
  let usd = 0, kes = 0, n = 0;
  for (const f of fixtures) {
    if (!f.research || f.research.mock) continue;
    usd += reportCostUsd(f.research);
    kes += reportCostKes(f.research, kesPerUsd);
    n += 1;
  }
  return { usd, kes, reports: n };
}

export const fmtUsd = (v) => (v == null ? '—' : v < 0.01 ? '<$0.01' : `$${v.toFixed(2)}`);
export const fmtKes = (v) => (v == null ? '—' : `KSh ${Math.round(v).toLocaleString()}`);
