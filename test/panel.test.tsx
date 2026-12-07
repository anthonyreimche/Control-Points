// The panel: points to select, the tool to hold, Show and Delete, and the
// selected point's sliders, one undo step per drag.

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { DEFAULT_POINT, KEYS, LABELS, SLIDER_KEYS, pointsPatch, readPoints, type Point } from "../src/params";
import { PointsPanel } from "../src/Panel";
import { POINTS_TOOL } from "../src/Points";
import { React } from "../src/rt";
import { store } from "../src/store";
import { fakeApi } from "./support/fake-api";

const p = (over: Partial<Point>): Point => ({ ...DEFAULT_POINT, ...over });

function setup(points: Point[] = []) {
  const rig = fakeApi(pointsPatch(points));
  activate(rig.api);
  const view = render(<PointsPanel />);
  const button = (name: string) => {
    const el = [...view.container.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name);
    if (!el) throw new Error(`no ${name} button`);
    return el;
  };
  return { rig, view, button, points: () => readPoints(rig.params()) };
}

afterEach(() => {
  cleanup();
  deactivate();
});

describe("the panel", () => {
  it("lists a button per point; a click selects it and puts the points on the photo", () => {
    const { rig, button } = setup([p({ u: 0.2 }), p({ u: 0.7 })]);
    fireEvent.click(button("Point 2"));
    expect(store().getState().selected).toBe(1);
    expect(button("Point 2").getAttribute("aria-pressed")).toBe("true");
    expect(rig.tool()).toBe(POINTS_TOOL);
  });

  it("shows the selected point's sliders only", () => {
    const { rig, view } = setup([p({ brightness: 30 })]);
    expect(rig.sliders(view.container)).toEqual([]);
    act(() => store().getState().select(0));
    const sliders = rig.sliders(view.container);
    expect(sliders.map((s) => s.label)).toEqual(SLIDER_KEYS.map((k) => LABELS[k]));
    expect(sliders.find((s) => s.label === "Brightness")?.value).toBe(30);
  });

  it("gives each slider its tooltip through the kit's Slider, with no wrapper", () => {
    const { rig, view } = setup([p({})]);
    act(() => store().getState().select(0));
    const sliders = rig.sliders(view.container);
    expect(sliders.every((s) => typeof s.title === "string" && s.title.length > 0)).toBe(true);
    const first = view.container.querySelector("[data-slider]");
    expect(first?.parentElement?.getAttribute("data-stack-gap")).toBe("2");
    expect(view.container.querySelector("[data-stack-gap] > div[title]")).toBeNull();
  });

  it("groups the sliders as the core panels do and wraps the point buttons with the kit's Row", () => {
    const { view, button } = setup([p({}), p({ u: 0.7 })]);
    act(() => store().getState().select(0));
    const group = view.container.querySelector("[data-slider]")?.closest("[data-stack-gap]");
    expect(group?.getAttribute("data-stack-gap")).toBe("2");
    expect(group?.querySelectorAll("[data-slider]")).toHaveLength(SLIDER_KEYS.length);
    const row = button("Point 1").parentElement;
    expect(row?.getAttribute("data-wrap")).toBe("true");
    expect(row?.getAttribute("style")).toBeNull();
  });

  it("writes a drag live and commits it once, on release", () => {
    const { rig, view, points } = setup([p({}), p({ u: 0.7 })]);
    act(() => store().getState().select(1));
    const warmth = () => rig.sliders(view.container).find((s) => s.label === "Warmth")!;
    act(() => warmth().onChange(25));
    act(() => warmth().onChange(40));
    expect(points()[1].warmth).toBe(40);
    expect(points()[0].warmth).toBe(0);
    expect(rig.commits).toEqual([]);
    act(() => warmth().onCommit?.());
    expect(rig.commits).toEqual(["Control Points: warmth"]);
    expect(rig.details).toEqual(["Point 2 · Warmth 40"]);
  });

  it("snaps a typed value to the slider's step, as core's panels show it", () => {
    const { rig, view, points } = setup([p({})]);
    act(() => store().getState().select(0));
    const warmth = () => rig.sliders(view.container).find((s) => s.label === "Warmth")!;
    act(() => warmth().onChange(12.7));
    expect(points()[0].warmth).toBe(13);
    expect(warmth().value).toBe(13);
    act(() => warmth().onChange(-250.4));
    expect(points()[0].warmth).toBe(-100);
  });

  it("pads its body as the core panels in the dock do", () => {
    const { view } = setup([p({})]);
    expect((view.container.firstElementChild as HTMLElement).style.padding).toBe("12px");
  });

  it("holds the tool with Add Points and lets it go with Done", () => {
    const { rig, button } = setup();
    fireEvent.click(button("Add Points"));
    expect(rig.tool()).toBe(POINTS_TOOL);
    fireEvent.click(button("Done"));
    expect(rig.tool()).toBeNull();
  });

  it("deletes the selected point", () => {
    const { rig, button, points } = setup([p({ u: 0.2 }), p({ u: 0.7 })]);
    expect(button("Delete").hasAttribute("disabled")).toBe(true);
    act(() => store().getState().select(0));
    fireEvent.click(button("Delete"));
    expect(points().map((q) => q.u)).toEqual([0.7]);
    expect(rig.commits).toEqual(["Control Points: delete point"]);
    expect(rig.details).toEqual(["Point 1"]);
  });

  it("shows the selected point's weight, following the selection, never saved", () => {
    const { rig, button } = setup([p({ u: 0.2 }), p({ u: 0.7 })]);
    act(() => store().getState().select(0));
    fireEvent.click(button("Show"));
    expect(rig.viewValues()).toEqual({ [KEYS.show]: 0 });
    act(() => store().getState().select(1));
    expect(rig.viewValues()).toEqual({ [KEYS.show]: 1 });
    expect(rig.params()[KEYS.show]).toBeUndefined();
    fireEvent.click(button("Show"));
    expect(rig.viewValues()).toBeNull();
  });

  it("stops showing a point that an undo took away", () => {
    const { rig } = setup([p({ u: 0.2 }), p({ u: 0.7 })]);
    act(() => store().getState().select(1));
    act(() => store().getState().setShowing(true));
    act(() => rig.replace(pointsPatch([p({ u: 0.2 })])));
    expect(rig.viewValues()).toBeNull();
  });

  it("lets the tool go and stops showing when its last panel closes", () => {
    const { rig, view, button } = setup([p({})]);
    act(() => store().getState().select(0));
    fireEvent.click(button("Show"));
    fireEvent.click(button("Add Points"));
    view.unmount();
    expect(rig.tool()).toBeNull();
    expect(rig.viewValues()).toBeNull();
  });

  it("resets to no points from the panel header", () => {
    const { rig, points } = setup([p({})]);
    act(() => rig.panels[0].onReset?.());
    expect(points()).toEqual([]);
    expect(rig.commits).toEqual(["Control Points: reset"]);
    expect(rig.details).toEqual(["1 point removed"]);
  });
});
