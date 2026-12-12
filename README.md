# Control Points for Safelight

A [Safelight](https://github.com/anthonyreimche/SafeLight) extension for local
adjustments without masks. Click the photo to drop a point, then move its
sliders. The change spreads from the point to nearby pixels of similar colour
and tone, so a point on a sky brightens the sky and leaves the tree in front of
it alone.

Needs Safelight 3.2.11 or later.

## Use

1. In Develop, open the **Control Points** panel and click **Add Points**.
2. Click the photo where you want a point. It is selected, and its sliders show
   in the panel.
3. Drag a point to move it. Drag its ring to change how far it reaches.
   Alt-drag a point to drop a copy of it.
4. Click a number in the panel, or a point on the photo, to select it.
   **Delete** (or the Delete key) removes the selected point.
5. **Show** draws what the selected point changes, white over black, until you
   turn it off.
6. **Done** or Escape takes the points off the photo. Ctrl, Cmd and Space pan
   and zoom as always.

Up to 16 points per photo. Every drag and click is one undo step.

## Languages

From 1.1.0, on Safelight 3.2.11 or newer, the panel and the points on the photo follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. Undo's step names stay in English, because they are saved with the edit.

## The sliders

- **Size** (1 to 100 %, default 20): how far the point reaches, as a share of
  the photo's long edge. The ring on the photo shows it.
- **Range** (0 to 100 %, default 50): how different a pixel's colour and tone
  may be from the point's and still change. Low keeps to the point's own
  colour; 100 takes in nearly everything inside the ring.
- **Brightness** (-100 to 100): up to two stops either way.
- **Contrast** (-100 to 100): spreads the tones apart about mid grey, or draws
  them together.
- **Saturation** (-100 to 100): -100 is grey, 100 doubles the colour.
- **Warmth** (-100 to 100): towards yellow-red or towards blue, at the same
  brightness.

## How points share

Where points overlap, they share the pixel: each point's sliders count in
proportion to how strongly it reaches the pixel. A point with every slider at
zero therefore holds the colours around it back from a stronger point nearby.
Drop one on a face to keep a sky point off the skin.

## How it works

- A pixel's weight from a point is its reach (full strength out to 40 % of
  the ring, then fading smoothly to nothing at the ring) times its likeness to
  the point's colour (a fall-off of the difference in Oklab, chroma counted
  twice, widened by Range).
- The blended sliders apply once per pixel, in scene-linear light, after the
  masks: warmth, contrast, saturation, then brightness.
- A point's colour is taken from the photo as the masks compare it (after
  white balance and the tone tools), averaged over a few pixels, and kept with
  the edit, so exports and thumbnails match the view. It is taken again when
  you move the point or an edit changes that colour, without adding an undo
  step. Copy Settings, Paste and presets leave the colours out, so a photo
  that gets points that way takes their colours when it is next opened.
- **Cost:** no texture reads, one pass over the points per pixel. Without
  points the stage is dormant and leaves every photo exactly as it was.

## Development

```
npm run check       # typecheck, build, unit tests
npm run test:gpu    # the stage on the real renderer, in a SafeLight checkout
npm run update-types
```

`docs/SPEC.md` holds the agreed behaviour and the formulas.

## Licence

GPL-3.0-or-later.
