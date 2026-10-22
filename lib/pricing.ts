import type {
  Currency,
  Offer,
  RateTier,
  Model,
  Mode,
  Feature,
} from './catalog';
import { comparableBenchmark } from './benchmarks.ts';
import fxSnapshot from '../data/fx.json' with { type: 'json' };
export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  promptTokens: number;
  cacheDuration: 'default' | '1h';
  fx: number;
  currency: Currency;
}
export interface Estimate {
  total: number | null;
  tier: RateTier | null;
  reason: string | null;
  parts: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
  } | null;
}
export const defaultUsage: Usage = {
  input: 1,
  output: 1,
  cacheRead: 0,
  cacheWrite: 0,
  promptTokens: 8000,
  cacheDuration: 'default',
  fx: fxSnapshot.usdCny,
  currency: 'CNY',
};
export function validUsage(u: Usage): boolean {
  return (
    [u.input, u.output, u.cacheRead, u.cacheWrite, u.promptTokens].every(
      (v) => Number.isFinite(v) && v >= 0,
    ) &&
    Number.isInteger(u.promptTokens) &&
    Number.isFinite(u.fx) &&
    u.fx > 0
  );
}
export function convert(
  value: number | null,
  from: Currency,
  to: Currency,
  fx: number,
): number | null {
  if (
    value === null ||
    !Number.isFinite(value) ||
    !Number.isFinite(fx) ||
    fx <= 0
  )
    return null;
  const converted =
    from === to ? value : from === 'USD' ? value * fx : value / fx;
  return Number.isFinite(converted) ? converted : null;
}
export function selectTier(
  offer: Offer,
  promptTokens: number,
): RateTier | null {
  return (
    offer.tiers.find(
      (t) =>
        promptTokens >= t.from && (t.upTo === null || promptTokens <= t.upTo),
    ) ?? null
  );
}
export function estimate(offer: Offer, u: Usage): Estimate {
  const tier = selectTier(offer, u.promptTokens);
  const fail = (reason: string): Estimate => ({
    total: null,
    tier,
    reason,
    parts: null,
  });
  if (!validUsage(u)) return fail('请输入有效的用量和汇率');
  if (!offer.verified)
    return fail(
      offer.priceKind === 'starting' ? '参考起价 · 档位待核验' : '报价待核验',
    );
  const max = offer.maxInput ?? offer.context;
  if (max !== null && u.promptTokens > max)
    return fail('超出已核验输入／上下文上限');
  if (!tier) return fail('该上下文档位暂无已核验价格');
  const write = u.cacheDuration === '1h' ? tier.cacheWrite1h : tier.cacheWrite;
  const pairs = [
    ['input', u.input, tier.input],
    ['output', u.output, tier.output],
    ['cacheRead', u.cacheRead, tier.cacheRead],
    ['cacheWrite', u.cacheWrite, offer.cacheWriteUnverified ? null : write],
  ] as const;
  const labels = {
    input: '普通输入',
    output: '计费输出',
    cacheRead: '缓存读取',
    cacheWrite: '缓存写入',
  };
  const parts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const [key, quantity, price] of pairs) {
    if (quantity > 0 && price === null)
      return fail(`${labels[key]}单价未核验或不适用`);
    const part =
      quantity === 0
        ? 0
        : convert(quantity * price!, offer.currency, u.currency, u.fx);
    if (part === null) return fail('用量超出可计算范围');
    parts[key] = part;
  }
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total)) return fail('用量超出可计算范围');
  return { total, tier, reason: null, parts };
}
export type SortKey =
  | 'cost'
  | 'input'
  | 'output'
  | 'cacheRead'
  | 'context'
  | 'score'
  | 'speed';
