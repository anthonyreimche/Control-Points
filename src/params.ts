// The param-bag contract. The photo's points live under the stage's keys as a
// count and two vec4 arrays (place: u, v, size, range; adjust: brightness,
// contrast, saturation, warmth), and each point's reference colour as a third
// (Oklab L, a, b and the key of the place it was taken at), which is computed:
// it rides the edit without counting as one (refs.ts keeps it current).

export const EXT_ID = "control-points";
export const STAGE_ID = `${EXT_ID}.points`;
export const PANEL_ID = `${EXT_ID}.panel`;

export const MAX_POINTS = 16;

export interface Point {
  /** The centre, in source UV. */
  u: number;
  v: number;
  /** Reach, in percent of the photo's long edge. */
  size: number;
  /** How unlike the point's colour a pixel may be, in percent. */
  range: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
}

export type SliderKey = Exclude<keyof Point, "u" | "v">;

export const SLIDER_KEYS: readonly SliderKey[] = ["size", "range", "brightness", "contrast", "saturation", "warmth"];
export const ADJUST_KEYS = ["brightness", "contrast", "saturation", "warmth"] as const;
export type AdjustKey = (typeof ADJUST_KEYS)[number];
export type Adjust = Pick<Point, AdjustKey>;

export const RANGES: Readonly<Record<SliderKey, { min: number; max: number; step: number }>> = {
  size: { min: 1, max: 100, step: 1 },
  range: { min: 0, max: 100, step: 1 },
  brightness: { min: -100, max: 100, step: 1 },
  contrast: { min: -100, max: 100, step: 1 },
  saturation: { min: -100, max: 100, step: 1 },
  warmth: { min: -100, max: 100, step: 1 },
};

export const LABELS: Readonly<Record<SliderKey, string>> = {
  size: "Size",
  range: "Range",
  brightness: "Brightness",
  contrast: "Contrast",
  saturation: "Saturation",
  warmth: "Warmth",
};

export const DEFAULT_POINT: Point = { u: 0.5, v: 0.5, size: 20, range: 50, brightness: 0, contrast: 0, saturation: 0, warmth: 0 };

export const KEYS = {
  count: `${STAGE_ID}.count`,
  place: `${STAGE_ID}.place`,
  adjust: `${STAGE_ID}.adjust`,
  refs: `${STAGE_ID}.refs`,
  show: `${STAGE_ID}.show`,
} as const;

/** Oklab L, a, b of a point's reference colour and the refKey of the place it
 *  was sampled at. */
export type Ref = readonly [number, number, number, number];

type Bag = Readonly<Record<string, unknown>>;
export type Patch = Record<string, number | number[]>;

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function numbers(v: unknown): readonly unknown[] | null {
  return Array.isArray(v) && v.length >= 4 * MAX_POINTS ? v : null;
}

function countOf(bag: Bag): number {
  const n = bag[KEYS.count];
  return finite(n) ? clamp(Math.floor(n), 0, MAX_POINTS) : 0;
}

/** The photo's points; a missing or broken value reads as its default, a
 *  number out of range as the nearest end of it. */
export function readPoints(bag: Bag): Point[] {
  const n = countOf(bag);
  const place = numbers(bag[KEYS.place]);
  const adjust = numbers(bag[KEYS.adjust]);
  if (n === 0 || !place || !adjust) return [];
  const read = (arr: readonly unknown[], i: number, fallback: number, lo: number, hi: number) => {
    const v = arr[i];
    return finite(v) ? clamp(v, lo, hi) : fallback;
  };
  const slider = (arr: readonly unknown[], i: number, key: SliderKey) => read(arr, i, DEFAULT_POINT[key], RANGES[key].min, RANGES[key].max);
  return Array.from({ length: n }, (_, k) => {
    const o = 4 * k;
    return {
      u: read(place, o, DEFAULT_POINT.u, 0, 1),
      v: read(place, o + 1, DEFAULT_POINT.v, 0, 1),
      size: slider(place, o + 2, "size"),
      range: slider(place, o + 3, "range"),
      brightness: slider(adjust, o, "brightness"),
      contrast: slider(adjust, o + 1, "contrast"),
      saturation: slider(adjust, o + 2, "saturation"),
      warmth: slider(adjust, o + 3, "warmth"),
    };
  });
}

/** Every point key the stage reads, for `points` (the first MAX_POINTS). */
export function pointsPatch(points: readonly Point[]): Patch {
  const kept = points.slice(0, MAX_POINTS);
  const place = new Array<number>(4 * MAX_POINTS).fill(0);
  const adjust = new Array<number>(4 * MAX_POINTS).fill(0);
  kept.forEach((p, k) => {
    place.splice(4 * k, 4, p.u, p.v, p.size, p.range);
    adjust.splice(4 * k, 4, p.brightness, p.contrast, p.saturation, p.warmth);
  });
  return { [KEYS.count]: kept.length, [KEYS.place]: place, [KEYS.adjust]: adjust };
}

/** A key of the place (u, v), to a ten-thousandth, that is never 0: 0 marks
 *  an empty reference slot. */
export const refKey = (u: number, v: number): number => 1 + Math.round(u * 1e4) * 1e5 + Math.round(v * 1e4);

/** The first `n` reference slots; an empty or broken one is null. */
export function readRefs(bag: Bag, n: number): (Ref | null)[] {
  const arr = numbers(bag[KEYS.refs]);
  return Array.from({ length: Math.min(n, MAX_POINTS) }, (_, k) => {
    if (!arr) return null;
    const [L, a, b, key] = arr.slice(4 * k, 4 * k + 4);
    if (!finite(L) || !finite(a) || !finite(b) || !finite(key) || key === 0) return null;
    const ref: Ref = [L, a, b, key];
    return ref;
  });
}

export function refsPatch(refs: readonly (Ref | null)[]): Patch {
  const out = new Array<number>(4 * MAX_POINTS).fill(0);
  refs.slice(0, MAX_POINTS).forEach((r, k) => {
    if (r) out.splice(4 * k, 4, ...r);
  });
  return { [KEYS.refs]: out };
}
