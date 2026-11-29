// The per-pixel model the stage's GLSL mirrors (docs/SPEC.md): each point's
// weight from its reach and its colour, points sharing where they overlap,
// and the blended sliders applied once.

import { describe, expect, it } from "vitest";
import { adjustPixel, oklab, renderPixel, weightOf, type Ref } from "../src/model";
import { DEFAULT_POINT, refKey, type Point } from "../src/params";

type Rgb = [number, number, number];

const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const point = (over: Partial<Point> = {}): Point => ({ ...DEFAULT_POINT, ...over });
/** The reference a point takes from `rgb`, as sampling it would. */
const refOf = (rgb: Rgb, p: Point): Ref => [...oklab(rgb), refKey(p.u, p.v)];

const GREY: Rgb = [0.18, 0.18, 0.18];
const CENTRE = { x: 0.5, y: 0.5 };

describe("oklab", () => {
  it("puts white at L 1 and greys on the neutral axis", () => {
    const [L, a, b] = oklab([1, 1, 1]);
    expect(L).toBeCloseTo(1, 4);
    expect(Math.abs(a)).toBeLessThan(1e-4);
    expect(Math.abs(b)).toBeLessThan(1e-4);
    expect(oklab(GREY)[0]).toBeCloseTo(Math.cbrt(0.18), 4);
  });

  it("keeps the sign of a negative channel instead of failing", () => {
    expect(Number.isFinite(oklab([-0.1, 0.2, 0.3])[0])).toBe(true);
  });
});

describe("weightOf", () => {
  const p = point({ size: 20 });
  const ref = refOf(GREY, p);

  it("is 1 at the centre on the point's own colour", () => {
    expect(weightOf(GREY, CENTRE, 1.5, p, ref)).toBeCloseTo(1, 12);
  });

  it("acts in full out to 40 % of the ring", () => {
    expect(weightOf(GREY, { x: 0.55, y: 0.5 }, 1.5, p, ref)).toBe(1);
    expect(weightOf(GREY, { x: 0.58, y: 0.5 }, 1.5, p, ref)).toBe(1);
  });

  it("fades smoothly to half at 70 % of the ring, the size as a share of the long edge", () => {
    // Aspect 1.5: the long edge is the width, so 0.14 of it is 0.14 in u...
    expect(weightOf(GREY, { x: 0.64, y: 0.5 }, 1.5, p, ref)).toBeCloseTo(0.5, 9);
    // ...and 0.21 in v, the short edge being 1/1.5 of the long.
    expect(weightOf(GREY, { x: 0.5, y: 0.71 }, 1.5, p, ref)).toBeCloseTo(0.5, 9);
    expect(weightOf(GREY, { x: 0.61, y: 0.5 }, 1.5, p, ref)).toBeGreaterThan(weightOf(GREY, { x: 0.67, y: 0.5 }, 1.5, p, ref));
  });

  it("reaches nothing at the ring and past it", () => {
    expect(weightOf(GREY, { x: 0.7, y: 0.5 }, 1.5, p, ref)).toBe(0);
    expect(weightOf(GREY, { x: 0.9, y: 0.5 }, 1.5, p, ref)).toBe(0);
  });

  it("measures upright photos by their long edge too", () => {
    expect(weightOf(GREY, { x: 0.5, y: 0.64 }, 0.5, p, ref)).toBeCloseTo(0.5, 9);
    expect(weightOf(GREY, { x: 0.78, y: 0.5 }, 0.5, p, ref)).toBeCloseTo(0.5, 9);
  });

  it("gives less to a colour unlike the point's", () => {
    const blue: Rgb = [0.02, 0.05, 0.4];
    const red: Rgb = [0.4, 0.04, 0.03];
    const r = refOf(blue, p);
    expect(weightOf(red, CENTRE, 1.5, p, r)).toBeLessThan(0.05);
    expect(weightOf(blue, CENTRE, 1.5, p, r)).toBeCloseTo(1, 12);
  });

  it("gives less to a tone unlike the point's", () => {
    expect(weightOf([0.9, 0.9, 0.9], CENTRE, 1.5, p, ref)).toBeLessThan(0.05);
  });

  it("lets a wider range take in more unlike colours", () => {
    const blue: Rgb = [0.02, 0.05, 0.4];
    const red: Rgb = [0.4, 0.04, 0.03];
    const narrow = point({ range: 0 });
    const wide = point({ range: 100 });
    const w0 = weightOf(red, CENTRE, 1.5, narrow, refOf(blue, narrow));
    const w1 = weightOf(red, CENTRE, 1.5, wide, refOf(blue, wide));
    expect(w1).toBeGreaterThan(0.6);
    expect(w0).toBeLessThan(1e-6);
  });
});

