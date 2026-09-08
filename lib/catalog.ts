import models from '../data/models.json';
import offers from '../data/offers.json';
import sources from '../data/sources.json';
import fx from '../data/fx.json';
import snapshot from '../data/snapshot.json';
const raw = { ...snapshot, models, offers, sources, fx };
export type Currency = 'CNY' | 'USD';
export type Mode = 'standard' | 'batch' | 'offpeak';
export type Feature = 'all' | 'vision' | 'tools' | 'structured';
export interface Source {
  id: string;
  title: string;
  url: string;
  checkedAt: string;
  kind: string;
  note: string;
}
export interface Benchmark {
  score: number;
  version: string;
  setting: string;
  eligible: boolean;
  speed: number | null;
  url: string;
  sourceId: string;
}
export interface Model {
  id: string;
  name: string;
  vendor: string;
  tier: string;
  status: string;
  context: number | null;
  maxOutput: number | null;
  vision: boolean | null;
  tools: boolean | null;
  structured: boolean | null;
  reasoning: string;
  sourceIds: string[];
  benchmark: Benchmark | null;
}
export interface RateTier {
  from: number;
  upTo: number | null;
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  cacheWrite1h: number | null;
}
export interface Offer {
  id: string;
  modelId: string;
  channel: string;
  provider: string;
  region: string;
  apiModel: string | null;
  currency: Currency;
  mode: Mode;
  tiers: RateTier[];
  context: number | null;
  maxInput: number | null;
  maxOutput: number | null;
  verified: boolean;
  sourceIds: string[];
  notes: string[];
  cacheTtl: string;
  fees: string;
  availability: string;
  limits: string;
  privacy: string;
  payment: string;
  quantization: string | null;
  features: { tools: boolean; structured: boolean; vision: boolean } | null;
  route?: string;
  cacheWriteUnverified?: boolean;
  versionMatch?: string;
  priceKind?: string;
  cacheStorage?: number;
}
export interface Catalog {
  snapshotDate: string;
  fx: {
    usdCny: number;
    date: string;
    sourceId: string;
    eurUsd: number;
    eurCny: number;
  };
  models: Model[];
  offers: Offer[];
  sources: Source[];
}
export const catalog = raw as unknown as Catalog;
export const modelById = new Map(catalog.models.map((m) => [m.id, m]));
export const sourceById = new Map(catalog.sources.map((s) => [s.id, s]));
export const channels: Record<string, string> = {
  official: '官方 API',
  openrouter: 'OpenRouter',
  siliconflow: '硅基流动',
  vertex: 'Vertex AI',
  azure: 'Azure',
  bedrock: 'AWS Bedrock',
};
export const modeNames: Record<Mode, string> = {
  standard: '标准实时',
  batch: 'Batch 批量',
  offpeak: '谷时价格',
};
