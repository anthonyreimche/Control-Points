// How the panel and the canvas change the photo's points: a live write of the
// whole list (each point keeping its reference while its place stays, a moved
// or new one taking its colour from the held capture where it can), and one
// commit per gesture, one undo step.

import { MAX_POINTS, pointsPatch, readPoints, readRefs, refsPatch, type Point, type Ref } from "./params";
import type { RefsController } from "./refs";
import { api } from "./rt";
import { store } from "./store";

export const TITLE = "Control Points";

let refs: RefsController | null = null;

export function useRefs(controller: RefsController | null): void {
  refs = controller;
}

const develop = () => api.stores.useDevelopStore.getState();

export function readAll(): Point[] {
  return readPoints(develop().paramBag);
}

/** Writes `points` live. `from[i]` is the index point i had before the
 *  change (-1 for a new one), whose reference it keeps while its place is the
 *  same. */
export function writePoints(points: readonly Point[], from: readonly number[]): void {
  const bag = develop().paramBag;
  const before = readPoints(bag);
  const old = readRefs(bag, before.length);
  const kept = points.slice(0, MAX_POINTS);
  const next: (Ref | null)[] = kept.map((p, i) => {
    const j = from[i] ?? -1;
    const prev = j >= 0 ? before[j] : undefined;
    if (prev && prev.u === p.u && prev.v === p.v) return old[j] ?? null;
    return refs?.sampleNow(p.u, p.v) ?? null;
  });
  develop().setDynParams({ ...pointsPatch(kept), ...refsPatch(next) });
}

export function commit(what: string, detail?: string): void {
  void develop().commitEdit(`${TITLE}: ${what}`, { detail });
}

const identity = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Changes point `index` by `patch`, live. */
export function updatePoint(index: number, patch: Partial<Point>): void {
  const points = readAll();
  if (!points[index]) return;
  points[index] = { ...points[index], ...patch };
  writePoints(points, identity(points.length));
}

/** Adds `point` at the end and selects it; false when the photo is full. */
export function addPoint(point: Point): boolean {
  const points = readAll();
  if (points.length >= MAX_POINTS) return false;
  writePoints([...points, point], [...identity(points.length), -1]);
  store().getState().select(points.length);
  return true;
}

/** Removes point `index`, the selection moving to its neighbour. */
export function deletePoint(index: number): void {
  const points = readAll();
  if (!points[index]) return;
  const from = identity(points.length).filter((i) => i !== index);
  writePoints(
    from.map((i) => points[i]),
    from,
  );
  const left = points.length - 1;
  store().getState().select(left === 0 ? -1 : Math.min(index, left - 1));
  commit("delete point", `Point ${index + 1}`);
}

/** Every point gone, as the panel header's reset. */
export function clearPoints(): void {
  const count = readAll().length;
  develop().setDynParams({ ...pointsPatch([]), ...refsPatch([]) });
  store().getState().select(-1);
  commit("reset", `${count} ${count === 1 ? "point" : "points"} removed`);
}
