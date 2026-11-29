# Control Points: spec

Issue: anthonyreimche/SafeLight#219. Agreed 2026-11-29: own stage (not a
Masking kind), the core slider set, sliders in the panel with the size ring on
the canvas.

## What it does

Click the photo to drop a point. Each point has its own sliders, and its
effect spreads to nearby pixels of similar colour and tone, so no mask is
painted. Up to 16 points per photo.

## Per point

| Slider     | Range       | Default | Meaning |
|------------|-------------|---------|---------|
| Size       | 1 to 100 %  | 20      | How far the point reaches, as a share of the photo's long edge. The ring on the photo shows it. |
| Range      | 0 to 100 %  | 50      | How different a pixel's colour and tone may be from the point's and still be affected. 100 is close to "everything inside the ring". |
| Brightness | -100 to 100 | 0       | ±2 EV at the ends. |
| Contrast   | -100 to 100 | 0       | Luminance power about 18 % grey, k = 2^(c/200). |
| Saturation | -100 to 100 | 0       | -100 is grey, 100 doubles the chroma. |
| Warmth     | -100 to 100 | 0       | Red up and blue down by up to half a stop, luminance kept. |

## The weight (model.ts, glsl.ts)

For a pixel at source UV `p` with colour `rgb` (linear Rec.709, the stage's `lin`):

- `d` = distance from the point's centre with UV scaled so the long edge is 1.
- spatial = 1 - smoothstep(0.4, 1, d / R), R = size / 100: full strength out
  to 40 % of the ring, half at 70 %, nothing at the ring. (A Gaussian,
  exp(-4.5 (d/R)²), was tried first; in the app it made a soft blob on an
  even sky rather than an even change, 2026-11-29.)
- `ΔE²` = ΔL² + 4 (Δa² + Δb²) in Oklab, between the pixel and the point's
  reference colour.
- similarity = exp(-ΔE² / τ²), τ = 0.04 · 2^(range / 20).
- w = spatial · similarity.

Points share: with W = Σ w, each slider's value at the pixel is
Σ w·value / max(W, 1). A point with every slider at 0 therefore protects the
colours near it from other points (W > 1 there).

The blended values apply once, in this order: warmth, contrast, saturation,
brightness. Each step is skipped where its value is 0, so a photo whose
points are all at rest renders exactly as without them.

## Reference colours

A point's reference is the 5 × 5 average around it in a "mask" capture at a
1024 px long edge: the colour masks compare (after white balance and the tone
tools), which the stage itself never feeds. It is stored per point as a
`computed` uniform with a key of the point's place, so it rides the photo's
edit (exports and thumbnails draw it) without adding history. It is sampled
again when the key no longer matches the place (a move, an undo) and when the
mask input key changes (an upstream edit).

## On the canvas

The canvas tool (api.develop.setCanvasTool) is held while editing points:

- Click on the photo away from a point adds one there and selects it.
- Press a point to select it; drag it to move it.
- Drag the ring to resize the point.
- Alt-drag a point to drop a copy of it where the drag ends.
- Delete (core's mask.delete action) removes the selected point.
- Escape or Done lets the tool go. Ctrl, Cmd and Space pan and zoom as always.

Each gesture is one undo step: "Control Points: add point", "move point",
"resize point", "duplicate point", "delete point".

## In the panel

The list of points (select, × delete), the selected point's sliders, Add
Points / Done, and Show (eye) which draws the selected point's weight as grey
over the photo through api.develop.setViewValues: view only, never saved.

## Not in 1.0.0

Structure (local contrast), Shadows, Hue, per-channel R/G/B, control lines,
elliptical points, use inside masks.
