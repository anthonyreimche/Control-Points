// A stand-in Safelight API for unit tests, over real React and zustand. It has
// only what this extension uses: reading any other member throws, naming it,
// so a test shows what to add here when the extension starts using more.
//
// The develop store is a real zustand store holding the photo's param bag and
// history, with setDynParams and commitEdit, so the panel and the overlay
// re-render when it changes. Core's Slider is a stub that keeps the props it
// was last drawn with, so a test can drive a drag and its release. The canvas
// mapping is a plain rectangle (no crop or rotation): source UV (u, v) sits at
// (x + u·w, y + v·h). The canvas tool and the view values are recorded; the
// "mask" capture answers with the frame a test sets.

import * as React from "react";
import { create } from "zustand";
import type {
  ButtonProps,
  CanvasTool,
  DevelopOverlayState,
  FloatFrame,
  HandleDotProps,
  HandleRingProps,
  LiveFloatCaptureOptions,
  OverlayHandleProps,
  PanelContribution,
  ProcessingStageContribution,
  RowProps,
  SafelightAPI,
  SliderProps,
  StackProps,
} from "../../src/safelight";
import { EXT_ID } from "../../src/params";

export interface FakeDevelop {
  photoId: string | null;
  paramBag: Record<string, unknown>;
  params: Record<string, unknown>;
  history: { label: string }[];
  historyIndex: number;
  sourceSize: { width: number; height: number };
  setDynParams(patch: Record<string, unknown>): void;
  commitEdit(label: string, options?: { detail?: string }): Promise<void>;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  stages: ProcessingStageContribution[];
  unregistered: string[];
  /** The photo's param bag, without defaults. */
  params(): Readonly<Record<string, unknown>>;
  /** Undo steps, in order. */
  commits: string[];
  /** The detail each commit gave, in order; undefined for none. */
  details: (string | undefined)[];
  sliders(root: ParentNode): SliderProps[];
  /** Writes into the bag without a commit, as a live drag does. */
  patch(bag: Record<string, unknown>): void;
  /** Replaces the bag from outside, as an undo would, with a history move. */
  replace(bag: Record<string, unknown>): void;
  /** A commit from outside (another panel). */
  commit(label: string): Promise<void>;
  /** Opens another photo, with no frame drawn yet (sourceSize 0 × 0). */
  openPhoto(id: string, bag: Record<string, unknown>): void;
  /** The renderer drew a frame of the source at this size. */
  drawSource(width: number, height: number): void;
  /** What the "mask" capture answers from now on. maskInputKey keeps the last
   *  frame's key through a null frame: core keys the edit, not the renderer. */
  setFrame(frame: FloatFrame | null): void;
  /** Holds every capture's answer, decided when it was asked, until the
   *  returned release runs, as a capture in flight. */
  holdCaptures(): () => void;
  /** The options each capture was asked with. */
  captures: LiveFloatCaptureOptions[];
  /** The canvas tool held, or null. */
  tool(): CanvasTool | null;
  /** The view values last set. */
  viewValues(): Record<string, unknown> | null;
  /** Lets every pending promise run. */
  settle(): Promise<void>;
  setImageRect(rect: Rect | null, imageAspect?: number): void;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** Fills `{name}` placeholders the way core does; plural forms aren't needed here. */
const fill = (text: string, values?: Readonly<Record<string, string | number>>): string =>
  text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));

