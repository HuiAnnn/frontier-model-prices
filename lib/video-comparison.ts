import type { GenerationOffer } from './generation-catalog';
import { videoPricePerSecond } from './video-pricing.ts';

interface DurationRule {
  range?: readonly [number, number];
  choices?: readonly number[];
  source?: string;
  note?: string;
}

export interface VideoClipEstimate {
  total: number | null;
  perSecond: number | null;
  note: string;
  source?: string;
}

const falApi = (model: string) => 'https://fal.ai/models/' + model + '/api';
const runwayInputs = 'https://docs.dev.runwayml.com/assets/inputs/';
const grokGeneration =
  'https://docs.x.ai/developers/model-capabilities/video/generation';
const ltxModel = 'https://docs.ltx.io/models/ltx-2-5';
const veoModel = 'https://aistudio.google.com/docs/veo';
const klingPro = 'fal-ai/kling-video/v3/pro/text-to-video';
const ray = 'luma/agent/ray/v3.2/text-to-video';
const hailuo = 'fal-ai/minimax/hailuo-2.3/pro/text-to-video';
const alephResolutions = ['360p', '480p', '540p', '720p', '768p', '1080p'];

const ranges: Record<string, Record<string, DurationRule>> = {
  fal: {
    'kling/v4/text-to-video': { range: [3, 30] },
    'kling/v4/flash/text-to-video': { range: [3, 20] },
    [klingPro]: {
      range: [3, 15],
      source: 'https://fal.ai/learn/devs/kling-4-0-vs-kling-3-0',
      note: 'Pro 横版默认输出对应 1080p。',
    },
    'fal-ai/pixverse/v6/text-to-video': { range: [1, 15] },
    'fal-ai/pixverse/c1/text-to-video': { range: [1, 15] },
    'alibaba/happy-horse/v1.1/text-to-video': { range: [3, 15] },
    'blackforestlabs/flux-3-max/image-to-video': { range: [5, 20] },
    'minimax/h3-max/text-to-video': {
      range: [1, 15],
      source:
        'https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/h3-max/text-to-video',
      note: '按请求时长估算，实际输出可能比请求长约 0.7 秒。',
    },
  },
  'Runway API': {
    'gen4.5': { range: [2, 10], source: 'https://docs.dev.runwayml.com/api/' },
    aleph2: {
      range: [2, 30],
      source: runwayInputs,
      note: '以同分辨率、同时长且不高于 30 fps 的源视频进行编辑。',
    },
    seedance2_5: { range: [4, 30], source: runwayInputs },
    seedance2_5_flash: { range: [4, 30], source: runwayInputs },
    'gemini_omni_flash_1.2': { range: [3, 15], source: runwayInputs },
  },
  'Gemini API': {
    'gemini-omni-1.2-flash': {
      range: [3, 15],
      source:
        'https://blog.google/innovation-and-ai/technology/developers-tools/introducing-gemini-omni-1-2-flash/',
      note: '仅估算视频输出，输入及额外文本输出按实际用量另计。',
    },
  },
  'xAI API': {
    'grok-imagine-video-1.5': {
      range: [1, 15],
      source: grokGeneration,
      note: '仅含视频输出，图像输入另计。',
    },
    'grok-imagine-video-1.5-lite': {
      range: [1, 15],
      source: grokGeneration,
      note: '仅含视频输出，1080p 由 720p 放大。',
    },
  },
  'Sand AI API': {
    'magi-2': {
      range: [4, 30],
      source: 'https://platform.sand.ai/docs/ark-generations',
    },
  },
  'Sand AI API（中国）': {
    'magi-2': {
      range: [4, 30],
      source: 'https://platform.sandai.cn/docs/ark-generations',
    },
  },
  SandBase: { 'sandai/magi-2/text-to-video': { range: [4, 30] } },
  WaveSpeedAI: { 'vidu/q4/reference-to-video': { range: [3, 16] } },
  'Pika API': {
    'pika/pika-h3-flex/text-to-video': {
      range: [3, 15],
      note: '按标准价。1080p、2K、4K 为放大输出。',
    },
  },
  Runware: {
    'heygen:video@1.0': {
      range: [5, 30],
      note: '按文生或首帧图生计费。超过 15 秒需使用支持该时长的提示增强模式。',
    },
  },
  '阿里云百炼（北京）': {
    'wan3.0-video': {
      range: [2, 30],
      source:
        'https://help.aliyun.com/zh/model-studio/wan3-video-generation-api-reference',
    },
    'wan3.0-video-prime': {
      range: [2, 30],
      source:
        'https://help.aliyun.com/zh/model-studio/wan3-video-generation-api-reference',
      note: '按 Prime 刊例及无视频输入估算。自动降档的请求按实际模型结算。',
    },
  },
  '阿里云百炼（全球）': {
    'happyhorse-1.1-t2v': {
      range: [3, 15],
      source:
        'https://help.aliyun.com/en/model-studio/video-generate-edit-model/',
    },
  },
  '腾讯云 TokenHub': {
    'hy-video-v1.5': {
      choices: [5],
      source: 'https://cloud.tencent.com/document/product/1823/137202',
    },
    'wand-vega-video-1.0-lite': {
      range: [4, 15],
      source: 'https://cloud.tencent.com/document/product/1823/135738',
      note: '按无参考视频及最多五张参考图估算。',
    },
    'pixverse-video-v6.0-max': {
      range: [1, 15],
      source: 'https://cloud.tencent.com/document/product/1823/135325',
    },
  },
  'MiniMax API': {
    'MiniMax-H3': {
      range: [4, 15],
      source:
        'https://platform.minimax.io/docs/api-reference/video-generation-v2-create',
    },
    'MiniMax-H3-Highspeed': {
      range: [4, 15],
      source:
        'https://platform.minimax.io/docs/api-reference/video-generation-v2-create',
    },
    'MiniMax-H3-Lite': {
      range: [4, 15],
      source:
        'https://platform.minimax.io/docs/api-reference/video-generation-v2-create',
    },
  },
  火山方舟: {
    'doubao-seedance-2-5-260628': {
      range: [4, 30],
      source:
        'https://console.volcengine.com/ark/region:cn-beijing/docs/seedance-2-5',
    },
    'doubao-seedance-2-5-flash-261115': {
      range: [4, 30],
      source:
        'https://console.volcengine.com/ark/region:cn-beijing/docs/seedance-2-5',
    },
  },
  'BFL API': {
    'flux-3-video': {
      range: [5, 20],
      source: 'https://help.bfl.ai/articles/7342522296-what-is-flux-3',
    },
  },
};

