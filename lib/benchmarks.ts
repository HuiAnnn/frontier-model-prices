import type { Model } from './catalog';

export const BENCHMARK_VERSION = 'AA Intelligence Index v4.3.2';

export function comparableBenchmark(model: Model) {
  const benchmark = model.benchmark;
  return benchmark?.eligible && benchmark.version === BENCHMARK_VERSION
    ? benchmark
    : null;
}
