import offers from '../data/generation.json';
import releases from '../data/generation-releases.json';
import type { VideoConversion } from './video-pricing';

export type GenerationKind = 'image' | 'video';
export interface GenerationOffer {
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
  conversion?: VideoConversion;
}
export const catalogRows: GenerationOffer[] = offers;
export const releaseByModel: Partial<
  Record<string, { date: string; source: string; label?: string }>
> = releases;