export function supportsResolution(
  row: GenerationOffer,
  resolution: string,
): boolean {
  if (row.kind !== 'video') return false;
  const tier = resolution.toLowerCase();
  if (row.apiModel === 'aleph2' && row.channel === 'Runway API')
    return alephResolutions.includes(tier);
  if (row.apiModel === klingPro && row.channel === 'fal')
    return tier === '1080p';
  const tiers = row.spec.toLowerCase().match(/\b(?:\d+p|[24]k)\b/g);
  return tiers?.includes(tier) ?? false;
}

function durationRule(
  row: GenerationOffer,
  resolution: string,
): DurationRule | undefined {
  const { channel, apiModel } = row;
  if (
    (channel === 'fal' && apiModel === 'fal-ai/veo3.1') ||
    (channel === 'Google Cloud' &&
      ['veo-3.1-fast-generate-001', 'veo-3.1-lite-generate-001'].includes(
        apiModel,
      ))
  ) {
    return {
      choices: resolution === '720p' ? [4, 6, 8] : [8],
      source: veoModel,
    };
  }
  if (
    channel === 'LTX API' &&
    ['ltx-2-5-fast', 'ltx-2-5-pro'].includes(apiModel)
  ) {
    const longClips =
      apiModel === 'ltx-2-5-fast' && ['720p', '1080p'].includes(resolution);
    return {
      choices: longClips ? [6, 8, 10, 12, 14, 16, 18, 20] : [6, 8, 10],
      source: ltxModel,
      note: longClips ? '按 24 或 25 fps 文生视频估算。' : undefined,
    };
  }
  if (
    channel === 'fal' &&
    apiModel === ray &&
    row.unit === '条' &&
    row.conversion?.billedUnits === 1
  ) {
    return {
      choices: [row.conversion.outputSeconds],
      source: row.source,
      note: '按所选规格收取一条的固定费用。',
    };
  }
  const rule = ranges[channel]?.[apiModel];
  if (!rule) return undefined;
  return {
    ...rule,
    source: rule.source ?? (channel === 'fal' ? falApi(apiModel) : row.source),
  };
}

