import test from 'node:test';
import { videoPricePerSecond, type VideoConversion } from '../lib/video-pricing.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  estimate,
  selectTier,
  convert,
  compareNullable,
  buildRows,
  buildModelRows,
  calculatorRouteKey,
  pickCalculatorRow,
  defaultFilters,
  defaultUsage,
  validUsage,
  sortValue,
} from '../lib/pricing.ts';
import {
  validComparison,
  comparisonRoutes,
  comparisonOffer,
  comparableBenchmark,
  hasDifference,
  channelDestination,
  BENCHMARK_VERSION,
} from '../lib/comparison.ts';
import type { Catalog, Offer } from '../lib/catalog.ts';
const read = (name: string) =>
  JSON.parse(
    readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'),
  ) as unknown;
const data = {
  ...(read('snapshot') as object),
  models: read('models'),
  offers: read('offers'),
  sources: read('sources'),
  fx: read('fx'),
} as Catalog;
const usage = { ...defaultUsage, currency: 'USD' as const };
const official = (name: string, mode = 'standard') =>
  data.offers.find(
    (o) => o.modelId === name && o.channel === 'official' && o.mode === mode,
  )!;
const sonnet = official('anthropic/claude-sonnet-5');
await test('ordinary input and billable output count once', () =>
  assert.equal(estimate(sonnet, usage).total, 12));
