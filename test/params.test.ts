// The param-bag contract: points as the stage's count and two vec4 arrays,
// references as a third, every value read back safely from whatever a bag holds.

import { describe, expect, it } from "vitest";
import {
  DEFAULT_POINT,
  KEYS,
  MAX_POINTS,
  RANGES,
  pointsPatch,
  readPoints,
  readRefs,
  refKey,
  refsPatch,
  type Point,
} from "../src/params";

const p = (over: Partial<Point>): Point => ({ ...DEFAULT_POINT, ...over });

describe("points in the bag", () => {
  it("reads back what it wrote", () => {
    const points = [p({ u: 0.2, v: 0.3, brightness: 40 }), p({ u: 0.7, v: 0.6, size: 35, range: 80, contrast: -20, saturation: 15, warmth: -60 })];
    expect(readPoints(pointsPatch(points))).toEqual(points);
  });

  it("writes the count and full-length arrays, zeros past the last point", () => {
    const patch = pointsPatch([p({ u: 0.2 })]);
    expect(patch[KEYS.count]).toBe(1);
    expect(patch[KEYS.place]).toHaveLength(4 * MAX_POINTS);
    expect(patch[KEYS.adjust]).toHaveLength(4 * MAX_POINTS);
    expect((patch[KEYS.place] as number[]).slice(4).every((x) => x === 0)).toBe(true);
  });

  it("reads an empty or foreign bag as no points", () => {
    expect(readPoints({})).toEqual([]);
    expect(readPoints({ [KEYS.count]: "3" })).toEqual([]);
    expect(readPoints({ [KEYS.count]: 2, [KEYS.place]: "nope" })).toEqual([]);
  });

  it("keeps the count whole and within the arrays", () => {
    const patch = pointsPatch([p({}), p({}), p({})]);
    expect(readPoints({ ...patch, [KEYS.count]: 2.6 })).toHaveLength(2);
    expect(readPoints({ ...patch, [KEYS.count]: 99 })).toHaveLength(MAX_POINTS);
  });

  it("clamps each value into its range and the place onto the photo", () => {
    const patch = pointsPatch([p({})]);
    const place = [1.5, -0.2, 500, -3, ...(patch[KEYS.place] as number[]).slice(4)];
    const adjust = [300, -300, Number.NaN, 50, ...(patch[KEYS.adjust] as number[]).slice(4)];
    const [read] = readPoints({ ...patch, [KEYS.place]: place, [KEYS.adjust]: adjust });
    expect(read).toEqual({ u: 1, v: 0, size: RANGES.size.max, range: RANGES.range.min, brightness: 100, contrast: -100, saturation: 0, warmth: 50 });
  });

  it("writes no more than the stage holds", () => {
    const many = Array.from({ length: MAX_POINTS + 3 }, (_, i) => p({ u: i / 20 }));
    expect(pointsPatch(many)[KEYS.count]).toBe(MAX_POINTS);
  });
});

describe("references", () => {
  it("reads back what it wrote, missing ones as null", () => {
    const refs = [[0.5, 0.01, -0.02, refKey(0.2, 0.3)] as const, null];
    const read = readRefs(refsPatch(refs), 3);
    expect(read).toEqual([[0.5, 0.01, -0.02, refKey(0.2, 0.3)], null, null]);
  });

  it("keys a reference by the point's place to a ten-thousandth", () => {
    expect(refKey(0.2, 0.3)).toBe(refKey(0.20001, 0.30002));
    expect(refKey(0.2, 0.3)).not.toBe(refKey(0.3, 0.2));
    expect(refKey(0.2, 0.3)).not.toBe(refKey(0.2001, 0.3));
  });

  it("never reads a reference as present when its slot is empty", () => {
    expect(readRefs({}, 2)).toEqual([null, null]);
  });
});
