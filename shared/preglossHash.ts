/**
 * FNV-1a 32-bit hash over Unicode code points, modulo 256 as 2-char lowercase hex.
 * Single source of truth matching `scripts/sync_web_dict_shards.py` bit-for-bit
 * for addressing `webdata/pregloss_shards/<sid>.json`.
 */
export function preglossSid(text: string): string {
  let hash = 2166136261;
  for (const ch of String(text || '')) {
    hash = Math.imul(hash ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0;
  }
  return (hash % 256).toString(16).padStart(2, '0');
}
