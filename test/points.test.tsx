// The points on the canvas while the tool is held: a click adds one, a press
// selects, a drag moves, the ring resizes, Alt-drag copies, Delete removes;
// one undo step per gesture.

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { DEFAULT_POINT, KEYS, MAX_POINTS, pointsPatch, readPoints, readRefs, type Point } from "../src/params";
import { POINTS_TOOL, PointsOverlay } from "../src/Points";
import { React } from "../src/rt";
import { store } from "../src/store";
import type { FloatFrame } from "../src/safelight";
import { fakeApi } from "./support/fake-api";

// Aspect 1.5: the long edge is the 600 px width.
const RECT = { x: 100, y: 50, w: 600, h: 400 };
const at = (u: number, v: number) => ({ x: RECT.x + u * RECT.w, y: RECT.y + v * RECT.h });
const p = (over: Partial<Point>): Point => ({ ...DEFAULT_POINT, ...over });

function setup(points: Point[] = [], selected = -1) {
  const rig = fakeApi(pointsPatch(points));
  activate(rig.api);
  act(() => rig.setImageRect(RECT));
  act(() => store().getState().select(selected));
  const view = render(<PointsOverlay />);
  const q = (sel: string) => view.container.querySelector<SVGElement | HTMLElement>(sel);
  const handle = (i: number) => {
    const el = q(`[data-cp-point="${i}"]`);
    if (!el) throw new Error(`no point ${i}`);
    return el;
  };
  const ring = () => {
    const el = q("[data-cp-ring]");
    if (!el) throw new Error("no ring");
    return el;
  };
  const surface = () => {
    const el = q("[data-cp-surface]");
    if (!el) throw new Error("no surface");
    return el;
  };
  return { rig, view, handle, ring, surface, points: () => readPoints(rig.params()) };
}

afterEach(() => {
  cleanup();
  deactivate();
});

const captured = new Set<number>();
Object.assign(Element.prototype, {
  setPointerCapture: (id: number) => void captured.add(id),
  releasePointerCapture: (id: number) => void captured.delete(id),
  hasPointerCapture: (id: number) => captured.has(id),
});

type Kind = "pointerDown" | "pointerMove" | "pointerUp";
const press = (el: Element, pt: { x: number; y: number }, type: Kind, alt = false) =>
  fireEvent[type](el, { clientX: pt.x, clientY: pt.y, pointerId: 1, button: 0, buttons: type === "pointerUp" ? 0 : 1, altKey: alt });
const click = (el: Element, pt: { x: number; y: number }) => {
  press(el, pt, "pointerDown");
  press(el, pt, "pointerUp");
};

describe("drawing", () => {
  it("marks each point at its place, the selected one with its ring at its size of the long edge", () => {
    const { handle, ring } = setup([p({ u: 0.2, v: 0.3 }), p({ u: 0.7, v: 0.6, size: 20 })], 1);
    expect(Number(handle(0).getAttribute("cx"))).toBeCloseTo(at(0.2, 0.3).x, 9);
    expect(Number(handle(0).getAttribute("cy"))).toBeCloseTo(at(0.2, 0.3).y, 9);
    expect(Number(ring().getAttribute("cx"))).toBeCloseTo(at(0.7, 0.6).x, 9);
    expect(Number(ring().getAttribute("r"))).toBeCloseTo(120, 9);
  });

  it("draws the points and the selected point's ring with core's on-image handles", () => {
    const { handle, ring } = setup([p({ u: 0.2 }), p({ u: 0.7, size: 20 })], 1);
    expect(handle(0).getAttribute("data-handle")).toBe("dot");
    expect(handle(0).getAttribute("data-selected")).toBe("false");
    expect(handle(1).getAttribute("data-selected")).toBe("true");
    expect(handle(0).querySelector("title")?.textContent).toBe("Drag to move the point, Alt-drag to copy it");
    expect(ring().getAttribute("data-handle")).toBe("ring");
    expect(ring().querySelector("title")?.textContent).toBe("Drag to change how far the point reaches");
  });

  it("keeps a handle lit while it is dragged, and lets it go dim on release", () => {
    const { handle, ring } = setup([p({ u: 0.2, v: 0.5 }), p({ u: 0.7, v: 0.5, size: 20 })], 1);
    expect(ring().getAttribute("data-hot")).toBe("false");
    press(ring(), at(0.9, 0.5), "pointerDown");
    expect(ring().getAttribute("data-hot")).toBe("true");
    expect(handle(1).getAttribute("data-hot")).toBe("false");
    press(ring(), at(0.9, 0.5), "pointerUp");
    expect(ring().getAttribute("data-hot")).toBe("false");
    press(handle(0), at(0.2, 0.5), "pointerDown");
    expect(handle(0).getAttribute("data-hot")).toBe("true");
    press(handle(0), at(0.2, 0.5), "pointerUp");
    expect(handle(0).getAttribute("data-hot")).toBe("false");
  });

  it("draws no ring without a selection", () => {
    const { view } = setup([p({})]);
    expect(view.container.querySelector("[data-cp-ring]")).toBeNull();
  });

  it("measures the ring by the long edge of an upright photo too", () => {
    const rig = fakeApi(pointsPatch([p({ size: 25 })]));
    activate(rig.api);
    act(() => rig.setImageRect({ x: 0, y: 0, w: 300, h: 600 }, 0.5));
    act(() => store().getState().select(0));
    const view = render(<PointsOverlay />);
    expect(Number(view.container.querySelector("[data-cp-ring]")?.getAttribute("r"))).toBeCloseTo(150, 9);
  });
});

