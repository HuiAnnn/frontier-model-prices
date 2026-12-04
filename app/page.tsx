'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  Search,
  Layers3,
  Calculator,
  ChevronRight,
  ChevronLeft,
  ArrowDown,
  ArrowUp,
  SlidersHorizontal,
  ExternalLink,
  Info,
  Check,
  Minus,
  X,
  BookOpen,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ChannelLink } from '@/components/channel-link';
import { GenerationWorkspace } from '@/components/generation-workspace';
import { ModelComparison } from '@/components/model-comparison';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
} from '@/components/ui/pagination';
import {
  catalog,
  modelById,
  sourceById,
  channels,
  modeNames,
} from '@/lib/catalog';
import type {
  Currency,
  Feature,
  Mode,
  Offer,
  Model,
  Source,
} from '@/lib/catalog';
import {
  buildRows,
  buildModelRows,
  calculatorRouteKey,
  pickCalculatorRow,
  convert,
  defaultFilters,
  defaultUsage,
  estimate,
  formatMoney,
  formatTokens,
  validUsage,
} from '@/lib/pricing';
import type { Filters, SortKey, Usage } from '@/lib/pricing';
import { BENCHMARK_VERSION, comparableBenchmark } from '@/lib/benchmarks';
const vendors = [...new Set(catalog.models.map((m) => m.vendor))];
const sortLabels: Record<SortKey, string> = {
  cost: '估算成本',
  input: '输入价格',
  output: '输出价格',
  cacheRead: '缓存读取价',
  context: '渠道上下文',
  score: 'AA 智能指数',
  speed: 'AA 参考速度',
};
const colors: Record<string, string> = {
  OpenAI: '#1d1d1f',
  Anthropic: '#a26443',
  Google: '#4285f4',
  xAI: '#444',
  DeepSeek: '#536bdf',
  通义千问: '#7257d5',
  智谱: '#2357ad',
  Kimi: '#242426',
  MiniMax: '#c84761',
  豆包: '#258dc5',
};
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(v)}>
      <SelectTrigger aria-label={label} className="apple-select">
        <SelectValue>
          {options.find((o) => o.value === value)?.label}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function Segments({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(String(v))}
      className="segments"
    >
      {options.map((o) => (
        <label
          key={o.value}
          className="segment"
          data-selected={value === o.value}
        >
          <RadioGroupItem value={o.value} className="sr-only" />
          {o.label}
        </label>
      ))}
    </RadioGroup>
  );
}
function NumberField({
  id,
  label,
  value,
  onChange,
  unit = '百万 Token',
  small = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  unit?: string;
  small?: boolean;
}) {
  return (
    <div className={`field ${small ? 'small-field' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <Input
          id={id}
          type="number"
          min="0"
          step={unit === 'Token' ? '1' : 'any'}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <span>{unit}</span>
      </div>
    </div>
  );
}
function FeatureMark({ value }: { value: boolean | null | undefined }) {
  return value === true ? (
    <span className="feature-yes">
      <Check size={15} />
      <span className="sr-only">支持</span>
    </span>
  ) : value === false ? (
    <span className="feature-no">
      <Minus size={15} />
      <span className="sr-only">未标注支持</span>
    </span>
  ) : (
    <span className="muted">待核验</span>
  );
}
function SourceLink({ source }: { source: Source | undefined }) {
  if (!source) return null;
  return (
    <a
      className="source-link"
      href={source.url}
      target="_blank"
      rel="noreferrer"
    >
      <span>
        <strong>{source.title}</strong>
        <small>
          {source.kind} · 核验 {source.checkedAt}
        </small>
        {source.note && <small>{source.note}</small>}
      </span>
      <ExternalLink size={15} />
    </a>
  );
}
function ModelLabel({ model, onClick }: { model: Model; onClick: () => void }) {
  return (
    <button className="model-button" onClick={onClick}>
      <span
        className="vendor-avatar"
        style={
          { '--vendor-color': colors[model.vendor] ?? '#545b68' } as React.CSSProperties
        }
      >
        {model.vendor === '通义千问'
          ? 'Q'
          : model.vendor === '智谱'
            ? 'Z'
            : model.vendor === '豆包'
              ? '豆'
              : model.vendor.slice(0, 1)}
      </span>
      <span>
        <span className="model-name">{model.name}</span>
        <span className="model-id">
          {model.vendor} · {model.tier}
          {model.status !== '正式版' ? ` · ${model.status}` : ''}
        </span>
      </span>
    </button>
  );
}
const blankOrNumber = (s: string) => (s.trim() === '' ? Number.NaN : Number(s));
const PAGE_SIZE = 12;
export default function Home() {
  const [category, setCategory] = useState('text');
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [numbers, setNumbers] = useState({
    input: '1',
    output: '1',
    cacheRead: '0',
    cacheWrite: '0',
    promptTokens: '8000',
    fx: String(catalog.fx.usdCny),
  });
  const [currency, setCurrency] = useState<Currency>('CNY');
  const [duration, setDuration] = useState<'default' | '1h'>('default');
  const [advanced, setAdvanced] = useState(false);
  const [calculatorSelection, setCalculatorSelection] = useState({
    modelId: 'auto',
    routeKey: 'auto',
  });
  const [view, setView] = useState('prices');
  const [pageSection, setPageSection] = useState('overview');
  const [page, setPage] = useState(1);
  const [panel, setPanel] = useState<Offer | 'sources' | null>(null);
  const usage: Usage = useMemo(
    () => ({
      ...defaultUsage,
      ...Object.fromEntries(
        Object.entries(numbers).map(([k, v]) => [k, blankOrNumber(v)]),
      ),
      currency,
      cacheDuration: duration,
    }),
    [numbers, currency, duration],
  );
  const rows = useMemo(
    () => buildRows(catalog.offers, catalog.models, filters, usage),
    [filters, usage],
  );
  const modelRows = useMemo(
    () => buildModelRows(rows, filters),
    [rows, filters],
  );
  const displayRows = view === 'prices' ? rows : modelRows;
  const totalPages = Math.max(1, Math.ceil(displayRows.length / PAGE_SIZE));
  const activePage = Math.min(page, totalPages);
  const visible = displayRows.slice(
    (activePage - 1) * PAGE_SIZE,
    activePage * PAGE_SIZE,
  );
  // Tab panels may remain mounted during exit transitions. Give each its own row set.
  const priceVisible = rows.slice(
    (activePage - 1) * PAGE_SIZE,
    activePage * PAGE_SIZE,
  );
  const modelVisible = modelRows.slice(
    (activePage - 1) * PAGE_SIZE,
    activePage * PAGE_SIZE,
  );
  const priced = rows.filter((r) => r.estimate.total !== null);
  const calculatorPool = useMemo(
    () =>
      calculatorSelection.modelId === 'auto'
        ? rows
        : buildRows(
            catalog.offers,
            catalog.models,
            { ...defaultFilters, mode: filters.mode },
            usage,
          ),
    [calculatorSelection.modelId, rows, filters.mode, usage],
  );
  const calculatorQuote = useMemo(
    () =>
      pickCalculatorRow(
        calculatorPool,
        calculatorSelection.modelId,
        calculatorSelection.routeKey,
      ),
    [calculatorPool, calculatorSelection],
  );
  const calculatorRoutes = useMemo(
    () => [
      ...new Map(
        catalog.offers
          .filter((o) => o.modelId === calculatorSelection.modelId)
          .map((o) => [calculatorRouteKey(o), o]),
      ).values(),
    ],
    [calculatorSelection.modelId],
  );
  const calculatorReason =
    calculatorQuote?.estimate.reason ??
    (!calculatorQuote
      ? calculatorSelection.modelId === 'auto'
        ? '当前筛选条件暂无可计算报价'
        : '该模型／渠道暂无此计费模式报价'
      : null);
  const changeFilter = (patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };
  const changeNumber = (key: keyof typeof numbers, v: string) => {
    setNumbers((prev) => ({ ...prev, [key]: v }));
    setPage(1);
  };
  const doSort = (sort: SortKey) =>
    changeFilter({
      sort,
      direction:
        filters.sort === sort
          ? filters.direction === 'asc'
            ? 'desc'
            : 'asc'
          : ['score', 'context', 'speed'].includes(sort)
            ? 'desc'
            : 'asc',
    });
  const sortHeader = (key: SortKey, label: string) => (
    <button className="sort-heading" onClick={() => doSort(key)}>
      {label}
      {filters.sort === key ? (
        filters.direction === 'asc' ? (
          <ArrowDown size={12} />
        ) : (
          <ArrowUp size={12} />
        )
      ) : null}
    </button>
  );
  const preset =
    numbers.input === '1' &&
    numbers.cacheRead === '0' &&
    numbers.cacheWrite === '0'
      ? ({ '1': '1:1', '0.25': '4:1', '0.1': '10:1' }[numbers.output] ??
        'custom')
      : 'custom';
  const reset = () => {
    setFilters(defaultFilters);
    setNumbers({
      input: '1',
      output: '1',
      cacheRead: '0',
      cacheWrite: '0',
      promptTokens: '8000',
      fx: String(catalog.fx.usdCny),
    });
    setCurrency('CNY');
    setDuration('default');
    setCalculatorSelection({ modelId: 'auto', routeKey: 'auto' });
    setPage(1);
  };
  // The agent surface shares exactly the same calculation and visible state as the controls.
  const live = useRef({ filters, usage, calculatorSelection });
  useLayoutEffect(() => {
    live.current = { filters, usage, calculatorSelection };
  }, [filters, usage, calculatorSelection]);
  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (
            t: object,
            o: { signal: AbortSignal },
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool || category !== 'text') return;
    const lifecycle = new AbortController();
    const tools = [
      {
        name: 'read_model_price_comparison',
        title: '读取模型价格比较',
        description: '返回当前筛选与用量下的报价、来源和核验状态。',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: () => {
          const r = buildRows(
            catalog.offers,
            catalog.models,
            live.current.filters,
            live.current.usage,
          );
          return {
            snapshot: catalog.snapshotDate,
            filters: live.current.filters,
            usage: live.current.usage,
            calculatorSelection: live.current.calculatorSelection,
            models: catalog.models.map((m) => ({ id: m.id, name: m.name })),
            calculatorRoutes: catalog.offers
              .filter(
                (o) => o.modelId === live.current.calculatorSelection.modelId,
              )
              .map((o) => ({
                routeKey: calculatorRouteKey(o),
                channel: channels[o.channel],
                provider: o.provider,
                region: o.region,
                mode: o.mode,
              })),
            results: r.map((x) => ({
              offerId: x.offer.id,
              model: x.model.name,
              channel: channels[x.offer.channel],
              provider: x.offer.provider,
              total: x.estimate.total,
              reason: x.estimate.reason,
              currency: live.current.usage.currency,
              sourceIds: x.offer.sourceIds,
            })),
          };
        },
      },
      {
        name: 'configure_model_price_comparison',
        title: '设置模型价格比较',
        description:
          '设置搜索、币种及百万 Token 用量，同时更新可见页面并返回排序结果。',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            currency: { type: 'string', enum: ['CNY', 'USD'] },
            input: { type: 'number', minimum: 0 },
            output: { type: 'number', minimum: 0 },
            cacheRead: { type: 'number', minimum: 0 },
            cacheWrite: { type: 'number', minimum: 0 },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: true },
        execute: (input: unknown) => {
          if (!input || typeof input !== 'object' || Array.isArray(input))
            throw new Error('参数必须为对象');
          const p = input as Record<string, unknown>;
          for (const key of Object.keys(p))
            if (
              ![
                'query',
                'currency',
                'input',
                'output',
                'cacheRead',
                'cacheWrite',
              ].includes(key)
            )
              throw new Error('未知参数');
          if (p.query !== undefined && typeof p.query !== 'string')
            throw new Error('query 必须为字符串');
          if (
            p.currency !== undefined &&
            (typeof p.currency !== 'string' ||
              !['CNY', 'USD'].includes(p.currency))
          )
            throw new Error('币种无效');
          for (const key of ['input', 'output', 'cacheRead', 'cacheWrite'])
            if (
              p[key] !== undefined &&
              (typeof p[key] !== 'number' ||
                !Number.isFinite(p[key]) ||
                Number(p[key]) < 0)
            )
              throw new Error('用量必须为非负有限数字');
          const nextUsage = {
            ...live.current.usage,
            ...Object.fromEntries(
              Object.entries(p).filter(([k]) => k !== 'query'),
            ),
          } as Usage;
          const nextFilters = {
            ...live.current.filters,
            ...(p.query !== undefined ? { query: p.query as string } : {}),
          };
          flushSync(() => {
            setFilters(nextFilters);
            setCurrency(nextUsage.currency);
            setNumbers((prev) => ({
              ...prev,
              ...Object.fromEntries(
                Object.entries(p)
                  .filter(([k]) =>
                    ['input', 'output', 'cacheRead', 'cacheWrite'].includes(k),
                  )
                  .map(([k, v]) => [k, String(v)]),
              ),
            }));
            setPage(1);
          });
          return {
            snapshot: catalog.snapshotDate,
            results: buildRows(
              catalog.offers,
              catalog.models,
              nextFilters,
              nextUsage,
            )
              .slice(0, 10)
              .map((r) => ({
                model: r.model.name,
                channel: channels[r.offer.channel],
                total: r.estimate.total,
                currency: nextUsage.currency,
              })),
          };
        },
      },
      {
        name: 'select_cost_estimate_model',
        title: '选择成本测算模型',
        description:
          '选择计算器中的模型和渠道。modelId 为 auto 时恢复下方筛选结果的最低价；切换模型默认自动选择该模型最低价渠道。',
        inputSchema: {
          type: 'object',
          properties: {
            modelId: {
              type: 'string',
              enum: ['auto', ...catalog.models.map((m) => m.id)],
            },
            routeKey: {
              type: 'string',
              description:
                '从读取工具返回的 calculatorRoutes 获取；auto 表示自动选择最低价渠道。',
            },
          },
          required: ['modelId'],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: true },
        execute: (input: unknown) => {
          if (!input || typeof input !== 'object' || Array.isArray(input))
            throw new Error('参数必须为对象');
          const p = input as Record<string, unknown>;
          if (
            Object.keys(p).some((k) => !['modelId', 'routeKey'].includes(k)) ||
            typeof p.modelId !== 'string' ||
            (p.modelId !== 'auto' && !modelById.has(p.modelId))
          )
            throw new Error('模型无效');
          const routeKey = p.routeKey ?? 'auto';
          if (
            typeof routeKey !== 'string' ||
            (routeKey !== 'auto' &&
              !catalog.offers.some(
                (o) =>
                  o.modelId === p.modelId && calculatorRouteKey(o) === routeKey,
              ))
          )
            throw new Error('渠道不属于所选模型');
          const selection = { modelId: p.modelId, routeKey };
          flushSync(() => setCalculatorSelection(selection));
          const f =
            selection.modelId === 'auto'
              ? live.current.filters
              : { ...defaultFilters, mode: live.current.filters.mode };
          const row = pickCalculatorRow(
            buildRows(catalog.offers, catalog.models, f, live.current.usage),
            selection.modelId,
            selection.routeKey,
          );
          return {
            selection,
            model: row?.model.name ?? null,
            offerId: row?.offer.id ?? null,
            total: row?.estimate.total ?? null,
            reason:
              row?.estimate.reason ?? (row ? null : '当前模式暂无可用报价'),
            currency: live.current.usage.currency,
          };
        },
      },
    ];
    for (const tool of tools) {
      try {
        void Promise.resolve(
          context.registerTool(tool, { signal: lifecycle.signal }),
        ).catch(() => {});
      } catch {
        /* optional browser feature */
      }
    }
    return () => lifecycle.abort();
  }, [category]);
  return (
    <>
      <a href="#main" className="skip-link">
        跳到主要内容
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-icon">
              <Layers3 size={20} />
            </span>
            模型价目
          </div>

          <div className="header-actions">
            {category === 'text' && (
              <Button
                variant="ghost"
                className="source-button"
                aria-label="来源与口径"
                onClick={() => setPanel('sources')}
              >
                <BookOpen size={15} />
                <span>来源与口径</span>
              </Button>
            )}
            <Segments
              label="显示币种"
              value={currency}
              options={[
                { value: 'CNY', label: '¥ 人民币' },
                { value: 'USD', label: '$ 美元' },
              ]}
              onChange={(v) => setCurrency(v as Currency)}
            />
          </div>
        </div>
      </header>
      <main className="workspace" id="main">
        <Tabs
          value={category}
          onValueChange={(value) => setCategory(String(value))}
        >
          <TabsList className="category-tabs" aria-label="模型类型">
            <TabsTrigger value="text">文本与对话</TabsTrigger>
            <TabsTrigger value="image">图片生成</TabsTrigger>
            <TabsTrigger value="video">视频生成</TabsTrigger>
          </TabsList>
          <TabsContent value="text" keepMounted>
            <nav className="text-navigation" aria-label="页面导航">
              <button
                aria-current={pageSection === 'overview' ? 'page' : undefined}
                onClick={() => setPageSection('overview')}
              >
                价格总览
              </button>
              <button
                aria-current={pageSection === 'compare' ? 'page' : undefined}
                onClick={() => setPageSection('compare')}
              >
                模型对比
              </button>
            </nav>
            <div className="title-row">
              <div>
                <h1>
                  {pageSection === 'compare'
                    ? '选几个模型，逐项看清。'
                    : '找到适合你的模型。'}
                </h1>
                <p className="subtitle">
                  {catalog.models.length} 款模型，{Object.keys(channels).length}{' '}
                  {pageSection === 'compare'
                    ? '类渠道。并排比较价格、能力与实际调用限制。'
                    : '类渠道。按你的用量，算清每一笔成本。'}
                </p>
              </div>
              <button
                className="snapshot-badge"
                onClick={() => setPanel('sources')}
              >
                <span className="dot" />
                价格快照 · {catalog.snapshotDate.replaceAll('-', '.')}
                <Info size={13} />
              </button>
            </div>
            <div hidden={pageSection !== 'overview'}>
              <section
                className="panel calculator"
                aria-labelledby="calc-title"
              >
                <div className="calculator-heading">
                  <div className="section-label" id="calc-title">
                    <Calculator size={17} />
                    估算你的用量成本
                  </div>
                  <button
                    className="text-button"
                    aria-expanded={advanced}
                    aria-controls="advanced-options"
                    onClick={() => setAdvanced(!advanced)}
                  >
                    <SlidersHorizontal size={14} />
                    高级设置
                    <ChevronRight
                      size={13}
                      className={advanced ? 'rotate' : ''}
                    />
                  </button>
                </div>
                <div className="calculator-targets">
                  <div className="field">
                    <span className="field-label">测算模型</span>
                    <Choice
                      label="测算模型"
                      value={calculatorSelection.modelId}
                      options={[
                        { value: 'auto', label: '自动比较最低价' },
                        ...catalog.models.map((m) => ({
                          value: m.id,
                          label: `${m.name} · ${m.vendor}`,
                        })),
                      ]}
                      onChange={(modelId) =>
                        setCalculatorSelection({ modelId, routeKey: 'auto' })
                      }
                    />
                  </div>
                  {calculatorSelection.modelId !== 'auto' && (
                    <div className="field">
                      <span className="field-label">调用渠道 / 上游</span>
                      <Choice
                        label="测算渠道"
                        value={calculatorSelection.routeKey}
                        options={[
                          { value: 'auto', label: '自动选择此模型最低价渠道' },
                          ...calculatorRoutes.map((o) => ({
                            value: calculatorRouteKey(o),
                            label: `${channels[o.channel]} · ${o.provider} · ${o.region}`,
                          })),
                        ]}
                        onChange={(routeKey) =>
                          setCalculatorSelection((p) => ({ ...p, routeKey }))
                        }
                      />
                    </div>
                  )}
                  <p className="calculator-selection-note">
                    {calculatorSelection.modelId === 'auto'
                      ? '从下方筛选结果中比较最低费用。'
                      : '按所选模型与渠道测算；下方价格榜仍可独立筛选。'}
                  </p>
                </div>
                <div className="calc-row">
                  <NumberField
                    id="input"
                    label="普通输入"
                    value={numbers.input}
                    onChange={(v) => changeNumber('input', v)}
                  />
                  <span className="math-plus">+</span>
                  <NumberField
                    id="output"
                    label="计费输出 · 含思考 Token"
                    value={numbers.output}
                    onChange={(v) => changeNumber('output', v)}
                  />
                  <div className="preset-field">
                    <span className="field-label">输入 : 输出</span>
                    <Segments
                      label="用量预设"
                      value={preset}
                      options={[
                        { value: '1:1', label: '1 : 1' },
                        { value: '4:1', label: '4 : 1' },
                        { value: '10:1', label: '10 : 1' },
                      ]}
                      onChange={(v) => {
                        setNumbers((p) => ({
                          ...p,
                          input: '1',
                          output:
                            v === '4:1' ? '0.25' : v === '10:1' ? '0.1' : '1',
                          cacheRead: '0',
                          cacheWrite: '0',
                        }));
                        setPage(1);
                      }}
                    />
                  </div>
                  <div
                    className="calculator-result"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    <span className="field-label">
                      {calculatorSelection.modelId === 'auto'
                        ? '当前条件下最低 Token 成本'
                        : '所选模型 · Token 成本'}
                    </span>
                    <div>
                      <strong>
                        {formatMoney(
                          calculatorQuote?.estimate.total ?? null,
                          currency,
                        )}
                      </strong>
                      {calculatorQuote && (
                        <button
                          className="text-button calculator-quote-link"
                          onClick={() => setPanel(calculatorQuote.offer)}
                        >
                          {calculatorQuote.model.name}
                          <ChevronRight size={13} />
                        </button>
                      )}
                    </div>
                    <div className="channel-with-link">
                      <p className="calculator-quote-note">
                        {calculatorReason ??
                          (calculatorQuote
                            ? `${channels[calculatorQuote.offer.channel]} · ${calculatorQuote.offer.provider} · ${calculatorQuote.offer.region}`
                            : '')}
                      </p>
                      {calculatorQuote && (
                        <ChannelLink offer={calculatorQuote.offer} />
                      )}
                    </div>
                  </div>
                </div>
                {advanced && (
                  <div className="advanced-options" id="advanced-options">
                    <div className="advanced-grid">
                      <NumberField
                        id="cacheRead"
                        label="缓存读取（额外用量）"
                        value={numbers.cacheRead}
                        onChange={(v) => changeNumber('cacheRead', v)}
                        small
                      />
                      <NumberField
                        id="cacheWrite"
                        label="缓存写入（额外用量）"
                        value={numbers.cacheWrite}
                        onChange={(v) => changeNumber('cacheWrite', v)}
                        small
                      />
                      <NumberField
                        id="promptTokens"
                        label="单次输入长度（选择计费档位）"
                        value={numbers.promptTokens}
                        onChange={(v) => changeNumber('promptTokens', v)}
                        unit="Token"
                        small
                      />
                      <div className="field">
                        <span className="field-label">缓存写入周期</span>
                        <Choice
                          label="缓存写入周期"
                          value={duration}
                          options={[
                            { value: 'default', label: '渠道默认周期' },
                            { value: '1h', label: '1 小时（须已核验）' },
                          ]}
                          onChange={(v) => setDuration(v as 'default' | '1h')}
                        />
                      </div>
                      <div className="field">
                        <span className="field-label">计费模式</span>
                        <Choice
                          label="计费模式"
                          value={filters.mode}
                          options={Object.entries(modeNames).map(
                            ([value, label]) => ({ value, label }),
                          )}
                          onChange={(v) => changeFilter({ mode: v as Mode })}
                        />
                      </div>
                      <NumberField
                        id="fx"
                        label="参考汇率 · 1 USD ="
                        value={numbers.fx}
                        onChange={(v) => changeNumber('fx', v)}
                        unit="CNY"
                        small
                      />
                    </div>
                    <p className="advanced-note">
                      四类 Token
                      分别计费，请勿重复填写。累计用量不决定单次上下文档位；缓存存储、充值手续费、税费及工具费不含在估算内。
                      <a
                        href={sourceById.get('fx')!.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        汇率来源：ECB · {catalog.fx.date}
                        <ExternalLink size={11} />
                      </a>
                    </p>
                  </div>
                )}
                {!validUsage(usage) && (
                  <p className="input-error" role="alert">
                    请填写非负用量、整数单次输入长度，以及大于 0 的汇率。
                  </p>
                )}
                <div className="calculator-note">
                  <Info size={13} />
                  <span>
                    {modeNames[filters.mode]} · 单次输入{' '}
                    {Number.isFinite(usage.promptTokens)
                      ? usage.promptTokens.toLocaleString()
                      : '—'}{' '}
                    Token ·{' '}
                    {usage.cacheRead + usage.cacheWrite > 0
                      ? '已计入缓存用量'
                      : '未计入缓存'}{' '}
                    · 金额为 Token 费用估算
                  </span>
                </div>
              </section>
              <Tabs
                value={view}
                onValueChange={(v) => {
                  setView(String(v));
                  setPage(1);
                }}
                className="result-tabs"
              >
                <div className="result-toolbar">
                  <TabsList className="view-tabs">
                    <TabsTrigger value="prices">价格与渠道</TabsTrigger>
                    <TabsTrigger value="capabilities">能力参数</TabsTrigger>
                  </TabsList>
                  <div className="result-count" aria-live="polite">
                    {view === 'prices'
                      ? `${rows.length} 条报价`
                      : `${displayRows.length} 款模型`}
                    <span> · {priced.length} 条可测算</span>
                  </div>
                </div>
                <section className="panel results-panel">
                  <div className="filters">
                    <div className="search-box">
                      <Search />
                      <Input
                        aria-label="搜索模型或渠道供应商"
                        placeholder="搜索模型、厂商或供应商"
                        value={filters.query}
                        onChange={(e) =>
                          changeFilter({ query: e.target.value })
                        }
                      />
                      {filters.query && (
                        <button
                          aria-label="清除搜索"
                          className="clear-search"
                          onClick={() => changeFilter({ query: '' })}
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <Choice
                      label="筛选厂商"
                      value={filters.vendor}
                      options={[
                        { value: 'all', label: '全部厂商' },
                        ...vendors.map((v) => ({ value: v, label: v })),
                      ]}
                      onChange={(v) => changeFilter({ vendor: v })}
                    />
                    <Choice
                      label="筛选渠道"
                      value={filters.channel}
                      options={[
                        { value: 'all', label: '全部渠道' },
                        ...Object.entries(channels).map(([value, label]) => ({
                          value,
                          label,
                        })),
                      ]}
                      onChange={(v) => changeFilter({ channel: v })}
                    />
                    <Choice
                      label="筛选能力"
                      value={filters.feature}
                      options={[
                        { value: 'all', label: '全部能力' },
                        { value: 'vision', label: '图片理解' },
                        { value: 'tools', label: '工具调用' },
                        { value: 'structured', label: '结构化输出' },
                      ]}
                      onChange={(v) => changeFilter({ feature: v as Feature })}
                    />
                    <div className="filter-end">
                      <label className="switch-label" htmlFor="verified">
                        仅核验报价
                        <Switch
                          id="verified"
                          checked={filters.verifiedOnly}
                          onCheckedChange={(v) =>
                            changeFilter({ verifiedOnly: v })
                          }
                        />
                      </label>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="重置全部筛选和用量"
                        onClick={reset}
                      >
                        <RotateCcw size={15} />
                      </Button>
                    </div>
                  </div>
                  <div className="table-caption">
                    <span>
                      {view === 'prices'
                        ? `${currency === 'CNY' ? '人民币' : '美元'} / 百万 Token · 缓存价格独立计费`
                        : '规格为模型参考；渠道实际限制见详情。AA 评测配置各异。'}
                    </span>
                    <div className="sort-picker">
                      <Choice
                        label="排序字段"
                        value={filters.sort}
                        options={Object.entries(sortLabels).map(
                          ([value, label]) => ({
                            value,
                            label:
                              value === 'context' && view === 'capabilities'
                                ? '参考上下文'
                                : label,
                          }),
                        )}
                        onChange={(v) =>
                          changeFilter({
                            sort: v as SortKey,
                            direction: ['score', 'context', 'speed'].includes(v)
                              ? 'desc'
                              : 'asc',
                          })
                        }
                      />
                      <button
                        aria-label={
                          filters.direction === 'asc'
                            ? '切换为降序'
                            : '切换为升序'
                        }
                        onClick={() =>
                          changeFilter({
                            direction:
                              filters.direction === 'asc' ? 'desc' : 'asc',
                          })
                        }
                      >
                        {filters.direction === 'asc' ? (
                          <ArrowDown size={15} />
                        ) : (
                          <ArrowUp size={15} />
                        )}
                      </button>
                    </div>
                  </div>
                  <TabsContent value="prices">
                    <Table className="price-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="rank-cell">#</TableHead>
                          <TableHead>模型</TableHead>
                          <TableHead>渠道 / 上游</TableHead>
                          <TableHead
                            className="num"
                            aria-sort={
                              filters.sort === 'input'
                                ? filters.direction === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                          >
                            {sortHeader('input', '输入')}
                          </TableHead>
                          <TableHead
                            className="num"
                            aria-sort={
                              filters.sort === 'output'
                                ? filters.direction === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                          >
                            {sortHeader('output', '输出')}
                          </TableHead>
                          <TableHead className="num">缓存读取 / 写入</TableHead>
                          <TableHead
                            className="num"
                            aria-sort={
                              filters.sort === 'cost'
                                ? filters.direction === 'asc'
                                  ? 'ascending'
                                  : 'descending'
                                : 'none'
                            }
                          >
                            {sortHeader('cost', '估算成本')}
                          </TableHead>
                          <TableHead>
                            <span className="sr-only">详情</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {priceVisible.map((r, i) => {
                          const p = r.estimate.tier;
                          const price = (n: number | null | undefined) =>
                            formatMoney(
                              convert(
                                n ?? null,
                                r.offer.currency,
                                currency,
                                usage.fx,
                              ),
                              currency,
                            );
                          return (
                            <TableRow key={r.offer.id}>
                              <TableCell className="rank-cell">
                                {(activePage - 1) * PAGE_SIZE + i + 1}
                              </TableCell>
                              <TableCell>
                                <ModelLabel
                                  model={r.model}
                                  onClick={() => setPanel(r.offer)}
                                />
                                <div className="mobile-rates">
                                  <span>
                                    {channels[r.offer.channel]} ·{' '}
                                    {r.offer.channel === 'openrouter'
                                      ? r.offer.provider
                                      : r.offer.region}
                                    <ChannelLink offer={r.offer} />
                                  </span>
                                  <span>
                                    输入 {price(p?.input)} / 输出{' '}
                                    {price(p?.output)}
                                  </span>
                                  {!r.offer.verified && (
                                    <span>参考价格 · 待核验</span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="channel-with-link">
                                  <span
                                    className={`channel-pill ${r.offer.channel === 'official' ? 'official' : ''}`}
                                  >
                                    {channels[r.offer.channel]}
                                  </span>
                                  <ChannelLink offer={r.offer} />
                                </div>
                                <span className="model-id">
                                  {r.offer.channel === 'openrouter'
                                    ? r.offer.provider
                                    : r.offer.region}
                                </span>
                              </TableCell>
                              <TableCell className="num">
                                {price(p?.input)}
                                {!r.offer.verified && (
                                  <small className="unverified-label">
                                    参考 / 待核验
                                  </small>
                                )}
                              </TableCell>
                              <TableCell className="num">
                                {price(p?.output)}
                              </TableCell>
                              <TableCell className="num cache-cell">
                                <span>{price(p?.cacheRead)}</span>
                                <small>
                                  {price(
                                    duration === '1h'
                                      ? p?.cacheWrite1h
                                      : p?.cacheWrite,
                                  )}
                                </small>
                              </TableCell>
                              <TableCell className="num">
                                <strong
                                  className={
                                    r.estimate.total !== null
                                      ? 'cost'
                                      : 'unavailable-cost'
                                  }
                                >
                                  {formatMoney(r.estimate.total, currency)}
                                </strong>
                                <small className="cost-note">
                                  {r.estimate.reason ??
                                    (r.offer.mode === 'offpeak'
                                      ? '仅适用谷时'
                                      : r.offer.channel === 'openrouter'
                                        ? '指定上游 · 不含充值费'
                                        : r.estimate.tier?.from
                                          ? '长上下文档'
                                          : '所选累计用量')}
                                </small>
                              </TableCell>
                              <TableCell className="detail-cell">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`查看 ${r.model.name} ${channels[r.offer.channel]} ${r.offer.provider} 详情`}
                                  onClick={() => setPanel(r.offer)}
                                >
                                  <ChevronRight size={17} />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TabsContent>
                  <TabsContent value="capabilities">
                    <Table className="price-table capability-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead>模型</TableHead>
                          <TableHead className="num">参考上下文</TableHead>
                          <TableHead className="num">最大输出</TableHead>
                          <TableHead>图片</TableHead>
                          <TableHead>工具调用</TableHead>
                          <TableHead>结构化</TableHead>
                          <TableHead className="num">
                            {sortHeader('score', 'AA 指数')}
                          </TableHead>
                          <TableHead className="num">
                            {sortHeader('speed', 'AA 参考速度')}
                          </TableHead>
                          <TableHead />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {modelVisible.map((r) => {
                          const benchmark = comparableBenchmark(r.model);
                          return (
                            <TableRow key={r.model.id}>
                              <TableCell>
                                <ModelLabel
                                  model={r.model}
                                  onClick={() => setPanel(r.offer)}
                                />
                              </TableCell>
                              <TableCell className="num">
                                {formatTokens(r.model.context)}
                              </TableCell>
                              <TableCell className="num">
                                {formatTokens(r.model.maxOutput)}
                              </TableCell>
                              <TableCell>
                                <FeatureMark value={r.model.vision} />
                              </TableCell>
                              <TableCell>
                                <FeatureMark value={r.model.tools} />
                              </TableCell>
                              <TableCell>
                                <FeatureMark value={r.model.structured} />
                              </TableCell>
                              <TableCell className="num">
                                <strong>
                                  {benchmark ? benchmark.score.toFixed(1) : '—'}
                                </strong>
                                <small className="cost-note">
                                  {benchmark
                                    ? benchmark.setting
                                        .replace(r.model.name, '')
                                        .replace(/^[ ()]+|[ ()]+$/g, '')
                                    : r.model.benchmark
                                      ? '评测配置不可比，见详情'
                                      : '暂无同版评测'}
                                </small>
                              </TableCell>
                              <TableCell className="num">
                                {benchmark?.speed
                                  ? `${benchmark.speed.toFixed(1)} t/s`
                                  : '—'}
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`查看 ${r.model.name} 能力来源`}
                                  onClick={() => setPanel(r.offer)}
                                >
                                  <ChevronRight size={17} />
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TabsContent>
                  {!visible.length && (
                    <Empty className="empty-state">
                      <EmptyHeader>
                        <Search size={28} />
                        <EmptyTitle>没有符合条件的记录</EmptyTitle>
                        <EmptyDescription>
                          试试其他厂商、渠道或计费模式；只有已核验支持的型号会出现在能力筛选中。
                        </EmptyDescription>
                      </EmptyHeader>
                      <Button variant="outline" onClick={reset}>
                        重置筛选
                      </Button>
                    </Empty>
                  )}
                  <div className="pagination-row">
                    <span>
                      {displayRows.length
                        ? `${(activePage - 1) * PAGE_SIZE + 1}–${Math.min(activePage * PAGE_SIZE, displayRows.length)}`
                        : '0'}{' '}
                      / {displayRows.length}
                    </span>
                    <Pagination aria-label="报价表分页">
                      <PaginationContent>
                        <PaginationItem>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={activePage <= 1}
                            aria-label="上一页"
                            onClick={() => setPage(activePage - 1)}
                          >
                            <ChevronLeft size={16} />
                          </Button>
                        </PaginationItem>
                        <PaginationItem>
                          <span className="page-indicator">
                            {activePage} / {totalPages}
                          </span>
                        </PaginationItem>
                        <PaginationItem>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={activePage >= totalPages}
                            aria-label="下一页"
                            onClick={() => setPage(activePage + 1)}
                          >
                            <ChevronRight size={16} />
                          </Button>
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  </div>
                </section>
              </Tabs>
            </div>
            <div hidden={pageSection !== 'compare'}>
              <ModelComparison
                usage={usage}
                mode={filters.mode}
                active={category === 'text' && pageSection === 'compare'}
                onOfferDetails={setPanel}
                usageControls={
                  <>
                    <div className="advanced-grid">
                      <NumberField
                        id="compare-input"
                        label="普通输入"
                        value={numbers.input}
                        onChange={(v) => changeNumber('input', v)}
                        small
                      />
                      <NumberField
                        id="compare-output"
                        label="计费输出 · 含思考 Token"
                        value={numbers.output}
                        onChange={(v) => changeNumber('output', v)}
                        small
                      />
                      <NumberField
                        id="compare-cache-read"
                        label="缓存读取（额外用量）"
                        value={numbers.cacheRead}
                        onChange={(v) => changeNumber('cacheRead', v)}
                        small
                      />
                      <NumberField
                        id="compare-cache-write"
                        label="缓存写入（额外用量）"
                        value={numbers.cacheWrite}
                        onChange={(v) => changeNumber('cacheWrite', v)}
                        small
                      />
                      <NumberField
                        id="compare-prompt"
                        label="单次输入长度（计费档位）"
                        value={numbers.promptTokens}
                        onChange={(v) => changeNumber('promptTokens', v)}
                        unit="Token"
                        small
                      />
                      <div className="field">
                        <span className="field-label">计费模式</span>
                        <Choice
                          label="对比计费模式"
                          value={filters.mode}
                          options={Object.entries(modeNames).map(
                            ([value, label]) => ({ value, label }),
                          )}
                          onChange={(v) => changeFilter({ mode: v as Mode })}
                        />
                      </div>
                      <div className="field">
                        <span className="field-label">缓存写入周期</span>
                        <Choice
                          label="对比缓存写入周期"
                          value={duration}
                          options={[
                            { value: 'default', label: '渠道默认周期' },
                            { value: '1h', label: '1 小时（须已核验）' },
                          ]}
                          onChange={(v) => setDuration(v as 'default' | '1h')}
                        />
                      </div>
                      <NumberField
                        id="compare-fx"
                        label="参考汇率 · 1 USD ="
                        value={numbers.fx}
                        onChange={(v) => changeNumber('fx', v)}
                        unit="CNY"
                        small
                      />
                    </div>
                    <p className="advanced-note">
                      用量设置与价格总览同步。普通输入、计费输出、缓存读取、缓存写入互不重叠；工具费、缓存存储、税费及充值手续费未计入。
                      <a
                        href={sourceById.get('fx')!.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        汇率来源：ECB · {catalog.fx.date}
                        <ExternalLink size={11} />
                      </a>
                    </p>
                    {!validUsage(usage) && (
                      <p className="input-error" role="alert">
                        请填写非负用量、整数单次输入长度，以及大于 0 的汇率。
                      </p>
                    )}
                  </>
                }
              />
            </div>
            <footer className="page-footer">
              <p>
                1M = 1,000,000 Token，不等于字数。相同文本在不同模型中的 Token
                数可能不同。报价是 {catalog.snapshotDate} 核验快照。
              </p>
              <button
                className="text-button"
                onClick={() => setPanel('sources')}
              >
                查看计费口径与全部来源
                <ArrowUpRight size={14} />
              </button>
            </footer>
          </TabsContent>
          {(['image', 'video'] as const).map((kind) => (
            <TabsContent value={kind} key={kind} keepMounted>
              <GenerationWorkspace
                active={kind === category}
                kind={kind}
                currency={currency}
                fx={
                  Number.isFinite(usage.fx) && usage.fx > 0
                    ? usage.fx
                    : catalog.fx.usdCny
                }
              />
            </TabsContent>
          ))}
        </Tabs>
      </main>
      <Sheet
        open={panel !== null}
        onOpenChange={(open) => {
          if (!open) setPanel(null);
        }}
      >
        <SheetContent className="detail-sheet" showCloseButton={false}>
          <Button
            className="close-sheet"
            variant="secondary"
            size="icon"
            aria-label="关闭详情"
            onClick={() => setPanel(null)}
          >
            <X size={17} />
          </Button>
          {panel === 'sources' ? (
            <>
              <SheetHeader>
                <span className="eyebrow">DATA & METHODOLOGY</span>
                <SheetTitle>每个数字，都有出处。</SheetTitle>
                <SheetDescription>
                  价格快照 {catalog.snapshotDate} · {catalog.sources.length}{' '}
                  个来源。原币报价、计费条件与能力参考分别核验。
                </SheetDescription>
              </SheetHeader>
              <div className="sheet-body">
                <section className="detail-section">
                  <h3>如何比较</h3>
                  <p>
                    默认预算为 100 万普通输入＋100 万计费输出，单次输入 8,000
                    Token。四类 Token
                    数量互不重叠；只有已核验适用单价才参与成本排名。
                  </p>
                  <p>
                    OpenRouter 记录是指定上游的路由报价。Azure、Bedrock
                    的直连报价缺少完整公开数值时保留为空，不使用聚合平台数据代填。
                  </p>
                  <p>
                    模型规格来自标注的官方资料或 OpenRouter 模型目录。AA
                    指数统一为 {BENCHMARK_VERSION}
                    ；参考速度是评测环境中的模型指标，不代表本表任意渠道的服务速度。含模型回退的配置只在详情展示。
                  </p>
                  <p>
                    汇率：1 USD ≈ {catalog.fx.usdCny.toFixed(6)} CNY。由 ECB 于{' '}
                    {catalog.fx.date} 公布的 EUR/CNY ÷ EUR/USD
                    交叉计算，仅用于价格比较。
                  </p>
                  <p>
                    定价页会更新；优惠失效后本快照不自动改变。未核验完整档位的参考价不参与成本排名。首版未进行付费调用实测。
                  </p>
                </section>
                <section className="detail-section">
                  <h3>证据来源</h3>
                  {catalog.sources.map((s) => (
                    <SourceLink key={s.id} source={s} />
                  ))}
                </section>
              </div>
            </>
          ) : panel ? (
            <OfferDetail offer={panel} usage={usage} onSelect={setPanel} />
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}
function OfferDetail({
  offer,
  usage,
  onSelect,
}: {
  offer: Offer;
  usage: Usage;
  onSelect: (o: Offer) => void;
}) {
  const model = modelById.get(offer.modelId)!;
  const result = estimate(offer, usage);
  const siblings = catalog.offers.filter(
    (o) => o.modelId === model.id && o.mode === offer.mode,
  );
  return (
    <>
      <SheetHeader>
        <span className="eyebrow">
          {model.vendor} / {model.tier}
        </span>
        <SheetTitle>{model.name}</SheetTitle>
        <SheetDescription>
          {channels[offer.channel]} · {offer.provider} · {offer.region}
          <ChannelLink offer={offer} />
        </SheetDescription>
      </SheetHeader>
      <div className="sheet-body">
        <div className="detail-total">
          <span>当前用量 · {modeNames[offer.mode]}</span>
          <strong>{formatMoney(result.total, usage.currency)}</strong>
          <small>{result.reason ?? 'Token 费用估算，不含附加费用'}</small>
        </div>
        {result.parts && (
          <dl className="cost-breakdown">
            {Object.entries(result.parts).map(([key, value]) => (
              <div key={key}>
                <dt>
                  {
                    {
                      input: '普通输入',
                      output: '计费输出',
                      cacheRead: '缓存读取',
                      cacheWrite: '缓存写入',
                    }[key]
                  }
                </dt>
                <dd>{formatMoney(value, usage.currency)}</dd>
              </div>
            ))}
          </dl>
        )}
        <section className="detail-section">
          <h3>这条报价的条件</h3>
          <dl className="detail-grid">
            <div>
              <dt>API 模型 ID</dt>
              <dd className="wrap-id">
                {offer.apiModel ?? '接入点 ID 待核验'}
              </dd>
            </div>
            <div>
              <dt>上游路由</dt>
              <dd>{offer.route ?? '渠道直连'}</dd>
            </div>
            <div>
              <dt>版本对应</dt>
              <dd>{offer.versionMatch ?? '按记录的模型 ID / 名称'}</dd>
            </div>
            <div>
              <dt>核验日期</dt>
              <dd>
                {sourceById.get(offer.sourceIds[0])?.checkedAt ??
                  '暂无可靠数据'}
              </dd>
            </div>
            <div>
              <dt>渠道上下文</dt>
              <dd>{formatTokens(offer.context)}</dd>
            </div>
            <div>
              <dt>渠道最大输出</dt>
              <dd>{formatTokens(offer.maxOutput)}</dd>
            </div>
            <div>
              <dt>最大输入</dt>
              <dd>{formatTokens(offer.maxInput)}</dd>
            </div>
            <div>
              <dt>缓存周期</dt>
              <dd>{offer.cacheTtl}</dd>
            </div>
            <div>
              <dt>量化格式</dt>
              <dd>
                {offer.quantization && offer.quantization !== 'unknown'
                  ? offer.quantization
                  : '未披露'}
              </dd>
            </div>
          </dl>
          <div className="notes-box">
            {offer.notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
            <p>{offer.fees}</p>
          </div>
        </section>
        <section className="detail-section">
          <h3>原币价格 · {offer.currency} / 百万 Token</h3>
          <div className="tier-cards">
            {offer.tiers.map((tier, i) => (
              <div className="tier-card" key={i}>
                <div className="tier-heading">
                  单次输入 {tier.from.toLocaleString()}–
                  {tier.upTo?.toLocaleString() ?? '上限以内'} Token
                </div>
                <dl className="detail-grid">
                  {[
                    ['普通输入', tier.input],
                    ['计费输出', tier.output],
                    ['缓存读取', tier.cacheRead],
                    ['默认缓存写入', tier.cacheWrite],
                    ['1 小时缓存写入', tier.cacheWrite1h],
                  ].map(([name, value]) => (
                    <div key={String(name)}>
                      <dt>{name}</dt>
                      <dd>
                        {formatMoney(value as number | null, offer.currency)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
        <section className="detail-section">
          <h3>模型能力参考</h3>
          <p className="section-description">
            以下是模型参考规格，实际调用以所选渠道限制为准。
          </p>
          <dl className="detail-grid">
            <div>
              <dt>参考上下文</dt>
              <dd>{formatTokens(model.context)}</dd>
            </div>
            <div>
              <dt>参考最大输出</dt>
              <dd>{formatTokens(model.maxOutput)}</dd>
            </div>
            <div>
              <dt>图片理解</dt>
              <dd>
                <FeatureMark value={model.vision} />
              </dd>
            </div>
            <div>
              <dt>工具调用</dt>
              <dd>
                <FeatureMark value={model.tools} />
              </dd>
            </div>
            <div>
              <dt>结构化输出</dt>
              <dd>
                <FeatureMark value={model.structured} />
              </dd>
            </div>
            <div>
              <dt>状态</dt>
              <dd>{model.status}</dd>
            </div>
          </dl>
          <p>{model.reasoning}</p>
          {model.benchmark && (
            <div className="benchmark-card">
              <span>{model.benchmark.version}</span>
              <strong>
                {model.benchmark.score.toFixed(1)}
                <small> / 参考指数</small>
              </strong>
              <p>{model.benchmark.setting}</p>
              {!model.benchmark.eligible && (
                <p>该成绩包含模型回退策略，不参与单模型指数排序。</p>
              )}
              <p>
                AA 参考生成速度：
                {model.benchmark.speed
                  ? `${model.benchmark.speed.toFixed(1)} Token/秒`
                  : '暂无可靠数据'}
                。这是评测样本指标，不是所选渠道测速。
              </p>
              <a href={model.benchmark.url} target="_blank" rel="noreferrer">
                查看评测与设置
                <ExternalLink size={13} />
              </a>
            </div>
          )}
        </section>
        <section className="detail-section">
          <h3>接入与数据政策</h3>
          <dl className="policy-list">
            {[
              ['可用性', offer.availability],
              ['限流 / 并发', offer.limits],
              ['付款方式', offer.payment],
              ['数据政策', offer.privacy],
              [
                '渠道首字延迟 / 速度',
                '暂无同一条件下的可靠数据；未作付费实测。',
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="detail-section">
          <h3>同模型其他渠道</h3>
          <p className="section-description">
            {modeNames[offer.mode]} · 当前用量 ·
            同系列但未披露快照的渠道已单独标注。
          </p>
          {siblings.map((o) => (
            <button
              className={`sibling-row ${o.id === offer.id ? 'selected' : ''}`}
              key={o.id}
              onClick={() => onSelect(o)}
            >
              <span>
                <strong>
                  {channels[o.channel]} · {o.provider}
                </strong>
                <small>
                  {o.region}
                  {o.versionMatch ? ` · ${o.versionMatch}` : ''}
                </small>
              </span>
              <span>
                {formatMoney(estimate(o, usage).total, usage.currency)}
                <ChevronRight size={14} />
              </span>
            </button>
          ))}
        </section>
        <section className="detail-section">
          <h3>本条来源</h3>
          {[
            ...new Set([
              ...offer.sourceIds,
              ...model.sourceIds,
              ...(model.benchmark ? ['aa', 'aa-method'] : []),
            ]),
          ].map((id) => (
            <SourceLink key={id} source={sourceById.get(id)} />
          ))}
        </section>
      </div>
    </>
  );
}
