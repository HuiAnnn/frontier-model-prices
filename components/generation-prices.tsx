'use client';

import { useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import offers from '@/data/generation.json';
import releases from '@/data/generation-releases.json';
import { NativeSelect } from '@/components/ui/native-select';
import type { Currency } from '@/lib/catalog';
import { catalog } from '@/lib/catalog';
import { convert } from '@/lib/pricing';

interface GenerationOffer {
  id: string;
  kind: string;
  model: string;
  vendor: string;
  apiModel: string;
  channel: string;
  currency: string;
  price: number | null;
  unit: string;
  spec: string;
  conditions: string;
  source: string;
  checkedAt: string;
}
const catalogRows: GenerationOffer[] = offers;
const releaseByModel: Partial<
  Record<string, { date: string; source: string }>
> = releases;

export function GenerationPrices({
  kind,
  currency,
  fx,
}: {
  kind: 'image' | 'video';
  currency: Currency;
  fx: number;
}) {
  const [query, setQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [vendor, setVendor] = useState('');
  const [sort, setSort] = useState('price-asc');
  const byDate = sort.startsWith('date-');
  const all = catalogRows.filter((row) => row.kind === kind);
  const vendors = [...new Set(all.map((row) => row.vendor))];
  const units = [...new Set(all.map((row) => row.unit))].sort(
    (a, b) => Number(a.includes('Token')) - Number(b.includes('Token')),
  );
  const rows = all.filter(
    (row) =>
      (!vendor || row.vendor === vendor) &&
      (!unitFilter || row.unit === unitFilter) &&
      [row.model, row.apiModel, row.vendor, row.spec, row.channel]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const rate = (row: GenerationOffer) =>
    convert(row.price, row.currency as Currency, currency, fx);
  const money = (value: number, code: string) =>
    new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: value >= 1 ? 2 : 4,
      minimumFractionDigits: 2,
    }).format(value);
  return (
    <>
      <div className="title-row">
        <div>
          <h1>{kind === 'image' ? '图片生成' : '视频生成'}</h1>
          <p className="subtitle">
            {new Set(all.map((r) => r.vendor + '/' + r.model)).size} 款模型 ·{' '}
            {all.length} 条规格报价
          </p>
        </div>
        <span className="snapshot-badge">
          <span className="dot" />
          价格快照 · {catalog.snapshotDate.replaceAll('-', '.')}
        </span>
      </div>
      <div className="gen-filters panel">
        <label className="gen-search">
          <Search size={16} />
          <input
            aria-label="搜索生成模型"
            placeholder="搜索模型、渠道或规格"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <NativeSelect
          aria-label="筛选生成模型厂商"
          value={vendor}
          onChange={(e) => setVendor(e.target.value)}
        >
          <option value="">全部厂商</option>
          {vendors.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="筛选计费单位"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
        >
          <option value="">全部计费单位</option>
          {units.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="排序方式"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="price-asc">单价从低到高</option>
          <option value="price-desc">单价从高到低</option>
          <option value="date-desc">发布时间从新到旧</option>
          <option value="date-asc">发布时间从旧到新</option>
        </NativeSelect>
      </div>
      {(byDate ? [null] : units).map((unit) => {
        const group = rows
          .filter((row) => unit === null || row.unit === unit)
          .sort((a, b) => {
            if (byDate) {
              const left = releaseByModel[a.model]?.date;
              const right = releaseByModel[b.model]?.date;
              if (!left || !right) return Number(!left) - Number(!right);
              const order = left.localeCompare(right);
              return sort === 'date-desc' ? -order : order;
            }
            const x = rate(a),
              y = rate(b);
            if (x === null || y === null)
              return Number(x === null) - Number(y === null);
            return sort === 'price-desc' ? y - x : x - y;
          });
        if (!group.length) return null;
        return (
          <section key={unit ?? 'chronology'} className="gen-section">
            <h2>
              {unit === null ? '按发布时间' : `按${unit}计费`}{' '}
              <small>{group.length} 条报价</small>
            </h2>
            <div className="panel gen-table-wrap">
              <table className="gen-table">
                <thead>
                  <tr>
                    <th>模型与渠道</th>
                    <th>生成规格与条件</th>
                    <th>{unit === null ? '单价' : `每${unit}价格`}</th>
                  </tr>
                </thead>
                <tbody>
                  {group.map((row) => {
                    const value = rate(row);
                    const release = releaseByModel[row.model];
                    return (
                      <tr key={row.id}>
                        <td>
                          <b>{row.model}</b>
                          <span>
                            {row.vendor} · {row.channel}
                          </span>
                          <code>{row.apiModel}</code>
                          {byDate &&
                            (release ? (
                              <a
                                href={release.source}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                发布于{' '}
                                <time dateTime={release.date}>
                                  {release.date}
                                </time>
                                <ArrowUpRight size={12} />
                              </a>
                            ) : (
                              <span>发布时间待核验</span>
                            ))}
                        </td>
                        <td>
                          <b>{row.spec}</b>
                          <span>{row.conditions}</span>
                        </td>
                        <td>
                          <strong>
                            {value === null ? '待核验' : money(value, currency)}
                          </strong>
                          {byDate && <span>每{row.unit}</span>}
                          {row.price !== null && row.currency !== currency && (
                            <span>原价 {money(row.price, row.currency)}</span>
                          )}
                          <a
                            href={row.source}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${row.model} ${row.spec} 定价来源，核验于 ${row.checkedAt}`}
                          >
                            定价来源 <ArrowUpRight size={13} />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      {!rows.length && (
        <p className="gen-empty">
          没有符合条件的报价。
          <button
            className="text-button"
            onClick={() => {
              setQuery('');
              setVendor('');
              setUnitFilter('');
            }}
          >
            清除筛选
          </button>
        </p>
      )}
      <p className="page-footer">
        {byDate
          ? '按模型公开发布日排序，日期待核验的型号排在最后。'
          : '各组按相同计费单位排序。'}
        币种换算采用 1 USD ≈ {fx.toFixed(4)} CNY。
      </p>
    </>
  );
}
