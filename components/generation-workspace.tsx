'use client';

import { useState } from 'react';
import { GenerationPrices } from './generation-prices';
import { GenerationComparison } from './generation-comparison';
import type { Currency } from '@/lib/catalog';
import type { GenerationKind } from '@/lib/generation-catalog';

export function GenerationWorkspace({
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
  const [section, setSection] = useState<'overview' | 'compare'>('overview');
  const [opened, setOpened] = useState(false);
  return (
    <>
      <nav
        className="text-navigation"
        aria-label={kind === 'video' ? '视频页面导航' : '图片页面导航'}
      >
        <button
          aria-current={section === 'overview' ? 'page' : undefined}
          onClick={() => setSection('overview')}
        >
          价格总览
        </button>
        <button
          aria-current={section === 'compare' ? 'page' : undefined}
          onClick={() => {
            setOpened(true);
            setSection('compare');
          }}
        >
          模型对比
        </button>
      </nav>
      {active && section === 'overview' && (
        <GenerationPrices kind={kind} currency={currency} fx={fx} />
      )}
      {opened && (
        <div hidden={section !== 'compare'}>
          <GenerationComparison
            kind={kind}
            currency={currency}
            fx={fx}
            active={active && section === 'compare'}
          />
        </div>
      )}
    </>
  );
}
