// The stage per pixel, as model.ts renderPixel computes it. The position is
// the pixel's source UV, so a point stays on the same part of the photo
// through crop, straighten and zoom; uImageAspect is the uncropped photo's
// width over its height. The host rewrites every whole word that matches a
// uniform key (count, place, adjust, refs, show), so locals are named apart
// from them, and globals aren't namespaced, so the matrices are locals.

import { BRIGHTNESS_EV, CHROMA_WEIGHT, FLAT, LUMA, MID_GREY, RANGE_DOUBLING, TOLERANCE, WARMTH_STOPS } from "./model";
import { MAX_POINTS } from "./params";

/** A GLSL float literal: always with a decimal point, never an exponent. */
const f = (x: number): string => {
  const s = x.toFixed(10).replace(/0+$/, "");
  return s.endsWith(".") ? `${s}0` : s;
};

/** A row-major 3x3 matrix as a GLSL mat3 constructor (column-major). */
const mat3 = (m: readonly number[]): string => `mat3(${[0, 1, 2].flatMap((c) => [0, 1, 2].map((r) => f(m[r * 3 + c]))).join(", ")})`;

const TO_LMS = [0.4122214708, 0.5363325363, 0.0514459929, 0.2119034982, 0.6806995451, 0.1073969566, 0.0883024619, 0.2817188376, 0.6299787005];
const TO_LAB = [0.2104542553, 0.793617785, -0.0040720468, 1.9779984951, -2.428592205, 0.4505937099, 0.0259040371, 0.7827717662, -0.808675766];
const Y = `vec3(${LUMA.map(f).join(", ")})`;

export const HELPERS_GLSL = `
vec3 cpOklab(vec3 c) {
  mat3 toLms = ${mat3(TO_LMS)};
  mat3 toLab = ${mat3(TO_LAB)};
  vec3 lms = toLms * c;
  lms = sign(lms) * pow(abs(lms), vec3(${f(1 / 3)}));
  return toLab * lms;
}
vec3 cpAdjust(vec3 c, vec4 cpAmt) {
  if (cpAmt.w != 0.0) {
    float t = cpAmt.w / 100.0 * ${f(WARMTH_STOPS)};
    float y0 = dot(c, ${Y});
    c *= vec3(exp2(t), 1.0, exp2(-t));
    float y1 = dot(c, ${Y});
    if (y1 != 0.0) c *= y0 / y1;
  }
  if (cpAmt.y != 0.0) {
    float y = dot(c, ${Y});
    if (y > 0.0) c *= ${f(MID_GREY)} * pow(y / ${f(MID_GREY)}, exp2(cpAmt.y / 200.0)) / y;
  }
  if (cpAmt.z != 0.0) {
    float y = dot(c, ${Y});
    c = y + (c - y) * (1.0 + cpAmt.z / 100.0);
  }
  if (cpAmt.x != 0.0) c *= exp2(cpAmt.x / 100.0 * ${f(BRIGHTNESS_EV)});
  return c;
}
`;

export const POINTS_GLSL = `if (count > 0.0) {
  vec3 cpLab = cpOklab(lin);
  vec2 cpScale = vec2(uImageAspect, 1.0) / max(uImageAspect, 1.0);
  float cpTotal = 0.0;
  float cpShown = 0.0;
  vec4 cpSum = vec4(0.0);
  for (int i = 0; i < ${MAX_POINTS}; i++) {
    if (float(i) >= count) break;
    vec4 cpRef = refs[i];
    if (cpRef.w == 0.0) continue;
    vec4 cpPlace = place[i];
    vec2 cpD = (srcUv - cpPlace.xy) * cpScale / (cpPlace.z / 100.0);
    vec3 cpDiff = cpLab - cpRef.xyz;
    cpDiff.yz *= ${f(CHROMA_WEIGHT)};
    float cpTol = ${f(TOLERANCE)} * exp2(cpPlace.w / ${f(RANGE_DOUBLING)});
    float cpW = (1.0 - smoothstep(${f(FLAT)}, 1.0, length(cpD))) * exp(-dot(cpDiff, cpDiff) / (cpTol * cpTol));
    cpTotal += cpW;
    cpSum += cpW * adjust[i];
    if (float(i) == show) cpShown = cpW;
  }
  float cpNorm = max(cpTotal, 1.0);
  if (show >= 0.0) {
    lin = vec3(cpShown / cpNorm);
  } else if (cpTotal > 0.0) {
    lin = cpAdjust(lin, cpSum / cpNorm);
  }
}`;
