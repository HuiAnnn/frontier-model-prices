'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useComparisonScroll } from '@/hooks/use-comparison-scroll';
import { flushSync } from 'react-dom';
import {
  Check,
  ChevronRight,
  Columns3,
  Info,
  Minus,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ModelPicker } from '@/components/model-picker';
import { ChannelLink } from '@/components/channel-link';
import {
  catalog,
  channels,
  modeNames,
  modelById,
  sourceById,
} from '@/lib/catalog';
import type { Mode, Model, Offer } from '@/lib/catalog';
import {
  calculatorRouteKey,
  convert,
  estimate,
  formatMoney,
  formatTokens,
} from '@/lib/pricing';
import type { Estimate, Usage } from '@/lib/pricing';
import {
  BENCHMARK_VERSION,
  comparableBenchmark,
  comparisonOffer,
  comparisonRoutes,
  hasDifference,
  validComparison,
} from '@/lib/comparison';

interface Column {
  model: Model;
  routes: Offer[];
  route: Offer | null;
  offer: Offer | null;
  result: Estimate | null;
}
interface Datum {
  value: unknown;
  content: ReactNode;
}
interface SpecRow {
  label: string;
  cells: Datum[];
}
const UNKNOWN = '暂无可靠数据';
const initialModels = [
  'openai/gpt-6.2-sol',
  'anthropic/claude-sonnet-5.5',
  'google/gemini-4-neon',
];
function datum(value: unknown, content?: ReactNode): Datum {
  return {
    value: value === '' ? null : (value ?? null),
    content:
      value === null || value === undefined || value === '' ? (
        <span className="compare-unknown">{UNKNOWN}</span>
      ) : (
        (content ??
        (typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : JSON.stringify(value)))
      ),
  };
}
function capability(value: boolean | null | undefined): Datum {
  return datum(
    value,
    <span className={`compare-feature ${value ? 'supported' : ''}`}>
      {value ? <Check size={17} /> : <Minus size={16} />}
      {value ? '支持' : '未标注支持'}
    </span>,
  );
}
function token(value: number | null | undefined): Datum {
  return datum(value, formatTokens(value ?? null));
}

