// The stage on the real renderer. Run via `npm run test:gpu` (run.cjs copies
// this file into a SafeLight checkout and runs it under its headless Chromium
// + SwiftShader rig). What the CPU suite cannot check:
//  - installing Control Points changes no photo: without points, and with
//    points whose sliders are all at rest, every frame is bit-identical with
//    and without it, with Basic and without, on process versions 1, 2 and 3;
//  - the stage compiles and renders model.ts renderPixel at every pixel,
//    for each slider, overlapping points, every range, and Show;
//  - its cost: no texture reads of its own, 16 points on a 4096 px frame.
//
// Stage output is read at "scene", the linear colour the display transform
// receives. The open probe skips the core shoulder, so nothing after the
// stage changes its output before the read; references start from captured
// idle frames, so the RGBA16F upload doesn't count.

import { describe, expect, it } from "vitest";
import { oklab, renderPixel, type Rgb } from "@cp/model";
import { DEFAULT_POINT, KEYS, MAX_POINTS, pointsPatch, refKey, refsPatch, type Point, type Ref } from "@cp/params";
import { pointsStage } from "@cp/stage";
import { CURRENT_PROCESS_VERSION } from "@/catalog/process-version";
import type { DevelopParams } from "@/catalog/types";
import type { ProcessingStageContribution } from "@/extensions/types";
import type { ResolvedPipeline } from "@/rendering/webgl/renderer";
import { LINEAR_PROBE_PIPELINE, OPEN_PROBE, builtinStages, floatImage, identityParams, withRenderer } from "@/rendering/webgl/webgl.test-support";

const W = 128;
const H = 96;
const ASPECT = W / H;
const SCENE_SPACE = { encoding: "linear", primaries: "rec709" } as const;
const AS_DRAWN = { encoding: "perceptual", primaries: "rec709" } as const;
const BASIC = "safelight.basic";

/** Linear Rec.709 from 0.004 to 0.9: a grey ramp across, colour growing down. */
const SCENE = floatImage(W, H, (x, y) => {
  const t = x / (W - 1);
  const u = y / (H - 1);
  const L = 0.004 * 225 ** t;
  const chroma = u < 0.25 ? 0 : 0.5 * Math.min(1, (u - 0.25) / 0.5);
  const ang = u * Math.PI * 4;
  return [L * (1 + chroma * Math.cos(ang)), L * (1 + chroma * Math.cos(ang - 2.094)), L * (1 + chroma * Math.cos(ang + 2.094))];
});

type Bag = Record<string, unknown>;
type Installed = ProcessingStageContribution & { extensionId?: string };

const withBasic = (): Installed[] => builtinStages();
const withoutBasic = (): Installed[] => builtinStages().filter((s) => s.extensionId !== BASIC);

interface RenderOptions {
  base?: Installed[];
  stages?: ProcessingStageContribution[];
  pipeline?: ResolvedPipeline;
  params?: Partial<DevelopParams>;
  point?: "scene" | "pre-output";
  image?: ReturnType<typeof floatImage>;
}

function frames(bags: Record<string, Bag>, o: RenderOptions = {}): Record<string, Float32Array> {
  const { base = withoutBasic(), stages = [pointsStage()], pipeline = OPEN_PROBE, point = "scene", image = SCENE } = o;
  const out: Record<string, Float32Array> = {};
  withRenderer({ stages: [...base, ...stages], pipeline, processVersionCap: 3 }, (renderer) => {
    renderer.setImage(image);
    renderer.setParams(identityParams({ processVersion: CURRENT_PROCESS_VERSION, ...o.params }));
    for (const [name, bag] of Object.entries(bags)) {
      renderer.setContributedParams(bag);
      const frame = renderer.readFloatFrame(point, Infinity, point === "scene" ? SCENE_SPACE : AS_DRAWN);
      if (!frame) throw new Error(`no frame for ${name}`);
      out[name] = frame.data;
    }
  });
  return out;
}

const pixel = (data: Float32Array, k: number): Rgb => [data[4 * k], data[4 * k + 1], data[4 * k + 2]];
const differing = (a: Float32Array, b: Float32Array) => a.reduce((n, v, i) => (v === b[i] ? n : n + 1), 0);
/** The pixel's centre in source UV, row 0 at the top. */
const uvOf = (k: number) => ({ x: ((k % W) + 0.5) / W, y: (Math.floor(k / W) + 0.5) / H });
const p = (over: Partial<Point>): Point => ({ ...DEFAULT_POINT, ...over });

/** Each point's reference: the idle frame's colour under it. */
function refsFor(idle: Float32Array, points: readonly Point[]): Ref[] {
  return points.map((q) => {
    const k = Math.min(H - 1, Math.floor(q.v * H)) * W + Math.min(W - 1, Math.floor(q.u * W));
    return [...oklab(pixel(idle, k)), refKey(q.u, q.v)];
  });
}

const bagOf = (points: readonly Point[], refs: readonly Ref[], show?: number): Bag => ({
  ...pointsPatch(points),
  ...refsPatch(refs),
  ...(show === undefined ? {} : { [KEYS.show]: show }),
});

function compare(idle: Float32Array, out: Float32Array, points: readonly Point[], refs: readonly Ref[], show = -1) {
  let worst = 0;
  let where = "";
  let change = 0;
  for (let k = 0; k < W * H; k++) {
    const input = pixel(idle, k);
    const want = renderPixel(input, uvOf(k), ASPECT, points, refs, show);
    const got = pixel(out, k);
    const scale = Math.max(1e-3, ...input.map(Math.abs), ...want.map(Math.abs));
    for (let c = 0; c < 3; c++) {
      const e = Math.abs(got[c] - want[c]) / scale;
      change = Math.max(change, Math.abs(want[c] - input[c]) / scale);
      if (e > worst) {
        worst = e;
        where = `(${k % W},${Math.floor(k / W)}) ch${c}: in ${input[c].toFixed(6)} gpu ${got[c].toFixed(6)} ref ${want[c].toFixed(6)}`;
      }
    }
  }
  return { worst, where, change };
}

