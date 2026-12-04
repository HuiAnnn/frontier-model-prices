import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { GenerationOffer } from '../lib/generation-catalog';
import {
  estimateVideoClip,
  supportsResolution,
} from '../lib/video-comparison.ts';

const rows: GenerationOffer[] = JSON.parse(
  readFileSync(new URL('../data/generation.json', import.meta.url), 'utf8'),
);
const row = (id: string) => {
  const offer = rows.find((r) => r.id === id);
  assert.ok(offer, 'Missing fixture ' + id);
  return offer;
};
const cost = (id: string, res: string, seconds: number) =>
  estimateVideoClip(row(id), res, seconds).total;

await test('clip estimate uses the selected resolution, duration and native currency', () => {
  assert.equal(cost('audit-video-001', '1080p', 8), 0.64);
  assert.equal(cost('audit-video-098', '1080p', 8), 4);
  assert.equal(cost('audit-video-001', '720p', 8), null);
  assert.equal(cost('audit-video-001', '1080p', 3), null);
  for (const duration of [0, -1, NaN, Infinity, 7.5]) {
    assert.equal(cost('audit-video-001', '1080p', duration), null);
  }
});

await test('per-second rates do not imply all durations or resolutions', () => {
  assert.equal(cost('media-010', '720p', 6), 0.2 * 6);
  assert.equal(cost('media-010', '1080p', 6), null);
  assert.equal(cost('media-010', '1080p', 8), 1.6);
  assert.equal(cost('audit-video-061', '1080p', 5), null);
  assert.equal(cost('audit-video-011', '720p', 14), 0.09 * 14);
  assert.equal(cost('audit-video-011', '720p', 13), null);
  assert.equal(cost('audit-video-014', '4K', 14), null);
  assert.equal(cost('audit-video-015', '720p', 14), null);
  assert.equal(cost('audit-video-046', '720p', 21), null);
  assert.equal(cost('media-048', '720p', 21), 0.157 * 21);
  assert.equal(cost('hy-video-v15-tokenhub', '720p', 5), 1.5);
  assert.equal(cost('hy-video-v15-tokenhub', '720p', 8), null);
});

await test('fixed priced clips use only the selected tariff and Hailuo examples are not selectable', () => {
  assert.equal(cost('audit-video-007', '1080p', 5), 2);
  assert.equal(cost('audit-video-007', '1080p', 10), null);
  assert.equal(cost('audit-video-010', '1080p', 10), 4);
  assert.equal(cost('media-053', '1080p', 6), null);
  assert.equal(cost('media-053', '1080p', 10), null);
});

await test('Seedance prices preserve the quoted reference input, aspect ratio and token units', () => {
  const t2v = estimateVideoClip(row('media-033'), '720p', 8);
  assert.ok(
    t2v.total !== null && Math.abs(t2v.total - 70 * 0.0216 * 8) < 1e-10,
  );
  const reference = estimateVideoClip(row('media-034'), '720p', 5);
  assert.ok(
    reference.total !== null &&
      Math.abs(reference.total - 42 * 0.0216 * 10) < 1e-10,
  );
  assert.equal(reference.perSecond, reference.total / 5);
  assert.equal(cost('media-034', '720p', 8), null);
  assert.equal(cost('media-034', '720p', 31), null);
});

await test('Runway credit totals include the per-request minimum and request-level rounding', () => {
  assert.equal(cost('audit-video-069', '480p', 4), 0.8);
  assert.equal(cost('audit-video-004', '720p', 2), 0.56);
  assert.equal(cost('audit-video-075', '360p', 3), 0.06);
  // A future fractional rate still incurs the minimum, then rounds once per request.
  const offer = { ...row('audit-video-075'), price: 0.015 };
  assert.equal(estimateVideoClip(offer, '360p', 3).total, 0.06);
  assert.equal(estimateVideoClip(offer, '360p', 5).total, 0.08);
  assert.equal(cost('audit-video-076', '720p', 9), 0.63);
});

await test('insufficient evidence leaves an explanation and no price', () => {
  const unknown = { ...row('audit-video-001'), channel: 'Other channel' };
  const estimate = estimateVideoClip(unknown, '1080p', 8);
  assert.equal(estimate.total, null);
  assert.equal(estimate.perSecond, null);
  assert.match(estimate.note, /时长/);
  assert.equal(
    estimateVideoClip({ ...row('media-010'), price: null }, '720p', 8).total,
    null,
  );
  assert.equal(supportsResolution(row('media-010'), '80p'), false);
  assert.equal(supportsResolution(row('media-001'), '1080p'), false);
});