export function ModelComparison({
  usage,
  mode,
  usageControls,
  onOfferDetails,
  active,
}: {
  usage: Usage;
  mode: Mode;
  usageControls: ReactNode;
  onOfferDetails: (offer: Offer) => void;
  active: boolean;
}) {
  const [selected, setSelected] = useState(() =>
    [...new Set([...initialModels, ...catalog.models.map((model) => model.id)])]
      .filter((id) => modelById.has(id))
      .slice(0, initialModels.length),
  );
  const comparisonRef = useRef<HTMLDivElement>(null);
  useComparisonScroll(comparisonRef, active);
  const [routeKeys, setRouteKeys] = useState<Record<string, string>>({});
  const [differences, setDifferences] = useState(false);
  const [settings, setSettings] = useState(false);
  const [picker, setPicker] = useState<{
    replaceId: string | null;
    trigger: HTMLElement;
  } | null>(null);
  const columns = useMemo<Column[]>(
    () =>
      selected.map((id) => {
        const model = catalog.models.find((m) => m.id === id)!;
        const routes = comparisonRoutes(catalog.offers, id);
        const routeKey =
          routeKeys[id] ?? (routes[0] ? calculatorRouteKey(routes[0]) : '');
        const route =
          routes.find((o) => calculatorRouteKey(o) === routeKey) ?? null;
        const offer = comparisonOffer(catalog.offers, id, routeKey, mode);
        return {
          model,
          routes,
          route,
          offer,
          result: offer ? estimate(offer, usage) : null,
        };
      }),
    [selected, routeKeys, mode, usage],
  );
  const live = useRef({ selected, columns, differences, usage, mode });
  useLayoutEffect(() => {
    live.current = { selected, columns, differences, usage, mode };
  }, [selected, columns, differences, usage, mode]);
  useEffect(() => {
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: object,
            options: { signal: AbortSignal },
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool || !active) return;
    const lifecycle = new AbortController();
    const register = (tool: object) => {
      try {
        void Promise.resolve(
          context.registerTool(tool, { signal: lifecycle.signal }),
        ).catch(() => {});
      } catch {
        /* The browser integration is optional; visible controls remain available. */
      }
    };
    const read = () => ({
      snapshot: catalog.snapshotDate,
      models: catalog.models.map((m) => ({
        id: m.id,
        name: m.name,
        vendor: m.vendor,
      })),
      selected: live.current.selected,
      differencesOnly: live.current.differences,
      usage: live.current.usage,
      mode: live.current.mode,
      columns: live.current.columns.map((c) => ({
        modelId: c.model.id,
        routeKey: c.route ? calculatorRouteKey(c.route) : null,
        offerId: c.offer?.id ?? null,
        total: c.result?.total ?? null,
        reason:
          c.result?.reason ?? (c.offer ? null : '所选渠道暂无此计费模式报价'),
        routes: c.routes.map((o) => ({
          key: calculatorRouteKey(o),
          channel: channels[o.channel],
          provider: o.provider,
          region: o.region,
        })),
      })),
    });
    register({
      name: 'read_side_by_side_models',
      description: '读取当前并排模型对比、可选模型和各列渠道；不调用模型 API。',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: read,
    });
    register({
      name: 'configure_side_by_side_models',
      description:
        '选择 2–4 个不同模型进行并排对比，或设置只看差异。与页面选择器使用相同状态。',
      inputSchema: {
        type: 'object',
        properties: {
          modelIds: {
            type: 'array',
            items: { type: 'string', enum: catalog.models.map((m) => m.id) },
            minItems: 2,
            maxItems: 4,
            uniqueItems: true,
          },
          differencesOnly: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
      execute: (input: unknown) => {
        if (!input || typeof input !== 'object' || Array.isArray(input))
          throw new Error('参数必须为对象');
        const p = input as Record<string, unknown>;
        if (
          Object.keys(p).some(
            (k) => !['modelIds', 'differencesOnly'].includes(k),
          )
        )
          throw new Error('未知参数');
        if (
          p.modelIds !== undefined &&
          (!Array.isArray(p.modelIds) ||
            !p.modelIds.every((id) => typeof id === 'string') ||
            !validComparison(p.modelIds as string[], catalog.models))
        )
          throw new Error('请选择 2–4 个不同的有效模型');
        if (
          p.differencesOnly !== undefined &&
          typeof p.differencesOnly !== 'boolean'
        )
          throw new Error('differencesOnly 必须为布尔值');
        flushSync(() => {
          if (p.modelIds) setSelected(p.modelIds as string[]);
          if (typeof p.differencesOnly === 'boolean')
            setDifferences(p.differencesOnly);
        });
        return read();
      },
    });
    return () => lifecycle.abort();
  }, [active]);

  const row = (label: string, get: (column: Column) => Datum): SpecRow => ({
    label,
    cells: columns.map(get),
  });
  const rate = (
    column: Column,
    key: 'input' | 'output' | 'cacheRead' | 'cacheWrite',
  ): Datum => {
    const { offer, result } = column;
    const tier = result?.tier;
    const raw =
      !offer?.verified ||
      !tier ||
      (key === 'cacheWrite' && offer.cacheWriteUnverified)
        ? null
        : key === 'cacheWrite' && usage.cacheDuration === '1h'
          ? tier.cacheWrite1h
          : tier[key];
    const price = offer
      ? convert(raw, offer.currency, usage.currency, usage.fx)
      : null;
    return datum(
      price,
      <>
        <span className="compare-price">
          {formatMoney(price, usage.currency)}
        </span>
        {offer && raw !== null && (
          <small className="compare-original">
            原价 {formatMoney(raw, offer.currency)} {offer.currency}
          </small>
        )}
      </>,
    );
  };
  const groups: { id: string; title: string; note: string; rows: SpecRow[] }[] =
    [
      {
        id: 'pricing',
        title: '费用',
        note: '每百万 Token · 对应所选渠道与单次输入档位',
        rows: [
          row('普通输入', (c) => rate(c, 'input')),
          row('计费输出', (c) => rate(c, 'output')),
          row('缓存读取', (c) => rate(c, 'cacheRead')),
          row('缓存写入', (c) => rate(c, 'cacheWrite')),
          row('当前计费档位', (c) =>
            datum(
              c.result?.tier
                ? c.result.tier.upTo === null
                  ? `${c.result.tier.from.toLocaleString()} Token 起（价格档位上界未公开）`
                  : `${c.result.tier.from.toLocaleString()}–${c.result.tier.upTo.toLocaleString()} Token`
                : null,
            ),
          ),
          row('缓存周期与存储', (c) => datum(c.offer?.cacheTtl)),
          row('附加费用', (c) => datum(c.offer?.fees)),
          row('推理 Token 计费', (c) => datum(c.model.reasoning)),
        ],
      },
      {
        id: 'specifications',
        title: '上下文与输出',
        note: '模型参考规格与渠道实际限制分别展示',
        rows: [
          row('模型参考上下文', (c) => token(c.model.context)),
          row('模型参考最大输出', (c) => token(c.model.maxOutput)),
          row('所选渠道上下文', (c) => token(c.offer?.context)),
          row('所选渠道最大输入', (c) => token(c.offer?.maxInput)),
          row('所选渠道最大输出', (c) => token(c.offer?.maxOutput)),
        ],
      },
      {
        id: 'abilities',
        title: '模型能力',
        note: '模型参考支持情况；实际调用以所选渠道为准',
        rows: [
          row('型号状态', (c) => datum(c.model.status)),
          row('图片理解', (c) => capability(c.model.vision)),
          row('工具调用', (c) => capability(c.model.tools)),
          row('结构化输出', (c) => capability(c.model.structured)),
          row('渠道 · 图片理解', (c) => capability(c.offer?.features?.vision)),
          row('渠道 · 工具调用', (c) => capability(c.offer?.features?.tools)),
          row('渠道 · 结构化输出', (c) =>
            capability(c.offer?.features?.structured),
          ),
        ],
      },
      {
        id: 'benchmarks',
        title: '公开评测',
        note: `统一 ${BENCHMARK_VERSION} · 推理设置各异，不代表同等推理预算；速度不是渠道承诺`,
        rows: [
          row('AA 智能指数', (c) =>
            datum(
              comparableBenchmark(c.model)?.score,
              comparableBenchmark(c.model)?.score.toFixed(1),
            ),
          ),
          row('评测版本', (c) => datum(comparableBenchmark(c.model)?.version)),
          row('推理设置', (c) => datum(comparableBenchmark(c.model)?.setting)),
          row('AA 参考输出速度', (c) => {
            const speed = comparableBenchmark(c.model)?.speed;
            return datum(speed, `${speed?.toFixed(1)} Token/s`);
          }),
          row('评测说明', (c) =>
            datum(
              comparableBenchmark(c.model)
                ? '同一评测版本下展示，分数与上述推理设置一同阅读。'
                : c.model.benchmark
                  ? `该配置未纳入 ${BENCHMARK_VERSION} 可比数据，原始记录见来源。`
                  : null,
            ),
          ),
        ],
      },
      {
        id: 'channels',
        title: '渠道与使用条件',
        note: '信息来自所选渠道的报价记录',
        rows: [
          row('调用模型 ID', (c) => datum(c.offer?.apiModel)),
          row('渠道 / 上游', (c) =>
            datum(
              c.route
                ? `${channels[c.route.channel]} / ${c.route.provider}`
                : null,
            ),
          ),
          row('地区', (c) => datum(c.route?.region)),
          row('模型版本对应', (c) => datum(c.offer?.versionMatch)),
          row('可用状态', (c) => datum(c.offer?.availability)),
          row('限流', (c) => datum(c.offer?.limits)),
          row('付款', (c) => datum(c.offer?.payment)),
          row('数据政策', (c) => datum(c.offer?.privacy)),
          row('量化', (c) => datum(c.offer?.quantization)),
          row('计费条件与备注', (c) =>
            datum(
              c.offer?.notes.length ? c.offer.notes : null,
              c.offer?.notes.map((note) => <p key={note}>{note}</p>),
            ),
          ),
        ],
      },
    ];
  const hiddenCount = groups
    .flatMap((g) => g.rows)
    .filter((r) => !hasDifference(r.cells.map((c) => c.value))).length;

  return (
    <section className="model-comparison" aria-label="模型参数并排对比">
      <div className="comparison-toolbar">
        <div className="compare-selection-control">
          <Button
            className="apple-primary"
            onClick={(e) =>
              setPicker({ replaceId: null, trigger: e.currentTarget })
            }
          >
            <Plus size={16} />
            选择对比模型
          </Button>
          <span>{selected.length} 款模型 · 最多 4 款</span>
        </div>
        <label className="switch-label" htmlFor="differences-only">
          <Switch
            id="differences-only"
            checked={differences}
            onCheckedChange={setDifferences}
          />
          只看差异
        </label>
      </div>
      <div className="comparison-usage">
        <div>
          <span className="comparison-usage-label">
            <SlidersHorizontal size={15} />
            统一费用口径
          </span>
          <p>
            输入{' '}
            <strong>{Number.isFinite(usage.input) ? usage.input : '—'}</strong>{' '}
            百万 + 输出{' '}
            <strong>
              {Number.isFinite(usage.output) ? usage.output : '—'}
            </strong>{' '}
            百万{' '}
            <span>
              · {modeNames[mode]} · 单次输入{' '}
              {Number.isFinite(usage.promptTokens)
                ? usage.promptTokens.toLocaleString()
                : '—'}{' '}
              Token
            </span>
          </p>
          {(usage.cacheRead > 0 || usage.cacheWrite > 0) && (
            <small>
              另计缓存读取 {usage.cacheRead} 百万、写入 {usage.cacheWrite} 百万
              Token
            </small>
          )}
        </div>
        <Button
          variant="ghost"
          className="text-button"
          aria-expanded={settings}
          aria-controls="comparison-usage-settings"
          onClick={() => setSettings(!settings)}
        >
          调整用量
          <ChevronRight size={15} className={settings ? 'rotate' : ''} />
        </Button>
      </div>
      {settings && (
        <div
          className="comparison-usage-settings"
          id="comparison-usage-settings"
        >
          {usageControls}
        </div>
      )}
      <div className="comparison-context">
        <span>
          <Info size={13} />
          默认选择官方渠道；每列可以独立更换。仅核验快照，不代表实时价格。
        </span>
        <span aria-live="polite">
          {differences
            ? `已隐藏 ${hiddenCount} 项相同参数 · 差异包含数据披露情况`
            : '横向对齐，相同口径逐项比较'}
        </span>
      </div>
      <div className="comparison-scroll-hint">
        <Columns3 size={14} />
        左右滑动查看全部模型，首列参数名固定
      </div>
      <div
        className="comparison-table-wrap"
        ref={comparisonRef}
        style={{ '--comparison-columns': columns.length } as CSSProperties}
      >
        <div className="comparison-sticky-heading">
          <Table className="comparison-table" aria-label="对比模型选择">
            <colgroup>
              <col className="comparison-label-col" />
              {columns.map((c) => (
                <col key={c.model.id} className="comparison-model-col" />
              ))}
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead className="compare-corner">
                  <span>逐项比较</span>
                  <small>
                    {catalog.snapshotDate}
                    <br />
                    数据快照
                  </small>
                </TableHead>
                {columns.map((c) => (
                  <TableHead key={c.model.id} scope="col">
                    <div className="compare-model-heading">
                      <span className="compare-model-vendor">
                        {c.model.vendor} <span>· {c.model.tier}</span>
                      </span>
                      <h2>{c.model.name}</h2>
                      <div className="compare-model-actions">
                        <button
                          className="text-button"
                          onClick={(e) =>
                            setPicker({
                              replaceId: c.model.id,
                              trigger: e.currentTarget,
                            })
                          }
                          aria-label={`更换 ${c.model.name}`}
                        >
                          更换模型
                          <ChevronRight size={12} />
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={selected.length <= 2}
                          aria-label={`从对比中移除 ${c.model.name}`}
                          title={
                            selected.length <= 2
                              ? '至少保留 2 款模型'
                              : '移除此模型'
                          }
                          onClick={() =>
                            setSelected((prev) =>
                              prev.filter((id) => id !== c.model.id),
                            )
                          }
                        >
                          <X size={14} />
                        </Button>
                      </div>
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
          </Table>
        </div>
        <div className="comparison-specs">
          <Table
            className="comparison-table"
            aria-label={`${selected.length} 款模型参数对比`}
          >
            <colgroup>
              <col className="comparison-label-col" />
              {columns.map((c) => (
                <col key={c.model.id} className="comparison-model-col" />
              ))}
            </colgroup>
            <TableHeader className="comparison-accessible-headings">
              <TableRow>
                <TableHead scope="col">
                  <span className="sr-only">参数</span>
                </TableHead>
                {columns.map((c) => (
                  <TableHead key={c.model.id} scope="col">
                    <span className="sr-only">{c.model.name}</span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="compare-cost-row">
                <TableHead scope="row">
                  <strong>预估 Token 成本</strong>
                  <small>
                    按上述累计用量
                    <br />
                    不含附加费用
                  </small>
                </TableHead>
                {columns.map((c) => (
                  <TableCell key={c.model.id}>
                    <div className="compare-cost" aria-live="polite">
                      <strong>
                        {formatMoney(c.result?.total ?? null, usage.currency)}
                      </strong>
                      <small>
                        {c.result?.reason ??
                          (c.offer
                            ? `${usage.currency} · ${c.offer.verified ? '已核验报价' : '待核验'}`
                            : `所选渠道暂无${modeNames[mode]}报价`)}
                      </small>
                    </div>
                    <div className="compare-route-picker">
                      <Select
                        value={c.route ? calculatorRouteKey(c.route) : ''}
                        onValueChange={(v) => {
                          if (v !== null)
                            setRouteKeys((prev) => ({
                              ...prev,
                              [c.model.id]: v,
                            }));
                        }}
                      >
                        <SelectTrigger
                          className="apple-select"
                          aria-label={`${c.model.name} 对比渠道`}
                        >
                          <SelectValue>
                            {c.route
                              ? `${channels[c.route.channel]} · ${c.route.provider}`
                              : '暂无渠道'}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent
                          className="comparison-route-options"
                          align="start"
                          alignItemWithTrigger={false}
                        >
                          {c.routes.map((o) => (
                            <SelectItem
                              key={calculatorRouteKey(o)}
                              value={calculatorRouteKey(o)}
                            >
                              {channels[o.channel]} · {o.provider} · {o.region}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {c.route && <ChannelLink offer={c.route} />}
                    </div>
                    <p className="compare-route-region">
                      {c.route?.region ?? UNKNOWN}
                    </p>
                    {c.offer && (
                      <button
                        className="text-button"
                        onClick={() => onOfferDetails(c.offer!)}
                      >
                        报价详情与限制
                        <ChevronRight size={12} />
                      </button>
                    )}
                  </TableCell>
                ))}
              </TableRow>
              {groups.map((group) => {
                const visible = differences
                  ? group.rows.filter((r) =>
                      hasDifference(r.cells.map((c) => c.value)),
                    )
                  : group.rows;
                if (!visible.length) return null;
                return (
                  <ComparisonGroup
                    key={group.id}
                    title={group.title}
                    note={group.note}
                    rows={visible}
                    columns={columns}
                  />
                );
              })}
              <TableRow className="comparison-group-heading">
                <TableHead colSpan={columns.length + 1}>
                  <h3>证据来源</h3>
                  <p>模型规格与所选渠道分别溯源，日期为核验日期</p>
                </TableHead>
              </TableRow>
              <TableRow className="comparison-spec-row">
                <TableHead scope="row">资料与报价</TableHead>
                {columns.map((c) => (
                  <TableCell key={c.model.id}>
                    <div className="comparison-sources">
                      {[
                        ...new Set([
                          ...c.model.sourceIds,
                          ...(c.offer?.sourceIds ?? []),
                          ...(c.model.benchmark
                            ? [c.model.benchmark.sourceId]
                            : []),
                        ]),
                      ].map((id) => {
                        const source = sourceById.get(id);
                        return source ? (
                          <a
                            key={id}
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {source.title}
                            <small>{source.checkedAt} ↗</small>
                          </a>
                        ) : null;
                      })}
                    </div>
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
      <p className="comparison-footnote">
        四类 Token 分别计费；思考 Token
        按渠道规则计入输出，不重复添加。暂无可靠数据不等于不支持；不同版本、推理设置与渠道限制请结合来源阅读。
      </p>
      {picker && (
        <ModelPicker
          selected={selected}
          replaceId={picker.replaceId}
          returnFocus={picker.trigger}
          onClose={() => setPicker(null)}
          onApply={(ids) => {
            setSelected(ids);
            setPicker(null);
          }}
        />
      )}
    </section>
  );
}

function ComparisonGroup({
  title,
  note,
  rows,
  columns,
}: {
  title: string;
  note: string;
  rows: SpecRow[];
  columns: Column[];
}) {
  return (
    <>
      <TableRow className="comparison-group-heading">
        <TableHead colSpan={columns.length + 1}>
          <h3>{title}</h3>
          <p>{note}</p>
        </TableHead>
      </TableRow>
      {rows.map((row) => (
        <TableRow
          key={row.label}
          className="comparison-spec-row"
          data-different={hasDifference(row.cells.map((c) => c.value))}
        >
          <TableHead scope="row">{row.label}</TableHead>
          {row.cells.map((cell, index) => (
            <TableCell key={columns[index].model.id}>{cell.content}</TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}
