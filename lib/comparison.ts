import type { Model, Offer, Source, Mode } from './catalog';
import { calculatorRouteKey } from './pricing.ts';

export const COMPARISON_LIMIT = 4;
export const BENCHMARK_VERSION = 'AA Intelligence Index v4.2';
export function validComparison(ids: string[], models: Model[]): boolean {
  return (
    ids.length >= 2 &&
    ids.length <= COMPARISON_LIMIT &&
    new Set(ids).size === ids.length &&
    ids.every((id) => models.some((m) => m.id === id))
  );
}
export function comparisonRoutes(offers: Offer[], modelId: string): Offer[] {
  const routes = new Map<string, Offer>();
  for (const offer of offers.filter((o) => o.modelId === modelId)) {
    const key = calculatorRouteKey(offer);
    const current = routes.get(key);
    if (!current || (offer.mode === 'standard' && current.mode !== 'standard'))
      routes.set(key, offer);
  }
  return [...routes.values()].sort(
    (a, b) =>
      Number(b.channel === 'official') - Number(a.channel === 'official'),
  );
}
export function comparisonOffer(
  offers: Offer[],
  modelId: string,
  routeKey: string,
  mode: Mode,
): Offer | null {
  return (
    offers.find(
      (o) =>
        o.modelId === modelId &&
        calculatorRouteKey(o) === routeKey &&
        o.mode === mode,
    ) ?? null
  );
}
export function comparableBenchmark(model: Model) {
  const b = model.benchmark;
  return b?.eligible && b.version === BENCHMARK_VERSION ? b : null;
}
export function hasDifference(values: unknown[]): boolean {
  return new Set(values.map((value) => JSON.stringify(value ?? null))).size > 1;
}
export function channelDestination(
  offer: Offer,
  sources: Source[],
): { url: string; label: string } | null {
  if (offer.channel === 'openrouter') {
    const source = sources.find(
      (s) =>
        offer.sourceIds.includes(s.id) &&
        s.url.startsWith('https://openrouter.ai/api/v1/models/'),
    );
    if (source) {
      const slug = new URL(source.url).pathname
        .replace('/api/v1/models/', '')
        .replace(/\/endpoints$/, '');
      return { url: `https://openrouter.ai/${slug}`, label: '查看渠道模型页' };
    }
  }
  const source = offer.sourceIds
    .map((id) => sources.find((s) => s.id === id))
    .find((s) => s?.url.startsWith('https://'));
  return source ? { url: source.url, label: '查看渠道定价与说明' } : null;
}
