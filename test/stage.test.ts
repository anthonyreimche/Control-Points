// What the stage declares. Unit tests can't run GLSL (the GPU spec does);
// these pin where it runs, what keeps a photo untouched at rest, the cost per
// pixel and the keys the panel and refs.ts write.

import { describe, expect, it } from "vitest";
import { HELPERS_GLSL, POINTS_GLSL } from "../src/glsl";
import { DEFAULT_POINT, KEYS, MAX_POINTS, STAGE_ID, pointsPatch, refsPatch } from "../src/params";
import { pointsStage } from "../src/stage";
import { inlineFetches } from "./support/fetch-budget";

const stage = pointsStage();
const uniform = (key: string) => stage.uniforms.find((u) => u.key === key);

describe("the stage", () => {
  it("runs on scene-linear values after the masks, ahead of other scene-linear stages", () => {
    expect(stage).toMatchObject({ id: STAGE_ID, phase: "scene-linear" });
    expect(stage.anchor).toBeUndefined();
    expect(stage.priority).toBeLessThanOrEqual(1);
  });

  it("declares no passes, space, mask copy or texture", () => {
    expect(stage.passes).toBeUndefined();
    expect(stage.space).toBeUndefined();
    expect(stage.mask).toBeUndefined();
    expect(stage.textures).toBeUndefined();
  });

  it("sleeps without points", () => {
    expect(stage.dormantWhen).toEqual({ count: 0 });
    expect(POINTS_GLSL.trim().startsWith("if (count > 0.0) {")).toBe(true);
  });

  it("declares every key the panel and the references write, at their empty values", () => {
    const declared = new Map(stage.uniforms.map((u) => [`${STAGE_ID}.${u.key}`, u.default]));
    const written = { ...pointsPatch([]), ...refsPatch([]) };
    for (const [k, v] of Object.entries(written)) expect(declared.get(k)).toEqual(v);
    expect(declared.get(KEYS.show)).toBe(-1);
  });

  it("holds MAX_POINTS points in vec4 arrays", () => {
    for (const key of ["place", "adjust", "refs"]) expect(uniform(key)).toMatchObject({ glslType: "vec4", length: MAX_POINTS });
    expect(pointsPatch([DEFAULT_POINT])[KEYS.place]).toHaveLength(4 * MAX_POINTS);
  });

  it("marks only the references computed: they ride the edit without counting as one", () => {
    expect(stage.uniforms.filter((u) => u.computed).map((u) => u.key)).toEqual(["refs"]);
  });

  it("reads no texture: a point's weight is a formula of the pixel and its place", () => {
    expect(inlineFetches(POINTS_GLSL, HELPERS_GLSL)).toBe(0);
  });

  it("loops over a literal bound, as GLSL ES needs", () => {
    expect(POINTS_GLSL).toMatch(new RegExp(`for \\(int i = 0; i < ${MAX_POINTS}; i\\+\\+\\)`));
  });

  it("names no helper parameter or local after a uniform key, which the host rewrites", () => {
    const keys = stage.uniforms.map((u) => u.key);
    const src = `${HELPERS_GLSL}\n${POINTS_GLSL}`;
    const declared = [...src.matchAll(/\b(?:float|vec[234]|mat3|int)\s+(\w+)/g)].map((m) => m[1]);
    for (const name of declared) expect(keys).not.toContain(name);
  });

  it("declares no globals, which the host doesn't namespace", () => {
    expect(HELPERS_GLSL.trim()).not.toMatch(/^const\b/m);
  });

  it("writes every float constant with a decimal point, as GLSL ES needs", () => {
    // The loop's header is the one place ints belong.
    const src = `${HELPERS_GLSL}\n${POINTS_GLSL}`.replace(/for \(int[^)]*\)/, "");
    const bare = [...src.matchAll(/(?<![\w.])\d+(?![\w.])/g)].map((m) => m[0]);
    expect(bare).toEqual([]);
    expect(src).not.toMatch(/\de[-+]?\d/);
  });

  it("reads the place from source UV and the photo's own aspect", () => {
    expect(POINTS_GLSL).toContain("srcUv");
    expect(POINTS_GLSL).toContain("uImageAspect");
  });
});
