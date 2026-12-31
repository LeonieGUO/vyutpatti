import type { LibraryMeterSegment } from '../types';

export const DOT_TOTAL = 200;

export function formatRecordCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
  return String(Math.round(n));
}

export function formatByteSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

/** Allocate exactly 200 dots across segments using largest-remainder, guaranteeing >=1 dot for any non-zero segment. */
export function allocateDots(segments: LibraryMeterSegment[], total: number): number[] {
  if (!segments.length || total <= 0) return Array.from<number>({ length: DOT_TOTAL }).fill(-1);
  const nonZeroIdxs = segments.map((s, i) => (s.value > 0 ? i : -1)).filter((i) => i >= 0);
  if (!nonZeroIdxs.length) return Array.from<number>({ length: DOT_TOTAL }).fill(-1);

  const exact = segments.map((s) => (s.value / total) * DOT_TOTAL);
  const counts = segments.map((s, i) => (s.value > 0 ? Math.max(1, Math.floor(exact[i])) : 0));
  let used = counts.reduce((a, b) => a + b, 0);

  if (used < DOT_TOTAL) {
    const order = nonZeroIdxs
      .slice()
      .toSorted((a, b) => (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a])));
    let p = 0;
    while (used < DOT_TOTAL) {
      counts[order[p % order.length]] += 1;
      used += 1;
      p += 1;
    }
  } else if (used > DOT_TOTAL) {
    const order = nonZeroIdxs.slice().toSorted((a, b) => counts[b] - counts[a]);
    let p = 0;
    while (used > DOT_TOTAL && p < 400) {
      const idx = order[p % order.length];
      if (counts[idx] > 1) {
        counts[idx] -= 1;
        used -= 1;
      }
      p += 1;
    }
  }

  const out: number[] = [];
  for (let i = 0; i < counts.length; i++) {
    for (let k = 0; k < counts[i]; k++) out.push(i);
  }
  while (out.length < DOT_TOTAL) out.push(-1);
  return out.slice(0, DOT_TOTAL);
}