describe("adding", () => {
  it("adds a point where the photo is clicked, selects it and makes one undo step", () => {
    const { rig, surface, points } = setup([p({ u: 0.1 })]);
    click(surface(), at(0.6, 0.4));
    expect(points()).toHaveLength(2);
    expect(points()[1].u).toBeCloseTo(0.6, 9);
    expect(points()[1].v).toBeCloseTo(0.4, 9);
    expect(points()[1]).toMatchObject({ size: DEFAULT_POINT.size, range: DEFAULT_POINT.range, brightness: 0 });
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual(["Control Points: add point"]);
    expect(rig.details).toEqual(["Point 2"]);
  });

  it("takes the new point's colour from the capture it holds", async () => {
    const { rig, surface } = setup([p({ u: 0.1 })]);
    const frame = { data: new Float32Array(4 * 16).fill(0.2), width: 4, height: 4, space: { encoding: "linear" as const }, point: "mask" as const, inputKey: "k", finalSource: true };
    rig.setFrame(frame satisfies FloatFrame);
    await act(async () => rig.commit("Basic: exposure"));
    await act(() => rig.settle());
    click(surface(), at(0.6, 0.4));
    expect(readRefs(rig.params(), 2)[1]).not.toBeNull();
  });

  it("adds nothing off the photo or once the photo holds every point it can", () => {
    const { rig, surface, points } = setup(Array.from({ length: MAX_POINTS }, (_, i) => p({ u: i / 20 })));
    click(surface(), at(0.5, 0.95));
    expect(points()).toHaveLength(MAX_POINTS);
    const one = setup([]);
    click(one.surface(), { x: RECT.x - 20, y: RECT.y + 10 });
    expect(one.points()).toEqual([]);
    expect(rig.commits).toEqual([]);
  });
});

