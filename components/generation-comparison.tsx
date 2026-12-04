'use client';

import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, ChevronsLeftRight, Plus, X } from 'lucide-react';
import { ModelPicker, type PickerModel } from './model-picker';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import { NativeSelect } from './ui/native-select';
import { Table } from './ui/table';
import { useComparisonScroll } from '@/hooks/use-comparison-scroll';
import { catalog, type Currency } from '@/lib/catalog';
import {
  catalogRows,
  releaseByModel,
  type GenerationKind,
  type GenerationOffer,
} from '@/lib/generation-catalog';
import { convert } from '@/lib/pricing';
import { COMPARISON_LIMIT } from '@/lib/comparison';
import { estimateVideoClip, supportsResolution } from '@/lib/video-comparison';

interface MediaModel extends PickerModel {
  offers: GenerationOffer[];
}

function groupModels(kind: GenerationKind) {
  const groups = new Map<string, MediaModel>();
  for (const row of catalogRows.filter((r) => r.kind === kind)) {
    const id = row.vendor + '/' + row.model;
    const model = groups.get(id) ?? {
      id,
      name: row.model,
      vendor: row.vendor,
      description: '',
      searchTerms: '',
      offers: [],
    };
    model.offers.push(row);
    groups.set(id, model);
  }
  for (const model of groups.values()) {
    const channels = [...new Set(model.offers.map((r) => r.channel))];
    model.description = channels.join('、');
    model.searchTerms = [...new Set(model.offers.map((r) => r.apiModel))].join(
      ' ',
    );
  }
  return groups;
}
const groups = { image: groupModels('image'), video: groupModels('video') };
const defaults = {
  image: ['Seedream 5.5', 'FLUX 3.1 Image', '可灵 Image 4.0'],
  video: ['MAGI-2', '可灵 4.0', 'Veo 3.1'],
};
const resolutions = [
  '360p',
  '480p',
  '540p',
  '720p',
  '768p',
  '1080p',
  '2K',
  '4K',
];
function sourceLink(url: string, label: string) {
  return (
    <a
      className="text-button"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
      <ArrowUpRight size={13} />
    </a>
  );
}
function format(value: number | null, currency: string) {
  return value === null
    ? '暂无报价'
    : new Intl.NumberFormat('zh-CN', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
      }).format(value);
}