function unavailable(note: string, source?: string): VideoClipEstimate {
  return { total: null, perSecond: null, note, source };
}

const runwayMinimumCredits: Record<string, number> = {
  aleph2: 56,
  seedance2_5: 80,
  seedance2_5_flash: 52,
  'gemini_omni_flash_1.2': 6,
};

export function estimateVideoClip(
  row: GenerationOffer,
  resolution: string,
  seconds: number,
): VideoClipEstimate {
  if (!Number.isSafeInteger(seconds) || seconds <= 0)
    return unavailable('请输入正整数秒数。');
  if (!supportsResolution(row, resolution))
    return unavailable('当前渠道报价未覆盖所选分辨率。', row.source);
  if (row.channel === 'fal' && row.apiModel === hailuo) {
    return unavailable(
      '按条计费，渠道未提供指定成片时长的参数，6 秒仅为换算示例。',
      falApi(hailuo),
    );
  }

  const rule = durationRule(row, resolution.toLowerCase());
  if (!rule) return unavailable('缺少该渠道可选时长的依据。', row.source);
  if (rule.range && (seconds < rule.range[0] || seconds > rule.range[1])) {
    return unavailable(
      '此规格可选 ' + rule.range.join('–') + ' 秒。',
      rule.source,
    );
  }
  if (rule.choices && !rule.choices.includes(seconds)) {
    return unavailable(
      '此规格可选 ' + rule.choices.join('、') + ' 秒。',
      rule.source,
    );
  }
  if (
    row.channel === '火山方舟' &&
    row.spec.includes('参考视频') &&
    seconds !== 5
  ) {
    return unavailable(
      '5 秒参考视频的最低 Token 用量随成片时长和画幅变化，目前仅核实 5 秒成片。',
      row.source,
    );
  }
  const rate = videoPricePerSecond(row);
  if (rate === null)
    return unavailable('缺少该规格单价或输出秒数的换算依据。', row.source);
  let total =
    row.unit === '条' && row.price !== null ? row.price : rate * seconds;
  let note =
    rule.note ||
    (row.conversion
      ? '按每输出秒的 Token 用量估算。'
      : '按所选成片时长与渠道秒价估算。');
  if (row.channel === '火山方舟') {
    note = row.spec.includes('无视频输入')
      ? '沿用表中画幅和 24 fps，按 ' + seconds + ' 秒无视频输入成片估算 Token。'
      : '按 5 秒参考视频加 5 秒成片、16:9、24 fps 估算。';
  }
  const minimum =
    row.channel === 'Runway API'
      ? runwayMinimumCredits[row.apiModel]
      : undefined;
  if (minimum !== undefined) {
    // Prices are denominated in USD at $0.01 per credit. Round only the Omni request as a whole.
    let credits = total * 100;
    if (row.apiModel === 'gemini_omni_flash_1.2')
      credits = Math.ceil(Number(credits.toFixed(10)));
    total = Math.max(minimum, credits) / 100;
    note += '每次最低 ' + minimum + ' 积分。';
  }
  if (!Number.isFinite(total))
    return unavailable('费用超出可估算范围。', row.source);
  return { total, perSecond: total / seconds, note, source: rule.source };
}
