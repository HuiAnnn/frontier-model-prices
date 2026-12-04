'use client';
import { useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { catalog } from '@/lib/catalog';
import { formatTokens } from '@/lib/pricing';
import { COMPARISON_LIMIT, validComparison } from '@/lib/comparison';

export interface PickerModel {
  id: string;
  name: string;
  vendor: string;
  description: string;
  searchTerms?: string;
}

const textChoices: (PickerModel & { tier: string })[] = catalog.models.map(
  (model) => ({
    id: model.id,
    name: model.name,
    vendor: model.vendor,
    tier: model.tier,
    description: `${formatTokens(model.context)} 上下文 · ${
      model.vision === null
        ? '图片能力待核验'
        : model.vision
          ? '图片理解'
          : '文本模型'
    }`,
  }),
);

export function ModelPicker({
  choices = textChoices,
  selected,
  replaceId,
  returnFocus,
  onApply,
  onClose,
}: {
  choices?: PickerModel[];
  selected: string[];
  replaceId: string | null;
  returnFocus: HTMLElement;
  onApply: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(selected);
  const [query, setQuery] = useState('');
  const [vendor, setVendor] = useState('all');
  const modelsById = new Map(choices.map((model) => [model.id, model]));
  const vendors = [...new Set(choices.map((model) => model.vendor))];
  const results = choices.filter(
    (m) =>
      (vendor === 'all' || m.vendor === vendor) &&
      [m.name, m.id, m.vendor, m.searchTerms]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  function choose(id: string) {
    if (replaceId) {
      const next = selected.map((current) =>
        current === replaceId ? id : current,
      );
      if (validComparison(next, choices)) onApply(next);
    } else {
      setDraft((current) =>
        current.includes(id)
          ? current.filter((item) => item !== id)
          : current.length < COMPARISON_LIMIT
            ? [...current, id]
            : current,
      );
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="model-picker-dialog"
        showCloseButton={false}
        finalFocus={() => returnFocus}
      >
        <DialogHeader>
          <span className="eyebrow">CHOOSE YOUR MODELS</span>
          <DialogTitle>
            {replaceId ? '换一个模型，继续比较。' : '你想比较哪些模型？'}
          </DialogTitle>
          <DialogDescription>
            {replaceId
              ? '搜索型号或按厂商浏览，点击即可替换当前一列。'
              : `从 ${choices.length} 款模型中选择 2–4 款，已选顺序就是对比顺序。`}
          </DialogDescription>
        </DialogHeader>
        <Button
          className="picker-close"
          variant="ghost"
          size="icon"
          aria-label="关闭模型选择"
          onClick={onClose}
        >
          <X size={18} />
        </Button>
        <div className="picker-search">
          <Search size={19} />
          <Input
            aria-label="搜索对比模型"
            placeholder="搜索模型名称、版本或厂商"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="清除模型搜索"
              onClick={() => setQuery('')}
            >
              <X size={15} />
            </Button>
          )}
        </div>
        <div className="picker-vendors" aria-label="按厂商筛选模型">
          {[
            { id: 'all', label: '全部厂商' },
            ...vendors.map((v) => ({ id: v, label: v })),
          ].map((v) => (
            <Button
              key={v.id}
              variant="ghost"
              aria-pressed={vendor === v.id}
              onClick={() => setVendor(v.id)}
            >
              {v.label}
            </Button>
          ))}
        </div>
        {!replaceId && (
          <div className="picker-selected" aria-label="已选模型">
            {draft.map((id) => (
              <button
                key={id}
                onClick={() => choose(id)}
                aria-label={`移除 ${modelsById.get(id)?.name ?? id}`}
              >
                <span>{modelsById.get(id)?.name ?? id}</span>
                <X size={12} />
              </button>
            ))}
            {draft.length === 0 && <span>选择模型后会显示在这里</span>}
          </div>
        )}
        <p className="picker-count" aria-live="polite">
          {results.length} 款符合条件
          {!replaceId && draft.length === COMPARISON_LIMIT
            ? ' · 已选满 4 款，移除一个后可继续添加'
            : ''}
        </p>
        <div className="picker-results">
          {results.map((model) => {
            const checked = draft.includes(model.id);
            const disabled = replaceId
              ? selected.includes(model.id) && model.id !== replaceId
              : !checked && draft.length >= COMPARISON_LIMIT;
            return (
              <button
                key={model.id}
                className="picker-model"
                aria-pressed={checked}
                disabled={disabled}
                onClick={() => choose(model.id)}
              >
                <span className="picker-model-text">
                  <small>
                    {model.vendor}
                    {'tier' in model && typeof model.tier === 'string'
                      ? ` · ${model.tier}`
                      : ''}
                  </small>
                  <strong>{model.name}</strong>
                  <span>{model.description}</span>
                </span>
                <span className="picker-check" aria-hidden="true">
                  {checked && <Check size={15} />}
                </span>
              </button>
            );
          })}
          {results.length === 0 && (
            <div className="picker-empty">
              <Search size={24} />
              <strong>没有找到这个模型</strong>
              <span>试试更短的型号名称，或切换到全部厂商。</span>
              <Button
                variant="outline"
                onClick={() => {
                  setQuery('');
                  setVendor('all');
                }}
              >
                清除筛选
              </Button>
            </div>
          )}
        </div>
        <div className="picker-footer">
          <span>
            {replaceId
              ? '灰色型号已在其他列中'
              : `已选 ${draft.length} / ${COMPARISON_LIMIT} 款`}
          </span>
          <div>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            {!replaceId && (
              <Button
                className="apple-primary"
                disabled={!validComparison(draft, choices)}
                onClick={() => onApply(draft)}
              >
                比较所选模型
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
