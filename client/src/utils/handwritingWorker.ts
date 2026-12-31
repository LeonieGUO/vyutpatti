// Off-thread Web Worker for Tangut Handwriting Shape Indexing & Multi-Face RRF Recognition
import {
  indexShapes,
  parseShapes,
  rankEveryFace,
  rasterizeStrokes,
  type ShapeHit,
  type ShapeIndex,
  type Stroke,
} from './mkpoliData';

type WorkerRequest =
  | { type: 'addFace'; bytes: ArrayBuffer }
  | { type: 'setStrokeCounts'; entries: [string, number][] }
  | {
      type: 'rank';
      reqId: number;
      strokes: Stroke[];
      canvasSize: number;
      useStrokeWeight: boolean;
      includeComponents: boolean;
      partial: boolean;
      limit?: number;
    };

type WorkerResponse =
  | { type: 'faceLoaded'; loadedFaces: number }
  | { type: 'ranked'; reqId: number; hits: ShapeHit[]; mask: Uint8Array };

const indexes: ShapeIndex[] = [];
let strokeCounts = new Map<string, number>();

self.addEventListener('message', (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === 'addFace') {
    const parsed = parseShapes(new Uint8Array(msg.bytes));
    indexes.push(indexShapes(parsed));
    const res: WorkerResponse = { type: 'faceLoaded', loadedFaces: indexes.length };
    self.postMessage(res);
    return;
  }

  if (msg.type === 'setStrokeCounts') {
    strokeCounts = new Map(msg.entries);
    return;
  }

  if (msg.type === 'rank') {
    if (!indexes.length || !msg.strokes.length) {
      const empty: WorkerResponse = { type: 'ranked', reqId: msg.reqId, hits: [], mask: new Uint8Array(32 * 32) };
      self.postMessage(empty);
      return;
    }
    const mask = rasterizeStrokes(msg.strokes, undefined, {
      partial: msg.partial,
      canvasSize: msg.canvasSize,
    });
    const hits = rankEveryFace(indexes, mask, {
      limit: msg.limit ?? 60,
      strokes: msg.useStrokeWeight ? msg.strokes.length : 0,
      strokeCounts,
      includeComponents: msg.includeComponents,
      partial: msg.partial,
    });
    const res: WorkerResponse = { type: 'ranked', reqId: msg.reqId, hits, mask };
    self.postMessage(res, { transfer: [mask.buffer] });
  }
});