export function GenerationComparison({
  kind,
  currency,
  fx,
  active,
}: {
  kind: GenerationKind;
  currency: Currency;
  fx: number;
  active: boolean;
}) {
  const video = kind === 'video';
  const label = video ? '视频' : '图片';
  const choices = [...groups[kind].values()];
  const [selected, setSelected] = useState(() => {
    const initial = defaults[kind]
      .map((name) => choices.find((m) => m.name === name)?.id)
      .filter((id): id is string => !!id);
    return [...new Set([...initial, ...choices.map((m) => m.id)])].slice(0, 3);
  });
  const [picker, setPicker] = useState<{
    replaceId: string | null;
    trigger: HTMLElement;
  } | null>(null);
  const [resolution, setResolution] = useState('1080p');
  const [duration, setDuration] = useState('8');
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [differences, setDifferences] = useState(false);
  const seconds = Number(duration);
  const validDuration = Number.isSafeInteger(seconds) && seconds > 0;
  const ref = useRef<HTMLDivElement>(null);
  useComparisonScroll(ref, active);

  const columns = selected.map((id) => {
    const model = groups[kind].get(id)!;
    const options = model.offers.filter(
      (r) => !video || supportsResolution(r, resolution),
    );
    const key = video ? id + '/' + resolution : id;
    const manual = options.find((r) => r.id === overrides[key]);
    const preferred = video
      ? options.find(
          (r) =>
            validDuration &&
            estimateVideoClip(r, resolution, seconds).total !== null,
        )
      : options.find((r) => r.unit === '张');
    const offer = manual ?? preferred ?? options[0];
    const estimate =
      video && offer && validDuration
        ? estimateVideoClip(offer, resolution, seconds)
        : null;
    const converted = (n: number | null) =>
      format(
        offer ? convert(n, offer.currency as Currency, currency, fx) : null,
        currency,
      );
    const price = offer
      ? converted(offer.price) + ' / ' + offer.unit
      : '暂无报价';
    return {
      model,
      sizes: video
        ? resolutions
            .filter((size) =>
              model.offers.some((r) => supportsResolution(r, size)),
            )
            .join('、')
        : '',
      options,
      key,
      offer,
      estimate,
      price,
      total: converted(estimate?.total ?? null),
      rate: converted(estimate?.perSecond ?? null),
    };
  });
  type Column = (typeof columns)[number];
  const grid = (
    <colgroup>
      <col className="comparison-label-col" />
      {selected.map((id) => (
        <col key={id} className="comparison-model-col" />
      ))}
    </colgroup>
  );
  function specRow(
    title: string,
    value: (col: Column) => string,
    render?: (col: Column) => ReactNode,
  ) {
    if (differences && new Set(columns.map(value)).size < 2) return null;
    return (
      <tr>
        <th scope="row">{title}</th>
        {columns.map((col) => (
          <td key={col.model.id}>{render ? render(col) : value(col)}</td>
        ))}
      </tr>
    );
  }
  return (
    <section
      className="model-comparison media-comparison"
      aria-label={label + '模型并排对比'}
    >
      <div className="title-row">
        <div>
          <h1>{label}模型对比</h1>
          <p className="subtitle">
            {video
              ? '按同一分辨率和成片时长，比较生成一条视频的费用。'
              : '并排查看各模型的生成规格、渠道和计费单位。'}
          </p>
        </div>
        <span className="snapshot-badge">
          <span className="dot" />
          价格快照 · {catalog.snapshotDate.replaceAll('-', '.')}
        </span>
      </div>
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
          <span>
            {selected.length} 款模型 · 最多 {COMPARISON_LIMIT} 款
          </span>
        </div>
        <label className="switch-label" htmlFor={kind + '-differences'}>
          <Switch
            id={kind + '-differences'}
            checked={differences}
            onCheckedChange={setDifferences}
          />
          只看差异
        </label>
      </div>
      {video && (
        <div className="panel media-scenario">
          <label>
            输出分辨率
            <NativeSelect
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
            >
              {resolutions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </NativeSelect>
          </label>
          <label>
            成片时长（秒）
            <input
              type="number"
              min={1}
              step={1}
              value={duration}
              aria-invalid={!validDuration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </label>
          <span>
            {validDuration
              ? '每列可单独选择渠道、音轨和报价规格。'
              : '请输入大于零的整数秒数。'}
          </span>
        </div>
      )}
      <div className="comparison-scroll-hint">
        <ChevronsLeftRight size={15} />
        左右滑动查看所有模型
      </div>
      <div
        ref={ref}
        className="comparison-table-wrap"
        style={{ '--comparison-columns': selected.length } as CSSProperties}
      >
        <div className="comparison-sticky-heading">
          <Table className="comparison-table" aria-label={label + '模型选择'}>
            {grid}
            <thead>
              <tr>
                <th scope="col" className="compare-corner">
                  <span>逐项比较</span>
                </th>
                {columns.map(({ model }) => (
                  <th scope="col" key={model.id} aria-label={model.name}>
                    <div className="compare-model-heading">
                      <span className="compare-model-vendor">
                        {model.vendor}
                      </span>
                      <h2>{model.name}</h2>
                      <div className="compare-model-actions">
                        <button
                          className="text-button"
                          aria-label={'更换 ' + model.name}
                          onClick={(e) =>
                            setPicker({
                              replaceId: model.id,
                              trigger: e.currentTarget,
                            })
                          }
                        >
                          更换模型
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={selected.length <= 2}
                          aria-label={'移除 ' + model.name}
                          onClick={() =>
                            setSelected((prev) =>
                              prev.filter((id) => id !== model.id),
                            )
                          }
                        >
                          <X size={14} />
                        </Button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
          </Table>
        </div>
        <div className="comparison-specs">
          <Table
            className="comparison-table media-spec-table"
            aria-label={label + '模型参数与费用'}
          >
            {grid}
            <thead className="comparison-accessible-headings">
              <tr>
                <th scope="col">
                  <span className="sr-only">参数</span>
                </th>
                {columns.map((c) => (
                  <th scope="col" key={c.model.id}>
                    <span className="sr-only">{c.model.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="media-total">
                <th scope="row">{video ? '预计生成一条' : '所选规格单价'}</th>
                {columns.map((c) => (
                  <td key={c.model.id}>
                    <strong>{video ? c.total : c.price}</strong>
                    {video && (
                      <small>
                        {validDuration
                          ? resolution + ' · ' + seconds + ' 秒'
                          : '时长待填写'}
                      </small>
                    )}
                  </td>
                ))}
              </tr>
              {video && (
                <tr>
                  <th scope="row">每秒成片</th>
                  {columns.map((c) => (
                    <td key={c.model.id}>{c.rate}</td>
                  ))}
                </tr>
              )}
              <tr>
                <th scope="row">渠道与报价规格</th>
                {columns.map((c) => (
                  <td key={c.model.id}>
                    {c.offer ? (
                      <label>
                        <span className="sr-only">
                          {c.model.name} 渠道与报价规格
                        </span>
                        <NativeSelect
                          value={overrides[c.key] ?? ''}
                          onChange={(e) =>
                            setOverrides((prev) => ({
                              ...prev,
                              [c.key]: e.target.value,
                            }))
                          }
                        >
                          <option value="">自动匹配报价</option>
                          {c.options.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.channel} · {r.spec}（每{r.unit}）
                            </option>
                          ))}
                        </NativeSelect>
                        <small>
                          {c.offer.channel} · {c.offer.spec}
                        </small>
                      </label>
                    ) : (
                      <>
                        <span>暂无 {resolution} 报价</span>
                        <small>
                          {c.sizes
                            ? '已收录规格：' + c.sizes
                            : '渠道未列明输出分辨率。'}
                        </small>
                      </>
                    )}
                  </td>
                ))}
              </tr>
              {video &&
                specRow('估算依据', (c) =>
                  !validDuration
                    ? '请输入有效时长。'
                    : c.estimate?.note || '所选分辨率暂无可核验报价。',
                )}
              {specRow('原币单价', (c) =>
                c.offer
                  ? format(c.offer.price, c.offer.currency) +
                    ' / ' +
                    c.offer.unit
                  : '暂无报价',
              )}
              {specRow(
                '计费条件',
                (c) => c.offer?.conditions || '暂无可靠数据',
              )}
              {video
                ? specRow('已收录分辨率', (c) => c.sizes || '待核验')
                : specRow('已收录计费单位', (c) =>
                    [...new Set(c.model.offers.map((r) => r.unit))].join('、'),
                  )}
              {specRow('已收录渠道', (c) => c.model.description)}
              {specRow('API 型号', (c) => c.offer?.apiModel ?? '—')}
              {specRow(
                '公开日期',
                (c) => releaseByModel[c.model.name]?.date ?? '待核验',
                (c) => {
                  const r = releaseByModel[c.model.name];
                  return r
                    ? sourceLink(r.source, (r.label ?? '发布于') + ' ' + r.date)
                    : '待核验';
                },
              )}
              <tr>
                <th scope="row">来源</th>
                {columns.map((c) => (
                  <td key={c.model.id}>
                    {c.offer ? (
                      <div className="media-evidence">
                        {sourceLink(c.offer.source, '渠道定价')}
                        {c.estimate?.source &&
                          c.estimate.source !== c.offer.source &&
                          sourceLink(c.estimate.source, '时长与规格')}
                        {c.offer.conversion &&
                          c.offer.conversion.source !== c.offer.source &&
                          c.offer.conversion.source !== c.estimate?.source &&
                          sourceLink(c.offer.conversion.source, '换算依据')}
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </Table>
        </div>
      </div>
      {picker && (
        <ModelPicker
          choices={choices}
          selected={selected}
          replaceId={picker.replaceId}
          returnFocus={picker.trigger}
          onApply={(ids) => {
            setSelected(ids);
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </section>
  );
}
