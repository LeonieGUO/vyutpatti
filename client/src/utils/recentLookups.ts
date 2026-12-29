const MAX_RECENT = 8;

function storageKey(bucket: string): string {
  return `vyutpatti_recent_lookups_${bucket}`;
}

export function loadRecentLookups(bucket: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(bucket));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function pushRecentLookup(bucket: string, query: string): string[] {
  const q = query.trim();
  if (!q) return loadRecentLookups(bucket);
  const prev = loadRecentLookups(bucket).filter((x) => x !== q);
  const next = [q, ...prev].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(storageKey(bucket), JSON.stringify(next));
  } catch {
    // ignore storage quota / private mode
  }
  return next;
}

export function clearRecentLookups(bucket: string): string[] {
  try {
    window.localStorage.removeItem(storageKey(bucket));
  } catch {
    // ignore
  }
  return [];
}