await test('four token classes are independent, including 1h cache', () => {
  assert.deepEqual(
    estimate(sonnet, {
      ...usage,
      input: 2,
      output: 3,
      cacheRead: 4,
      cacheWrite: 5,
    }).parts,
    { input: 4, output: 30, cacheRead: 0.8, cacheWrite: 12.5 },
  );
  assert.equal(
    estimate(sonnet, {
      ...usage,
      input: 0,
      output: 0,
      cacheWrite: 1,
      cacheDuration: '1h',
    }).total,
    4,
  );
});
await test('long context is based on one request, with exact boundaries', () => {
  const o = official('openai/gpt-6-astra');
  assert.equal(
    estimate(o, { ...usage, input: 100, promptTokens: 272000 }).total,
    1050,
  );
  assert.equal(estimate(o, { ...usage, promptTokens: 272001 }).total, 95);
  const grok = official('x-ai/grok-4.6');
  assert.equal(selectTier(grok, 199999)?.input, 2);
  assert.equal(selectTier(grok, 200000)?.input, 4);
  const qwen = official('qwen/qwen3.7-plus');
  assert.equal(selectTier(qwen, 256000)?.input, 1.6);
  assert.equal(selectTier(qwen, 256001)?.input, 4.8);
  const gemini = official('google/gemini-3.1-pro-preview');
  assert.equal(selectTier(gemini, 200000)?.output, 12);
  assert.equal(selectTier(gemini, 200001)?.output, 18);
  const minimax = data.offers.find(
    (o) => o.id === 'minimax/minimax-m3::official::41',
  )!;
  assert.equal(selectTier(minimax, 512000)?.input, 0.3);
  assert.equal(
    estimate(minimax, { ...usage, promptTokens: 512001 }).total,
    null,
  );
  assert.equal(
    estimate(minimax, { ...usage, promptTokens: 524288 }).total,
    null,
  );
  assert.equal(selectTier(minimax, 524289)?.input, 0.6);
});
await test('zero use does not require unused cache prices; unknown used prices block estimates', () => {
  const known = official('qwen/qwen3.8-flash');
  const o = {
    ...known,
    tiers: known.tiers.map((t) => ({
      ...t,
      cacheRead: null,
      cacheWrite: null,
    })),
  };
  assert.equal(estimate(o, { ...usage, input: 0, output: 0 }).total, 0);
  assert.equal(estimate(o, { ...usage, cacheRead: 1 }).total, null);
  assert.equal(estimate(o, { ...usage, cacheWrite: 1 }).total, null);
  assert.equal(
    estimate(sonnet, { ...usage, cacheWrite: 0, cacheDuration: '1h' }).total,
    12,
  );
});
await test('unknown tiers and model limits never silently use cheaper rates', () => {
  assert.equal(estimate({ ...sonnet, maxInput: 100 }, usage).total, null);
  assert.equal(
    estimate({ ...sonnet, tiers: [{ ...sonnet.tiers[0], upTo: 100 }] }, usage)
      .total,
    null,
  );
  assert.equal(
    estimate(
      { ...sonnet, cacheWriteUnverified: true },
      { ...usage, cacheWrite: 1 },
    ).total,
    null,
  );
});
await test('invalid, blank and enormous inputs do not produce a price', () => {
  for (const bad of [-1, NaN, Infinity])
    assert.equal(estimate(sonnet, { ...usage, input: bad }).total, null);
  assert.equal(validUsage({ ...usage, promptTokens: 3.5 }), false);
  assert.equal(validUsage({ ...usage, fx: 0 }), false);
  assert.equal(
    estimate(sonnet, { ...usage, output: Number.MAX_VALUE }).total,
    null,
  );
});
await test('FX conversion preserves original currency and reverses correctly', () => {
  assert.equal(convert(2, 'USD', 'CNY', 7), 14);
  assert.equal(convert(14, 'CNY', 'USD', 7), 2);
  assert.equal(convert(2, 'USD', 'USD', 7), 2);
  assert.equal(convert(null, 'USD', 'CNY', 7), null);
  assert.equal(
    estimate(sonnet, { ...usage, currency: 'CNY', fx: 7 }).total,
    84,
  );
  assert.equal(data.fx.usdCny, data.fx.eurCny / data.fx.eurUsd);
  assert.equal(
    estimate(sonnet, defaultUsage).total,
    estimate(sonnet, { ...defaultUsage, fx: data.fx.usdCny }).total,
  );
});
await test('batch and offpeak remain explicit separate offers', () => {
  assert.equal(
    estimate(official('anthropic/claude-sonnet-5', 'batch'), usage).total,
    6,
  );
  const regular = official('deepseek/deepseek-v4.1-flash-1017');
  const valley = official('deepseek/deepseek-v4.1-flash-1017', 'offpeak');
  assert.equal(
    estimate(valley, usage).total,
    estimate(regular, usage).total! / 2,
  );
  for (const mode of ['standard', 'batch', 'offpeak'] as const)
    assert.ok(
      buildRows(
        data.offers,
        data.models,
        { ...defaultFilters, mode },
        usage,
      ).every((r) => r.offer.mode === mode),
    );
});
await test('unverified costs and price sorts come last in both directions', () => {
  const bad = {
    ...sonnet,
    id: 'unverified-test',
    verified: false,
    tiers: [{ ...sonnet.tiers[0], input: 0 }],
  } as Offer;
  assert.equal(estimate(bad, usage).total, null);
  for (const direction of ['asc', 'desc'] as const) {
    assert.ok(compareNullable(null, 0, direction) > 0);
    for (const sort of ['input', 'cost'] as const)
      assert.equal(
        buildRows(
          [bad, sonnet],
          data.models,
          { ...defaultFilters, sort, direction },
          usage,
        ).at(-1)?.offer.id,
        bad.id,
      );
  }
});
await test('search, vendor, channel, capability and verification filters compose', () => {
  const rows = buildRows(
    data.offers,
    data.models,
    {
      ...defaultFilters,
      query: '  SoNnEt  ',
      vendor: 'Anthropic',
      channel: 'official',
      feature: 'tools',
      verifiedOnly: true,
    },
    usage,
  );
  assert.deepEqual(new Set(rows.map((r) => r.model.id)), new Set([
    'anthropic/claude-sonnet-5', 'anthropic/claude-sonnet-5.5',
  ]));
  assert.equal(
    buildRows(
      data.offers,
      data.models,
      { ...defaultFilters, query: 'does-not-exist-2048' },
      usage,
    ).length,
    0,
  );
});
await test('model view deduplicates and sorts its displayed reference context', () => {
  const filters = {
    ...defaultFilters,
    sort: 'context' as const,
    direction: 'desc' as const,
  };
  const rows = buildModelRows(
    buildRows(data.offers, data.models, filters, usage),
    filters,
  );
  assert.equal(new Set(rows.map((r) => r.model.id)).size, rows.length);
  for (let i = 1; i < rows.length; i++)
    assert.ok(
      compareNullable(
        rows[i - 1].model.context,
        rows[i].model.context,
        'desc',
      ) <= 0,
    );
});
await test('snapshot sources, IDs and tier ranges are valid', () => {
  const sourceIds = new Set(data.sources.map((s) => s.id));
  const modelIds = new Set(data.models.map((m) => m.id));
  assert.equal(modelIds.size, data.models.length);
  assert.equal(new Set(data.offers.map((o) => o.id)).size, data.offers.length);
  const vendors = new Set(data.models.map((m) => m.vendor));
  for (const name of ['OpenAI', 'Anthropic', 'Google', 'xAI', 'DeepSeek', '通义千问', '豆包', '智谱', 'Kimi', 'MiniMax']) assert.ok(vendors.has(name), name);
  for (const s of data.sources) {
    assert.match(s.url, /^https:\/\//);
    assert.match(s.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(s.checkedAt <= data.snapshotDate);
  }
  for (const m of data.models) {
    assert.ok(m.sourceIds.length > 0);
    m.sourceIds.forEach((id) => assert.ok(sourceIds.has(id)));
    if (m.benchmark) assert.equal(m.benchmark.version, BENCHMARK_VERSION);
  }
  for (const o of data.offers) {
    assert.ok(modelIds.has(o.modelId));
    assert.ok(o.sourceIds.length > 0);
    o.sourceIds.forEach((id) => assert.ok(sourceIds.has(id)));
    assert.ok(['USD', 'CNY'].includes(o.currency));
    for (let i = 0; i < o.tiers.length; i++) {
      const t = o.tiers[i];
      if (i) assert.equal(t.from, o.tiers[i - 1].upTo! + 1);
      for (const k of [
        'input',
        'output',
        'cacheRead',
        'cacheWrite',
        'cacheWrite1h',
      ] as const)
        assert.ok(t[k] === null || (Number.isFinite(t[k]) && t[k]! >= 0), o.id);
    }
  }
});

await test('calculator selects an exact model and route instead of the overall free model', () => {
  const rows = buildRows(data.offers, data.models, defaultFilters, usage);
  assert.equal(pickCalculatorRow(rows, 'auto')?.estimate.total, 0);
  const sol = official('openai/gpt-5.6-sol');
  assert.equal(
    pickCalculatorRow(rows, sol.modelId, calculatorRouteKey(sol))?.estimate
      .total,
    35,
  );
  assert.equal(pickCalculatorRow(rows, sol.modelId)?.model.id, sol.modelId);
  assert.equal(
    pickCalculatorRow(rows, sonnet.modelId, calculatorRouteKey(sol)),
    null,
  );
  const double = buildRows(data.offers, data.models, defaultFilters, {
    ...usage,
    output: 2,
  });
  assert.equal(
    pickCalculatorRow(double, sol.modelId, calculatorRouteKey(sol))?.estimate
      .total,
    65,
  );
});
await test('calculator preserves the chosen channel across billing modes and does not substitute missing quotes', () => {
  const batch = buildRows(
    data.offers,
    data.models,
    { ...defaultFilters, mode: 'batch' },
    usage,
  );
  const route = calculatorRouteKey(sonnet);
  assert.equal(
    pickCalculatorRow(batch, sonnet.modelId, route)?.estimate.total,
    6,
  );
  const grok = official('x-ai/grok-build-0.1');
  assert.equal(
    pickCalculatorRow(batch, grok.modelId, calculatorRouteKey(grok)),
    null,
  );
  const missing = buildRows(
    data.offers,
    data.models,
    defaultFilters,
    usage,
  ).find((r) => r.offer.channel === 'azure')!;
  assert.equal(
    pickCalculatorRow(
      [missing],
      missing.model.id,
      calculatorRouteKey(missing.offer),
    )?.estimate.total,
    null,
  );
  assert.equal(pickCalculatorRow([missing], 'auto'), null);
});

await test('comparison requires 2–4 distinct catalog models', () => {
  const ids = data.models.slice(0, 4).map((m) => m.id);
  assert.equal(validComparison(ids, data.models), true);
  assert.equal(validComparison(ids.slice(0, 2), data.models), true);
  for (const invalid of [
    [],
    [ids[0]],
    [ids[0], ids[0]],
    [...ids, data.models[4].id],
    [ids[0], 'missing/model'],
  ])
    assert.equal(validComparison(invalid, data.models), false);
});
await test('comparison keeps exact channel, region and upstream across modes', () => {
  for (const model of data.models) {
    const routes = comparisonRoutes(data.offers, model.id);
    assert.equal(new Set(routes.map(calculatorRouteKey)).size, routes.length);
    if (routes.some((o) => o.channel === 'official'))
      assert.equal(routes[0].channel, 'official');
    for (const route of routes) {
      for (const mode of ['standard', 'batch', 'offpeak'] as const) {
        const result = comparisonOffer(
          data.offers,
          model.id,
          calculatorRouteKey(route),
          mode,
        );
        if (result) {
          assert.equal(result.modelId, model.id);
          assert.equal(result.mode, mode);
          assert.equal(calculatorRouteKey(result), calculatorRouteKey(route));
        }
      }
    }
  }
  const regular = comparisonOffer(
    data.offers,
    sonnet.modelId,
    calculatorRouteKey(sonnet),
    'standard',
  )!;
  const batch = comparisonOffer(
    data.offers,
    sonnet.modelId,
    calculatorRouteKey(sonnet),
    'batch',
  )!;
  assert.equal(estimate(regular, usage).total, 12);
  assert.equal(estimate(batch, usage).total, 6);
  assert.equal(
    comparisonOffer(
      data.offers,
      sonnet.modelId,
      calculatorRouteKey(sonnet),
      'offpeak',
    ),
    null,
  );
  assert.equal(
    comparisonOffer(data.offers, sonnet.modelId, 'missing-route', 'standard'),
    null,
  );
});
await test('comparison never mixes assessment versions or fallback models', () => {
  const model = data.models.find((m) => m.benchmark?.eligible)!;
  assert.ok(comparableBenchmark(model));
  assert.equal(
    comparableBenchmark({
      ...model,
      benchmark: { ...model.benchmark!, version: 'AA Intelligence Index v5' },
    }),
    null,
  );
  assert.equal(
    comparableBenchmark({
      ...model,
      benchmark: { ...model.benchmark!, eligible: false },
    }),
    null,
  );
  assert.equal(comparableBenchmark({ ...model, benchmark: null }), null);
});
await test('price ranking excludes scores and speeds from a different assessment version', () => {
  const model = data.models.find((m) => m.benchmark?.eligible)!;
  const row = {
    model: {
      ...model,
      benchmark: {
        ...model.benchmark!,
        version: 'AA Intelligence Index v3',
        score: 99,
        speed: 999,
      },
    },
    offer: sonnet,
    estimate: estimate(sonnet, usage),
  };
  assert.equal(sortValue(row, 'score', usage), null);
  assert.equal(sortValue(row, 'speed', usage), null);
});
await test('difference filter distinguishes free, missing and unsupported values', () => {
  assert.equal(hasDifference([null, undefined, null]), false);
  assert.equal(hasDifference([0, null]), true);
  assert.equal(hasDifference([false, null]), true);
  assert.equal(hasDifference([0, 0, 0]), false);
  assert.equal(hasDifference([['same note'], ['same note']]), false);
  assert.equal(hasDifference([['one condition'], ['another condition']]), true);
});
await test('channel shortcuts use evidenced HTTPS destinations and human OpenRouter pages', () => {
  for (const offer of data.offers) {
    const destination = channelDestination(offer, data.sources);
    assert.ok(destination);
    assert.equal(new URL(destination.url).protocol, 'https:');
    if (offer.channel === 'openrouter') {
      assert.equal(new URL(destination.url).hostname, 'openrouter.ai');
      assert.equal(destination.url.includes('/api/v1/'), false);
      assert.equal(destination.url.endsWith('/endpoints'), false);
    } else
      assert.ok(
        offer.sourceIds.some(
          (id) =>
            data.sources.find((s) => s.id === id)?.url === destination.url,
        ),
      );
  }
  assert.equal(
    channelDestination({ ...sonnet, sourceIds: [] }, data.sources),
    null,
  );
});

await test('refreshed Haiku tiers and Grok Batch discount use the published conditions', () => {
  const haiku = official('anthropic/claude-haiku-5.5');
  assert.equal(estimate(haiku, { ...usage, promptTokens: 100000 }).total, 0.6);
  assert.equal(estimate(haiku, { ...usage, promptTokens: 100001 }).total, 3);
  const grok = official('x-ai/grok-4.7', 'batch');
  assert.equal(selectTier(grok, 199999)?.input, 1.6);
  assert.equal(selectTier(grok, 200000)?.input, 3.2);
});
await test('Kimi K3 cache writes replace ordinary input, while missing legacy quotes stay unknown', () => {
  const kimi = data.offers.find((o) => o.modelId === 'moonshotai/kimi-k3' &&
    o.channel === 'official' && o.currency === 'USD' && o.mode === 'standard')!;
  const cached = { ...usage, input: 0, output: 0, cacheWrite: 1 };
  assert.equal(estimate(kimi, cached).total, 3);
  assert.equal(estimate(kimi, { ...cached, cacheDuration: '1h' }).total, 6);
  const legacy = data.offers.filter((o) => o.channel === 'official' &&
    o.modelId.startsWith('minimax/minimax-m2.7'));
  assert.equal(legacy.length, 4);
  assert.ok(legacy.every((o) => !o.verified && estimate(o, usage).total === null));
  assert.ok(!data.offers.some((o) => o.channel === 'official' &&
    o.modelId === 'deepseek/deepseek-v4.1-flash'));
});

await test('video offers preserve native prices and normalize all verified specs to output seconds', () => {
  const generation = read('generation') as Array<{
    id: string;
    kind: string;
    model: string;
    currency: string;
    source: string;
    unit: string;
    price: number;
    conversion?: VideoConversion;
  }>;
  const video = generation.filter((row) => row.kind === 'video');
  for (const row of video) {
    const perSecond = videoPricePerSecond(row);
    assert.ok(perSecond !== null && perSecond >= 0, row.id);
    if (row.unit !== '秒') {
      assert.ok(row.conversion?.formula, row.id);
      assert.match(row.conversion.source, /^https:\/\//);
    }
  }
  const expected = { 'media-009': 0.069504, 'media-033': 1.512, 'media-034': 1.8144, 'media-053': 0.49 / 6 };
  for (const [id, price] of Object.entries(expected)) {
    const row = video.find((r) => r.id === id)!;
    assert.ok(Math.abs(videoPricePerSecond(row)! - price) < 1e-10, id);
  }
  const magi = video.filter((r) => r.model === 'MAGI-2');
  assert.ok(magi.some((r) => r.currency === 'CNY' && videoPricePerSecond(r) === 0.5));
  assert.ok(magi.some((r) => r.currency === 'USD' && videoPricePerSecond(r) === 0.08));
});

await test('unknown, unconvertible and invalid video prices stay outside the numeric ranking', () => {
  assert.equal(videoPricePerSecond({ price: null, unit: '秒' }), null);
  assert.equal(videoPricePerSecond({ price: 0, unit: '秒' }), 0);
  assert.equal(videoPricePerSecond({ price: 1, unit: '条' }), null);
  assert.equal(videoPricePerSecond({ price: 1, unit: '条', conversion: {
    billedUnits: 1, outputSeconds: 0, formula: '', source: '',
  } }), null);
});
