// Reference colours: taken from the "mask" capture around each point, stored
// as computed values, taken again only when a point moved or what the masks
// compare changed.

import { act } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { oklab } from "../src/model";
import { DEFAULT_POINT, KEYS, pointsPatch, readRefs, refKey, type Point } from "../src/params";
import { sampleRef, startRefs, staleSlots, type RefsController } from "../src/refs";
import { initRuntime } from "../src/rt";
import { initStore, store } from "../src/store";
import type { FloatFrame } from "../src/safelight";
import { fakeApi, type Rig } from "./support/fake-api";

const p = (over: Partial<Point>): Point => ({ ...DEFAULT_POINT, ...over });

/** A 100 × 50 frame: red on the left half, blue on the right. */
function halves(key = "k1"): FloatFrame {
  const w = 100;
  const h = 50;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = 4 * (y * w + x);
      data.set(x < 50 ? [0.4, 0.05, 0.03, 1] : [0.03, 0.05, 0.4, 1], o);
    }
  }
  return { data, width: w, height: h, space: { encoding: "linear" as const }, point: "mask", inputKey: key, finalSource: true } satisfies FloatFrame;
}

const close = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 6));

describe("sampleRef", () => {
  it("is the Oklab of the 5 × 5 average around the point, keyed by its place", () => {
    const ref = sampleRef(halves(), 0.2, 0.5);
    close(ref.slice(0, 3), oklab([0.4, 0.05, 0.03]));
    expect(ref[3]).toBe(refKey(0.2, 0.5));
  });

  it("averages across an edge", () => {
    // Pixel 50 is the first blue column: the window spans 48..52, 2 red and 3 blue.
    const ref = sampleRef(halves(), 50.5 / 100, 0.5);
    close(ref.slice(0, 3), oklab([(2 * 0.4 + 3 * 0.03) / 5, 0.05, (2 * 0.03 + 3 * 0.4) / 5]));
  });

  it("clamps the window at the frame's edges", () => {
    close(sampleRef(halves(), 0, 0).slice(0, 3), oklab([0.4, 0.05, 0.03]));
    close(sampleRef(halves(), 1, 1).slice(0, 3), oklab([0.03, 0.05, 0.4]));
  });
});

describe("staleSlots", () => {
  const points = [p({ u: 0.2 }), p({ u: 0.7 })];
  it("names the slots without a reference or whose reference is of another place", () => {
    const refs = [[0.5, 0, 0, refKey(0.2, 0.5)] as const, [0.5, 0, 0, refKey(0.6, 0.5)] as const];
    expect(staleSlots(points, refs, false)).toEqual([1]);
    expect(staleSlots(points, [refs[0], null], false)).toEqual([1]);
    expect(staleSlots(points, refs, true)).toEqual([0, 1]);
  });
});