export interface Filters {
  query: string;
  vendor: string;
  channel: string;
  feature: Feature;
  mode: Mode;
  verifiedOnly: boolean;
  sort: SortKey;
  direction: 'asc' | 'desc';
}
export const defaultFilters: Filters = {
  query: '',
  vendor: 'all',
  channel: 'all',
  feature: 'all',
  mode: 'standard',
  verifiedOnly: false,
  sort: 'cost',
  direction: 'asc',
};
export interface ResultRow {
  offer: Offer;
  model: Model;
  estimate: Estimate;
}
export function sortValue(r: ResultRow, key: SortKey, u: Usage): number | null {
  switch (key) {
    case 'cost':
      return r.estimate.total;
    case 'context':
      return r.offer.context;
    case 'score':
      return comparableBenchmark(r.model)?.score ?? null;
    case 'speed':
      return comparableBenchmark(r.model)?.speed ?? null;
    default:
      return convert(
        r.offer.verified ? (r.estimate.tier?.[key] ?? null) : null,
        r.offer.currency,
        u.currency,
        u.fx,
      );
  }
}
export function compareNullable(
  a: number | null,
  b: number | null,
  direction: 'asc' | 'desc',
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return direction === 'asc' ? a - b : b - a;
}
export function buildRows(
  offers: Offer[],
  models: Model[],
  f: Filters,
  u: Usage,
): ResultRow[] {
  const map = new Map(models.map((m) => [m.id, m]));
  const query = f.query.trim().toLocaleLowerCase();
  return offers
    .flatMap((o) => {
      const m = map.get(o.modelId);
      if (!m) return [];
      if (
        o.mode !== f.mode ||
        (f.vendor !== 'all' && f.vendor !== m.vendor) ||
        (f.channel !== 'all' && f.channel !== o.channel) ||
        (f.verifiedOnly && !o.verified)
      )
        return [];
      if (
        query &&
        ![m.name, m.id, m.vendor, o.provider, o.apiModel ?? '', o.route ?? '']
          .join(' ')
          .toLocaleLowerCase()
          .includes(query)
      )
        return [];
      if (
        f.feature !== 'all' &&
        (o.features?.[f.feature] ?? m[f.feature]) !== true
      )
        return [];
      return [{ offer: o, model: m, estimate: estimate(o, u) }];
    })
    .sort(
      (a, b) =>
        compareNullable(
          sortValue(a, f.sort, u),
          sortValue(b, f.sort, u),
          f.direction,
        ) ||
        a.model.name.localeCompare(b.model.name) ||
        a.offer.id.localeCompare(b.offer.id),
    );
}
export function formatMoney(n: number | null, currency: Currency): string {
  if (n === null || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: n !== 0 && Math.abs(n) < 1 ? 4 : 2,
  }).format(n);
}
export function formatTokens(n: number | null): string {
  if (n === null) return '待核验';
  if (n >= 1000000) return `${+(n / 1000000).toFixed(2)}M`;
  return `${+(n / 1000).toFixed(1)}K`;
}

// Capabilities are unique model references; route-specific context is kept in the price view.
export function buildModelRows(rows: ResultRow[], f: Filters): ResultRow[] {
  const seen = new Set<string>();
  const unique = rows.filter((r) => {
    if (seen.has(r.model.id)) return false;
    seen.add(r.model.id);
    return true;
  });
  return f.sort === 'context'
    ? unique.sort(
        (a, b) =>
          compareNullable(a.model.context, b.model.context, f.direction) ||
          a.model.name.localeCompare(b.model.name),
      )
    : unique;
}

// Quote identity persists across billing modes without silently switching providers.
export function calculatorRouteKey(offer: Offer): string {
  return JSON.stringify([
    offer.channel,
    offer.provider,
    offer.region,
    offer.apiModel,
    offer.route ?? '',
  ]);
}
export function pickCalculatorRow(
  rows: ResultRow[],
  modelId: string,
  routeKey = 'auto',
): ResultRow | null {
  const candidates = rows.filter(
    (r) =>
      (modelId === 'auto'
        ? r.estimate.total !== null
        : r.model.id === modelId) &&
      (routeKey === 'auto' || calculatorRouteKey(r.offer) === routeKey),
  );
  return (
    candidates.sort(
      (a, b) =>
        compareNullable(a.estimate.total, b.estimate.total, 'asc') ||
        a.offer.id.localeCompare(b.offer.id),
    )[0] ?? null
  );
}
