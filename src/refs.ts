// Each point's reference colour: the Oklab of the 5 × 5 average around it in a
// "mask" capture of the open photo (the colour masks compare, which the stage
// never feeds), stored in the bag as a computed value so exports and
// thumbnails draw it without it counting as an edit. The controller keeps
// one capture per photo and samples again only what went stale: a point whose
// place no longer matches its reference's key (a move, an undo), or every
// point when what the masks compare changed (an upstream edit) or the photo's
// own decode replaced a stand-in. A photo opened before the renderer drew it
// (a paste, then open) is captured again when its first frame is drawn.

import { oklab } from "./model";
import { readPoints, readRefs, refKey, refsPatch, type Point, type Ref } from "./params";
import { api } from "./rt";
import type { FloatFrame } from "./safelight";
import { store } from "./store";

export const CAPTURE_EDGE = 1024;
const WINDOW = 2;
const SAME = 1e-9;

/** The reference at source UV (u, v) of a "mask" frame (row 0 at v 0). */
export function sampleRef(frame: FloatFrame, u: number, v: number): Ref {
  const { width, height, data } = frame;
  const cx = Math.min(width - 1, Math.max(0, Math.floor(u * width)));
  const cy = Math.min(height - 1, Math.max(0, Math.floor(v * height)));
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = Math.max(0, cy - WINDOW); y <= Math.min(height - 1, cy + WINDOW); y++) {
    for (let x = Math.max(0, cx - WINDOW); x <= Math.min(width - 1, cx + WINDOW); x++) {
      const o = 4 * (y * width + x);
      sum[0] += data[o];
      sum[1] += data[o + 1];
      sum[2] += data[o + 2];
      n++;
    }
  }
  const [L, a, b] = oklab([sum[0] / n, sum[1] / n, sum[2] / n]);
  return [L, a, b, refKey(u, v)];
}

/** The slots to sample again: every one with `all`, else those without a
 *  reference of the point's place. */
export function staleSlots(points: readonly Point[], refs: readonly (Ref | null)[], all: boolean): number[] {
  return points.flatMap((p, i) => (all || refs[i]?.[3] !== refKey(p.u, p.v) ? [i] : []));
}

const sameRef = (a: Ref | null, b: Ref | null) => a !== null && b !== null && a.every((x, i) => Math.abs(x - b[i]) <= SAME);

export interface RefsController {
  /** Brings the open photo's references up to date. */
  sync(): Promise<void>;
  /** The reference at (u, v) from the capture held for the open photo, or null. */
  sampleNow(u: number, v: number): Ref | null;
  stop(): void;
}

interface Held {
  photoId: string;
  inputKey: string;
  frame: FloatFrame;
}

const developState = () => api.stores.useDevelopStore.getState();

/** Starts following the open photo. */
export function startRefs(): RefsController {
  let held: Held | null = null;
  let capturing: { photoId: string; key: string; promise: Promise<Held | null> } | null = null;
  /** The input each photo's stored references were sampled from. */
  const sampledFrom = new Map<string, string>();
  let syncs = 0;

  const current = (photoId: string, key: string) =>
    held !== null && held.photoId === photoId && held.inputKey === key && held.frame.finalSource !== false;

  async function capture(photoId: string, key: string): Promise<Held | null> {
    if (current(photoId, key)) return held;
    if (capturing?.photoId === photoId && capturing.key === key) return capturing.promise;
    const promise = (async () => {
      const frame = await api.develop.captureFloatFrame(developState().params, { point: "mask", maxEdge: CAPTURE_EDGE });
      if (!frame || developState().photoId !== photoId) return null;
      held = { photoId, inputKey: frame.inputKey ?? key, frame };
      return held;
    })().finally(() => {
      if (capturing?.promise === promise) capturing = null;
    });
    capturing = { photoId, key, promise };
    return promise;
  }

  async function sync(): Promise<void> {
    const mine = ++syncs;
    const photoId = developState().photoId;
    if (!photoId || readPoints(developState().paramBag).length === 0) return;
    const key = (await api.develop.maskInputKey()) ?? "";
    if (mine !== syncs || developState().photoId !== photoId) return;
    const got = await capture(photoId, key);
    if (!got || mine !== syncs || developState().photoId !== photoId) return;
    const bag = developState().paramBag;
    const points = readPoints(bag);
    const refs = readRefs(bag, points.length);
    const slots = staleSlots(points, refs, sampledFrom.get(photoId) !== got.inputKey);
    sampledFrom.set(photoId, got.inputKey);
    const next = [...refs];
    for (const i of slots) next[i] = sampleRef(got.frame, points[i].u, points[i].v);
    if (next.every((r, i) => r === refs[i] || sameRef(r, refs[i]))) return;
    developState().setDynParams(refsPatch(next));
    if (!store().getState().gesture) void developState().commitEdit("Control Points: colours");
  }

  const unsubscribe = api.stores.useDevelopStore.subscribe((s, prev) => {
    if (s.photoId !== prev.photoId) {
      held = null;
      capturing = null;
      syncs++;
      void sync();
      return;
    }
    const committed = s.history !== prev.history || s.historyIndex !== prev.historyIndex;
    // A capture asked before the renderer held the photo's source answers
    // null, and one asked of a stand-in answers that: a frame drawn since is
    // a reason to capture again, not to wait for the capture in flight.
    const holdsDecode = held !== null && held.photoId === s.photoId && held.frame.finalSource !== false;
    const sourceArrived = s.sourceSize !== prev.sourceSize && !holdsDecode;
    if (sourceArrived) capturing = null;
    if (committed || sourceArrived) void sync();
  });

  return {
    sync,
    sampleNow: (u, v) => (held && held.photoId === developState().photoId ? sampleRef(held.frame, u, v) : null),
    stop: () => {
      unsubscribe();
      held = null;
      capturing = null;
      syncs++;
    },
  };
}