describe("a point", () => {
  it("is selected by a press, which is no undo step", () => {
    const { rig, handle } = setup([p({ u: 0.2 }), p({ u: 0.7 })]);
    click(handle(1), at(0.7, 0.5));
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual([]);
  });

  it("moves with a drag, live, and commits once", () => {
    const { rig, handle, points } = setup([p({ u: 0.2, v: 0.5 })]);
    press(handle(0), at(0.2, 0.5), "pointerDown");
    press(handle(0), at(0.3, 0.6), "pointerMove");
    expect(points()[0].u).toBeCloseTo(0.3, 9);
    expect(points()[0].v).toBeCloseTo(0.6, 9);
    expect(rig.commits).toEqual([]);
    press(handle(0), at(0.3, 0.6), "pointerUp");
    expect(rig.commits).toEqual(["Control Points: move point"]);
  });

  it("keeps the offset of the press within the marker", () => {
    const { handle, points } = setup([p({ u: 0.2, v: 0.5 })]);
    const grab = { x: at(0.2, 0.5).x + 4, y: at(0.2, 0.5).y };
    press(handle(0), grab, "pointerDown");
    press(handle(0), { x: grab.x + 60, y: grab.y }, "pointerMove");
    expect(points()[0].u).toBeCloseTo(0.3, 9);
  });

  it("stays on the photo", () => {
    const { handle, points } = setup([p({ u: 0.2, v: 0.5 })]);
    press(handle(0), at(0.2, 0.5), "pointerDown");
    press(handle(0), at(-0.5, 1.5), "pointerMove");
    expect(points()[0]).toMatchObject({ u: 0, v: 1 });
  });

  it("is resized by dragging its ring, in percent of the long edge", () => {
    const { rig, ring, points } = setup([p({ u: 0.5, v: 0.5, size: 20 })], 0);
    press(ring(), at(0.7, 0.5), "pointerDown");
    press(ring(), at(0.8, 0.5), "pointerMove");
    expect(points()[0].size).toBe(30);
    press(ring(), at(0.8, 0.5), "pointerUp");
    expect(rig.commits).toEqual(["Control Points: resize point"]);
    expect(rig.details).toEqual(["Point 1"]);
  });

  it("keeps its size within range", () => {
    const { ring, points } = setup([p({ u: 0.5, v: 0.5, size: 20 })], 0);
    press(ring(), at(0.7, 0.5), "pointerDown");
    press(ring(), at(0.5, 0.5), "pointerMove");
    expect(points()[0].size).toBe(1);
  });

  it("is copied by an Alt-drag: the copy goes where the drag ends, sliders and all", () => {
    const { rig, handle, points } = setup([p({ u: 0.2, v: 0.5, brightness: 40 })]);
    press(handle(0), at(0.2, 0.5), "pointerDown", true);
    press(handle(0), at(0.4, 0.5), "pointerMove", true);
    press(handle(0), at(0.4, 0.5), "pointerUp", true);
    expect(points()).toHaveLength(2);
    expect(points()[0].u).toBeCloseTo(0.2, 9);
    expect(points()[1]).toMatchObject({ brightness: 40 });
    expect(points()[1].u).toBeCloseTo(0.4, 9);
    expect(store().getState().selected).toBe(1);
    expect(rig.commits).toEqual(["Control Points: duplicate point"]);
    expect(rig.details).toEqual(["Point 2"]);
  });

  it("commits a drag cut short when the overlay goes", () => {
    const { rig, view, handle } = setup([p({ u: 0.2, v: 0.5 })]);
    press(handle(0), at(0.2, 0.5), "pointerDown");
    press(handle(0), at(0.3, 0.5), "pointerMove");
    view.unmount();
    expect(rig.commits).toEqual(["Control Points: move point"]);
  });

  it("holds the references' commit back while it is dragged", () => {
    const { handle } = setup([p({ u: 0.2, v: 0.5 })]);
    press(handle(0), at(0.2, 0.5), "pointerDown");
    expect(store().getState().gesture).toBe(true);
    press(handle(0), at(0.2, 0.5), "pointerUp");
    expect(store().getState().gesture).toBe(false);
  });
});

describe("the tool", () => {
  it("takes Delete for the selected point only", () => {
    const { rig, points } = setup([p({ u: 0.2 }), p({ u: 0.7 })], 0);
    expect(POINTS_TOOL.wants?.("mask.delete")).toBe(true);
    expect(POINTS_TOOL.wants?.("brush.larger")).toBe(false);
    act(() => void POINTS_TOOL.onAction?.("mask.delete"));
    expect(points().map((q) => q.u)).toEqual([0.7]);
    expect(store().getState().selected).toBe(0);
    expect(rig.commits).toEqual(["Control Points: delete point"]);
    act(() => store().getState().select(-1));
    expect(POINTS_TOOL.wants?.("mask.delete")).toBe(false);
  });

  it("keeps pan and zoom on the canvas", () => {
    expect(POINTS_TOOL.zoomable).toBe(true);
  });

  it("draws the selected point's weight while Show is on, and stops on Escape", () => {
    const { rig } = setup([p({})], 0);
    act(() => store().getState().setShowing(true));
    expect(rig.viewValues()).toEqual({ [KEYS.show]: 0 });
    act(() => POINTS_TOOL.onEscape?.());
    expect(rig.viewValues()).toBeNull();
  });
});
