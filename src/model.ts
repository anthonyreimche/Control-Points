// The stage per pixel on the CPU, as glsl.ts runs it (docs/SPEC.md): each
// point's weight from its reach (full near the point, fading to nothing at its
// ring) and from how like its reference colour the
// pixel is, the points sharing where their weights add past 1, and the
// blended sliders applied once. Colours are linear Rec.709, the stage's `lin`.

import { ADJUST_KEYS, type Adjust, type Point, type Ref } from "./params";

export type { Ref };
export type Rgb = readonly [number, number, number];
export interface Uv {
  x: number;
  y: number;
}

export const LUMA: Rgb = [0.2126, 0.7152, 0.0722];
const luma = (c: Rgb): number => LUMA[0] * c[0] + LUMA[1] * c[1] + LUMA[2] * c[2];

/** A point acts in full out to this share of its ring, then fades
 *  (smoothstep) to nothing at the ring. */
export const FLAT = 0.4;
/** How much Oklab's a and b count against L in a colour difference. */
export const CHROMA_WEIGHT = 2;
/** The tolerance at Range 0, doubling every RANGE_DOUBLING percent. */
export const TOLERANCE = 0.04;
export const RANGE_DOUBLING = 20;
/** Brightness ±100 is ±BRIGHTNESS_EV stops. */
export const BRIGHTNESS_EV = 2;
/** Warmth ±100 moves red and blue by WARMTH_STOPS stops each, opposite ways. */
export const WARMTH_STOPS = 0.5;
export const MID_GREY = 0.18;

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

const cbrt = (x: number) => Math.sign(x) * Math.abs(x) ** (1 / 3);

/** Oklab of linear Rec.709 (sRGB primaries), the cube root keeping a negative
 *  channel's sign. */
export function oklab(c: Rgb): Rgb {
  const l = cbrt(0.4122214708 * c[0] + 0.5363325363 * c[1] + 0.0514459929 * c[2]);
  const m = cbrt(0.2119034982 * c[0] + 0.6806995451 * c[1] + 0.1073969566 * c[2]);
  const s = cbrt(0.0883024619 * c[0] + 0.2817188376 * c[1] + 0.6299787005 * c[2]);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Distance from `uv` to the point's centre, the photo's long edge being 1
 *  (`aspect` is its width over its height). */
function distance(uv: Uv, p: Point, aspect: number): number {
  const long = Math.max(aspect, 1);
  return Math.hypot(((uv.x - p.u) * aspect) / long, (uv.y - p.v) / long);
}

function weightFromLab(lab: Rgb, uv: Uv, aspect: number, p: Point, ref: Ref): number {
  const r = p.size / 100;
  const d = distance(uv, p, aspect) / r;
  const dl = lab[0] - ref[0];
  const da = lab[1] - ref[1];
  const db = lab[2] - ref[2];
  const de2 = dl * dl + CHROMA_WEIGHT * CHROMA_WEIGHT * (da * da + db * db);
  const tol = TOLERANCE * 2 ** (p.range / RANGE_DOUBLING);
  return (1 - smoothstep(FLAT, 1, d)) * Math.exp(-de2 / (tol * tol));
}

/** Point `p`'s weight at a pixel of colour `rgb` at `uv`. */
export function weightOf(rgb: Rgb, uv: Uv, aspect: number, p: Point, ref: Ref): number {
  return weightFromLab(oklab(rgb), uv, aspect, p, ref);
}

/** The blended sliders applied to `rgb`: warmth, contrast, saturation, then
 *  brightness, each left out at 0. */
export function adjustPixel(rgb: Rgb, a: Adjust): Rgb {
  let c: [number, number, number] = [rgb[0], rgb[1], rgb[2]];
  if (a.warmth !== 0) {
    const t = (a.warmth / 100) * WARMTH_STOPS;
    const y0 = luma(c);
    c = [c[0] * 2 ** t, c[1], c[2] * 2 ** -t];
    const y1 = luma(c);
    if (y1 !== 0) c = [(c[0] * y0) / y1, (c[1] * y0) / y1, (c[2] * y0) / y1];
  }
  if (a.contrast !== 0) {
    const y = luma(c);
    if (y > 0) {
      const f = (MID_GREY * (y / MID_GREY) ** (2 ** (a.contrast / 200))) / y;
      c = [c[0] * f, c[1] * f, c[2] * f];
    }
  }
  if (a.saturation !== 0) {
    const y = luma(c);
    const k = 1 + a.saturation / 100;
    c = [y + (c[0] - y) * k, y + (c[1] - y) * k, y + (c[2] - y) * k];
  }
  if (a.brightness !== 0) {
    const g = 2 ** ((a.brightness / 100) * BRIGHTNESS_EV);
    c = [c[0] * g, c[1] * g, c[2] * g];
  }
  return c;
}

/** The stage's output for a pixel. `refs[i]` null leaves point i out until
 *  its colour is known. With `show` a point's index, the pixel is that
 *  point's share of the weight, as grey. */
export function renderPixel(
  rgb: Rgb,
  uv: Uv,
  aspect: number,
  points: readonly Point[],
  refs: readonly (Ref | null)[],
  show = -1,
): Rgb {
  if (points.length === 0) return rgb;
  const lab = oklab(rgb);
  const w = points.map((p, i) => {
    const ref = refs[i];
    return ref ? weightFromLab(lab, uv, aspect, p, ref) : 0;
  });
  const total = w.reduce((s, x) => s + x, 0);
  const norm = Math.max(total, 1);
  if (show >= 0) {
    const m = show < w.length ? w[show] / norm : 0;
    return [m, m, m];
  }
  if (total === 0) return rgb;
  const blended = {} as Record<keyof Adjust, number>;
  for (const key of ADJUST_KEYS) blended[key] = points.reduce((s, p, i) => s + w[i] * p[key], 0) / norm;
  return adjustPixel(rgb, blended);
}