describe("renderPixel", () => {
  const at = (rgb: Rgb, points: Point[], uv = CENTRE, show = -1): Rgb =>
    renderPixel(rgb, uv, 1.5, points, points.map((p) => refOf(rgb, p)), show) as Rgb;

  it("leaves a pixel exactly as it was without points or with points at rest", () => {
    const rgb: Rgb = [0.31, 0.12, 0.07];
    expect(at(rgb, [])).toEqual(rgb);
    expect(at(rgb, [point(), point({ u: 0.4 })])).toEqual(rgb);
  });

  it("brightens by up to 2 EV where the weight is 1", () => {
    const out = at(GREY, [point({ brightness: 100 })]);
    for (const c of out) expect(c).toBeCloseTo(0.72, 12);
  });

  it("applies a weight under 1 as that share of each slider", () => {
    // At 70 % of the ring the weight is 0.5: brightness 50 counts as 25, half a stop.
    const out = at(GREY, [point({ brightness: 50 })], { x: 0.64, y: 0.5 });
    expect(out[1]).toBeCloseTo(0.18 * 2 ** 0.5, 9);
  });

  it("shares between points where they overlap: a point at rest holds back another", () => {
    const out = at(GREY, [point({ brightness: 100 }), point()]);
    // W = 2: the brightness at the pixel is the average, 50.
    for (const c of out) expect(c).toBeCloseTo(0.36, 12);
  });

  it("greys at saturation -100, keeping the luminance", () => {
    const rgb: Rgb = [0.4, 0.1, 0.05];
    const out = at(rgb, [point({ saturation: -100 })]);
    expect(out[0]).toBeCloseTo(luma(rgb), 12);
    expect(out[1]).toBeCloseTo(out[0], 12);
    expect(out[2]).toBeCloseTo(out[0], 12);
  });

  it("warms by raising red against blue at the same luminance", () => {
    const out = at(GREY, [point({ warmth: 100 })]);
    expect(luma(out)).toBeCloseTo(0.18, 12);
    expect(out[0] / out[2]).toBeCloseTo(2, 9);
  });

  it("holds 18 % grey under contrast and spreads the tones about it", () => {
    expect(at(GREY, [point({ contrast: 100, range: 100 })])[1]).toBeCloseTo(0.18, 12);
    const bright = adjustPixel([0.72, 0.72, 0.72], { brightness: 0, contrast: 100, saturation: 0, warmth: 0 });
    expect(bright[1]).toBeCloseTo(0.18 * 4 ** Math.SQRT2, 9);
    const dark = adjustPixel([0.045, 0.045, 0.045], { brightness: 0, contrast: 100, saturation: 0, warmth: 0 });
    expect(dark[1]).toBeCloseTo(0.18 * 0.25 ** Math.SQRT2, 9);
  });

  it("shows the selected point's share as grey, the others' left out", () => {
    // The second point is 70 % of its ring away: weight 0.5 beside the first's 1.
    const points = [point({ brightness: 100 }), point({ u: 0.36 })];
    const out = at(GREY, points, CENTRE, 1);
    for (const c of out) expect(c).toBeCloseTo(0.5 / 1.5, 9);
  });
});