describe("existing photos are unchanged by installing Control Points", () => {
  const cases = [1, 2, 3].flatMap((processVersion) =>
    [
      { basic: "with Basic", base: withBasic },
      { basic: "without Basic", base: withoutBasic },
    ].map((b) => ({ processVersion, ...b })),
  );
  it.each(cases)("version $processVersion, $basic: bit-identical without points and with points at rest", ({ processVersion, base }) => {
    for (const params of [{}, { exposure: 1.3, highlights: -60, shadows: 40 }]) {
      const o = { base: base(), pipeline: LINEAR_PROBE_PIPELINE, params: { processVersion, ...params }, point: "pre-output" as const };
      const without = frames({ without: {} }, { ...o, stages: [] }).without;
      const resting = [p({ u: 0.3, v: 0.4, range: 100, size: 60 }), p({ u: 0.7, v: 0.6 })];
      const installed = frames(
        {
          empty: {},
          defaults: { ...pointsPatch([]), ...refsPatch([]) },
          resting: bagOf(resting, resting.map((q) => [0.5, 0, 0, refKey(q.u, q.v)] as const)),
        },
        o,
      );
      expect(differing(installed.empty, without)).toBe(0);
      expect(differing(installed.defaults, without)).toBe(0);
      expect(differing(installed.resting, without)).toBe(0);
    }
  });
});

const CASES: [string, Point[]][] = [
  ["brightness up, default reach", [p({ u: 0.6, v: 0.5, brightness: 80 })]],
  ["brightness down, wide range", [p({ u: 0.3, v: 0.3, brightness: -70, range: 90, size: 40 })]],
  ["contrast up", [p({ u: 0.5, v: 0.5, contrast: 90, size: 50, range: 80 })]],
  ["contrast down", [p({ u: 0.5, v: 0.7, contrast: -80, size: 35 })]],
  ["saturation up on colour", [p({ u: 0.4, v: 0.8, saturation: 100, size: 45, range: 70 })]],
  ["saturation down to grey", [p({ u: 0.7, v: 0.8, saturation: -100, size: 60, range: 100 })]],
  ["warmth both ways", [p({ u: 0.25, v: 0.6, warmth: 100, size: 30 }), p({ u: 0.75, v: 0.6, warmth: -100, size: 30 })]],
  ["narrow range", [p({ u: 0.5, v: 0.85, brightness: 100, saturation: 50, range: 0, size: 80 })]],
  ["overlapping, a resting point protecting", [p({ u: 0.5, v: 0.5, brightness: 100, size: 50, range: 100 }), p({ u: 0.55, v: 0.5, size: 20, range: 40 })]],
  [
    "every slider on sixteen points",
    Array.from({ length: MAX_POINTS }, (_, i) =>
      p({ u: ((i % 4) + 0.5) / 4, v: (Math.floor(i / 4) + 0.5) / 4, size: 15 + i * 3, range: i * 6, brightness: 60 - i * 8, contrast: i * 12 - 90, saturation: 40 - i * 5, warmth: i * 13 - 100 }),
    ),
  ],
];

describe("the stage", () => {
  const idle = frames({ idle: {} }).idle;
  const bags: Record<string, Bag> = {};
  const refs: Record<string, Ref[]> = {};
  for (const [name, points] of CASES) {
    refs[name] = refsFor(idle, points);
    bags[name] = bagOf(points, refs[name]);
  }
  const rendered = frames(bags);

  it.each(CASES)("renders the model at every pixel: %s", (name, points) => {
    const s = compare(idle, rendered[name], points, refs[name]);
    console.log(`[cp-gpu] ${name}: worst relative error ${s.worst.toExponential(2)} at ${s.where}`);
    expect(s.change).toBeGreaterThan(0.05);
    expect(s.worst).toBeLessThan(2e-4);
  });

  it("shows a point's share of the weight as grey", () => {
    const points = CASES[8][1];
    const r = refsFor(idle, points);
    const shown = frames({ s: bagOf(points, r, 1) }).s;
    const s = compare(idle, shown, points, r, 1);
    console.log(`[cp-gpu] show: worst relative error ${s.worst.toExponential(2)} at ${s.where}`);
    expect(s.worst).toBeLessThan(2e-4);
  });

  it("leaves a point out until its colour is known", () => {
    const points = [p({ brightness: 100, size: 80, range: 100 })];
    const out = frames({ f: bagOf(points, []) }).f;
    expect(differing(out, idle)).toBe(0);
  });
});

describe("cost", () => {
  it("draws a 4096 px frame with sixteen points on, finite everywhere", () => {
    const big = floatImage(4096, 2731, (x, y) => {
      const v = 0.05 + 0.6 * (x / 4096) * (0.5 + 0.5 * Math.sin(y * 0.01));
      return [v, v * 0.9, v * 0.8];
    });
    const points = CASES[9][1];
    const r = points.map((q) => [0.6, 0.01, 0.02, refKey(q.u, q.v)] as const);
    const started = performance.now();
    const f = frames({ f: bagOf(points, r) }, { image: big, point: "pre-output" }).f;
    expect(f.every(Number.isFinite)).toBe(true);
    console.log("[cp-gpu] 4096 px frame, one draw and the readback", Math.round(performance.now() - started), "ms (SwiftShader)");
  });
});