/** `language` and `messages` stand in for the app's language and this extension's locale file for it. */
export function fakeApi(
  initial: Record<string, unknown> = {},
  { language = "en", messages = {} as Readonly<Record<string, string>> } = {},
): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return fill(messages[key] ?? key, values);
  };
  const panels: PanelContribution[] = [];
  const stages: ProcessingStageContribution[] = [];
  const unregistered: string[] = [];
  const commits: string[] = [];
  const details: (string | undefined)[] = [];
  const captures: LiveFloatCaptureOptions[] = [];
  const sliderProps = new Map<number, SliderProps>();
  let nextSlider = 0;
  let frame: FloatFrame | null = null;
  let inputKey: string | null = null;
  let gate: Promise<void> | null = null;
  let view: Record<string, unknown> | null = null;

  const develop = create<FakeDevelop>()((set) => ({
    photoId: "photo-1",
    paramBag: { ...initial },
    params: {},
    history: [{ label: "Open" }],
    historyIndex: 0,
    sourceSize: { width: 6000, height: 4000 },
    setDynParams: (patch) => set((s) => ({ paramBag: { ...s.paramBag, ...patch } })),
    commitEdit: async (label, options) => {
      commits.push(label);
      details.push(options?.detail);
      set((s) => ({ history: [...s.history, { label }], historyIndex: s.history.length }));
    },
  }));

  const tool = create<{ held: CanvasTool | null }>()(() => ({ held: null }));

  const layout = create<{ rect: Rect | null; aspect: number; nonce: number }>()(() => ({ rect: null, aspect: 1.5, nonce: 0 }));

  function useDevelopOverlay(): DevelopOverlayState {
    const { rect, aspect, nonce } = layout();
    if (!rect) {
      return {
        rect: null,
        imageRect: null,
        nonce,
        toScreen: null,
        toImage: null,
        radiusToScreen: null,
        radiusToImage: null,
        region: null,
        imageAspect: aspect,
        zoomScale: 1,
      };
    }
    return {
      rect,
      imageRect: rect,
      nonce,
      toScreen: (u, v) => ({ x: rect.x + u * rect.w, y: rect.y + v * rect.h }),
      toImage: (x, y) => ({ x: (x - rect.x) / rect.w, y: (y - rect.y) / rect.h }),
      radiusToScreen: (r) => r * rect.h,
      radiusToImage: (px) => px / rect.h,
      region: { x: 0, y: 0, width: 1, height: 1 },
      imageAspect: aspect,
      zoomScale: 1,
    };
  }

  function Slider(props: SliderProps) {
    const id = React.useRef(nextSlider++).current;
    sliderProps.set(id, props);
    return React.createElement("div", { "data-slider": id }, `${props.label} ${props.value}`);
  }

  const e = React.createElement;
  // Core's on-image handles, drawn as their grab alone: the geometry, the
  // state core lights them by, and the events and data attributes passed on.
  const grab = (kind: string, { hot, selected, cursor, title, ...rest }: OverlayHandleProps) => ({
    props: { "data-handle": kind, "data-hot": String(hot === true), "data-selected": String(selected === true), "data-cursor": cursor ?? "", ...rest },
    title: title ? e("title", null, title) : null,
  });
  const HandleDot = ({ at, ...props }: HandleDotProps) => {
    const g = grab("dot", props);
    return e("circle", { cx: at.x, cy: at.y, ...g.props }, g.title);
  };
  const HandleRing = ({ at, radius, ...props }: HandleRingProps) => {
    const g = grab("ring", props);
    return e("circle", { cx: at.x, cy: at.y, r: radius, ...g.props }, g.title);
  };
  const tokens = new Proxy({}, { get: (_t, k) => `var(--${String(k)})` });
  const ui = {
    Stack: ({ children, gap, style }: StackProps) => e("div", { "data-stack-gap": gap, style }, children),
    Row: ({ children, gap, wrap, style }: RowProps) => e("div", { "data-row-gap": gap, "data-wrap": wrap, style }, children),
    Button: ({ active, variant: _variant, size: _size, full: _full, ...rest }: ButtonProps) =>
      e("button", { type: "button", "aria-pressed": active === true, ...rest }),
    tokens,
  };

  const members = {
    version: 1,
    extensionId: EXT_ID,
    react: React,
    i18n: { t, useT: () => t, language: () => language, useLanguage: () => language, onChange: () => () => {} },
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerProcessingStage: (c: ProcessingStageContribution) => void stages.push(c),
    unregisterProcessingStage: (id: string) => void unregistered.push(id),
    components: { Slider },
    cursors: { resolve: (token: string) => token },
    develop: {
      useDevelopOverlay,
      HandleDot,
      HandleRing,
      framePoint: (el: Element, clientX: number, clientY: number) => {
        const r = el.getBoundingClientRect();
        return { x: clientX - r.left, y: clientY - r.top };
      },
      setCanvasTool: (t: CanvasTool | null) => tool.setState({ held: t }),
      useCanvasToolHeld: () => tool((s) => s.held !== null),
      captureFloatFrame: async (_params: unknown, options: LiveFloatCaptureOptions = {}) => {
        captures.push(options);
        const answer = frame;
        if (gate) await gate;
        return answer;
      },
      maskInputKey: async () => inputKey,
      setViewValues: (values: Record<string, unknown> | null) => {
        view = values;
      },
    },
    ui,
    stores: { create, useDevelopStore: develop },
  };

  return {
    // The fake implements only what the extension reads; the strict proxy
    // throws, naming the member, on anything else.
    api: strict(members, "api") as unknown as SafelightAPI,
    panels,
    stages,
    unregistered,
    params: () => develop.getState().paramBag,
    commits,
    details,
    captures,
    patch: (bag) => develop.getState().setDynParams(bag),
    replace: (bag) => develop.setState((s) => ({ paramBag: { ...bag }, historyIndex: Math.max(0, s.historyIndex - 1) })),
    commit: (label) => develop.getState().commitEdit(label),
    openPhoto: (id, bag) =>
      develop.setState({ photoId: id, paramBag: { ...bag }, history: [{ label: "Open" }], historyIndex: 0, sourceSize: { width: 0, height: 0 } }),
    drawSource: (width, height) => develop.setState({ sourceSize: { width, height } }),
    setFrame: (f) => {
      frame = f;
      if (f?.inputKey !== undefined) inputKey = f.inputKey;
    },
    holdCaptures: () => {
      let release = () => {};
      gate = new Promise<void>((resolve) => {
        release = () => {
          gate = null;
          resolve();
        };
      });
      return () => release();
    },
    tool: () => tool.getState().held,
    viewValues: () => view,
    settle: async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    },
    asked,
    setImageRect: (rect, aspect = 1.5) => layout.setState((s) => ({ rect, aspect, nonce: s.nonce + 1 })),
    sliders: (root) =>
      [...root.querySelectorAll("[data-slider]")].map((el) => {
        const props = sliderProps.get(Number(el.getAttribute("data-slider")));
        if (!props) throw new Error("a slider without props");
        return props;
      }),
  };
}

/** Wraps a plain object so reading a member it lacks throws, naming the member. */
function strict<T extends object>(target: T, path: string): T {
  return new Proxy(target, {
    get(obj, key, receiver) {
      if (typeof key === "symbol" || key === "then" || key === "toJSON") return Reflect.get(obj, key, receiver);
      if (!(key in obj)) throw new Error(`The fake API has no ${path}.${key}. Add it to test/support/fake-api.ts.`);
      const value: unknown = Reflect.get(obj, key, receiver);
      const isPlainObject = typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
      return isPlainObject && key !== "react" && key !== "tokens" ? strict(value, `${path}.${key}`) : value;
    },
  });
}
