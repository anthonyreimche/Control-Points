// The GPU stage. It runs on scene-linear values after the masks (an unanchored
// scene-linear stage), ahead of the other scene-linear stages, so the colour
// it compares is the one the references are taken from: the "mask" capture,
// which this stage never feeds.

import { HELPERS_GLSL, POINTS_GLSL } from "./glsl";
import { KEYS, MAX_POINTS, STAGE_ID, pointsPatch, refsPatch, type Patch } from "./params";
import type { ProcessingStageContribution } from "./safelight";

const EMPTY: Patch = { ...pointsPatch([]), ...refsPatch([]) };
const empty = (key: keyof typeof KEYS) => EMPTY[KEYS[key]] as number[];

export function pointsStage(): ProcessingStageContribution {
  return {
    id: STAGE_ID,
    name: "Control Points",
    phase: "scene-linear",
    priority: 1,
    glsl: POINTS_GLSL,
    helpers: HELPERS_GLSL,
    uniforms: [
      { key: "count", glslType: "float", default: 0, range: { min: 0, max: MAX_POINTS }, label: "Points" },
      { key: "place", glslType: "vec4", length: MAX_POINTS, default: empty("place"), label: "Place" },
      { key: "adjust", glslType: "vec4", length: MAX_POINTS, default: empty("adjust"), label: "Adjustments" },
      { key: "refs", glslType: "vec4", length: MAX_POINTS, default: empty("refs"), label: "Colours", computed: true },
      { key: "show", glslType: "float", default: -1, label: "Show" },
    ],
    dormantWhen: { count: 0 },
  };
}
