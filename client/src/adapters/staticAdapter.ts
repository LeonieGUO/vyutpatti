import type {
  DictShardPayload,
  HanIndexRow,
  PhilologyDataAdapter,
  PreglossTuple,
} from '../../../shared/contracts/philologyAdapter';
import { preglossSid } from '../../../shared/preglossHash';
import { PROJECT_STATS, webdataUrl } from '../generated/projectStats';

let hanIndexPromise: Promise<HanIndexRow[]> | null = null;
const dictShardCache = new Map<string, Promise<DictShardPayload>>();
const preglossShardCache = new Map<string, Promise<Record<string, PreglossTuple>>>();

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return res.json() as Promise<T>;
}

function withDataVer(relPath: string): string {
  const base = webdataUrl(relPath);
  return `${base}${base.includes('?') ? '&' : '?'}dv=${PROJECT_STATS.dataVer}`;
}

export function createStaticPhilologyAdapter(): PhilologyDataAdapter {
  return {
    mode: 'static',
    capabilities: {
      canWriteLibrary: false,
      canRunAiModels: false,
      canExportTex: false,
    },

    loadHanIndex() {
      if (!hanIndexPromise) {
        hanIndexPromise = fetchJson<HanIndexRow[]>(webdataUrl('han_index.json')).catch((err) => {
          hanIndexPromise = null;
          throw err;
        });
      }
      return hanIndexPromise;
    },

    loadDictShard(shardId: string) {
      const safeId = shardId.replace(/[^0-9a-f]/gi, '').slice(0, 4);
      let cached = dictShardCache.get(safeId);
      if (!cached) {
        cached = fetchJson<DictShardPayload>(withDataVer(`dict_shards/${safeId}.json`)).catch((err) => {
          dictShardCache.delete(safeId);
          throw err;
        });
        dictShardCache.set(safeId, cached);
      }
      return cached;
    },

    async loadPregloss(tangutText: string) {
      const key = tangutText.trim();
      if (!key) return null;
      const sid = preglossSid(key);
      let shardPromise = preglossShardCache.get(sid);
      if (!shardPromise) {
        shardPromise = fetchJson<Record<string, PreglossTuple>>(
          withDataVer(`pregloss_shards/${sid}.json`),
        ).catch(() => ({}));
        preglossShardCache.set(sid, shardPromise);
      }
      const shard = await shardPromise;
      return shard[key] ?? null;
    },
  };
}

export const staticPhilologyAdapter = createStaticPhilologyAdapter();