describe("the controller", () => {
  let rig: Rig;
  let refs: RefsController | null = null;

  const setup = (points: Point[]) => {
    rig = fakeApi(pointsPatch(points));
    initRuntime(rig.api);
    initStore();
    rig.setFrame(halves());
    refs = startRefs();
    return refs;
  };

  afterEach(() => {
    refs?.stop();
    refs = null;
  });

  it("takes nothing while the photo has no points", async () => {
    await setup([]).sync();
    expect(rig.captures).toEqual([]);
    expect(rig.params()[KEYS.refs]).toBeUndefined();
  });

  it("samples every point from a mask capture and stores them without an undo step", async () => {
    await setup([p({ u: 0.2 }), p({ u: 0.8 })]).sync();
    expect(rig.captures).toEqual([{ point: "mask", maxEdge: 1024 }]);
    const [a, b] = readRefs(rig.params(), 2);
    close(a!.slice(0, 3), oklab([0.4, 0.05, 0.03]));
    close(b!.slice(0, 3), oklab([0.03, 0.05, 0.4]));
    expect(rig.commits).toEqual(["Control Points: colours"]);
  });

  it("keeps its capture and stores nothing again while nothing changed", async () => {
    const c = setup([p({ u: 0.2 })]);
    await c.sync();
    await c.sync();
    expect(rig.captures).toHaveLength(1);
    expect(rig.commits).toHaveLength(1);
  });

  it("takes a moved point's colour again, from the capture it holds", async () => {
    const c = setup([p({ u: 0.2 })]);
    await c.sync();
    act(() => rig.patch(pointsPatch([p({ u: 0.8 })])));
    await c.sync();
    expect(rig.captures).toHaveLength(1);
    close(readRefs(rig.params(), 1)[0]!.slice(0, 3), oklab([0.03, 0.05, 0.4]));
  });

  it("captures and samples again when what the masks compare changed", async () => {
    const c = setup([p({ u: 0.2 })]);
    await c.sync();
    const blue = halves("k2");
    blue.data.fill(0.1);
    rig.setFrame(blue);
    await c.sync();
    expect(rig.captures).toHaveLength(2);
    close(readRefs(rig.params(), 1)[0]!.slice(0, 3), oklab([0.1, 0.1, 0.1]));
  });

  it("captures again once the photo's own decode replaces a stand-in", async () => {
    const c = setup([p({ u: 0.2 })]);
    rig.setFrame({ ...halves(), finalSource: false });
    await c.sync();
    rig.setFrame(halves());
    await c.sync();
    expect(rig.captures).toHaveLength(2);
  });

  it("samples at once from the capture it holds, for a drag", async () => {
    const c = setup([p({ u: 0.2 })]);
    expect(c.sampleNow(0.8, 0.5)).toBeNull();
    await c.sync();
    close(c.sampleNow(0.8, 0.5)!.slice(0, 3), oklab([0.03, 0.05, 0.4]));
  });

  it("drops its capture with the photo", async () => {
    const c = setup([p({ u: 0.2 })]);
    await c.sync();
    act(() => rig.openPhoto("photo-2", pointsPatch([p({ u: 0.8 })])));
    expect(c.sampleNow(0.8, 0.5)).toBeNull();
  });

  it("writes but never commits while a gesture is under way: its own commit takes them", async () => {
    const c = setup([p({ u: 0.2 })]);
    store().getState().setGesture(true);
    await c.sync();
    expect(readRefs(rig.params(), 1)[0]).not.toBeNull();
    expect(rig.commits).toEqual([]);
  });

  it("takes a pasted photo's colours once its first frame is drawn, with no edit", async () => {
    setup([p({ u: 0.2 })]);
    rig.setFrame(null);
    act(() => rig.openPhoto("photo-2", pointsPatch([p({ u: 0.8 })])));
    await rig.settle();
    expect(readRefs(rig.params(), 1)[0]).toBeNull();
    rig.setFrame(halves());
    act(() => rig.drawSource(6000, 4000));
    await rig.settle();
    close(readRefs(rig.params(), 1)[0]!.slice(0, 3), oklab([0.03, 0.05, 0.4]));
  });

  it("captures again when the first frame is drawn while a capture that found none is in flight", async () => {
    setup([p({ u: 0.2 })]);
    rig.setFrame(null);
    const release = rig.holdCaptures();
    act(() => rig.openPhoto("photo-2", pointsPatch([p({ u: 0.8 })])));
    await rig.settle();
    rig.setFrame(halves());
    act(() => rig.drawSource(6000, 4000));
    await rig.settle();
    release();
    await rig.settle();
    close(readRefs(rig.params(), 1)[0]!.slice(0, 3), oklab([0.03, 0.05, 0.4]));
  });

  it("captures nothing more on a new source size once it holds the photo's own decode", async () => {
    const c = setup([p({ u: 0.2 })]);
    await c.sync();
    act(() => rig.drawSource(3000, 2000));
    await rig.settle();
    expect(rig.captures).toHaveLength(1);
  });

  it("follows the photo's commits on its own", async () => {
    setup([p({ u: 0.2 })]);
    await act(async () => rig.commit("Basic: exposure"));
    await rig.settle();
    expect(readRefs(rig.params(), 1)[0]).not.toBeNull();
  });
});
