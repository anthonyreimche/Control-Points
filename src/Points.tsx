// The points on the photo, while this extension holds the canvas tool. A
// press on the photo away from a point adds one there (and a drag carries it);
// a press on a point selects it and a drag moves it; Alt-drag drops a copy
// where the drag ends; the selected point's ring resizes it. Delete (core's
// mask.delete action) removes the selected point, Escape lets the tool go.
// Each gesture writes live and commits once, one undo step. Ctrl, Cmd and
// Space pan and zoom as always (the tool is zoomable).
//
// Points live in source UV through the canvas's own mapping, so they stay on
// the same part of the photo through zoom, pan, crop and straighten. A size is
// a share of the photo's long edge.

import type { PointerEvent } from "react";
import { addPoint, commit, deletePoint, readAll, updatePoint } from "./edit";
import { DEFAULT_POINT, RANGES, type Point } from "./params";
import { React, api } from "./rt";
import type { CanvasTool } from "./safelight";
import { store } from "./store";

interface Uv {
  x: number;
  y: number;
}

interface Drag {
  kind: "move" | "resize";
  index: number;
  pointerId: number;
  /** The pointer at the press, in source UV. */
  start: Uv;
  /** The point at the press. */
  point: Point;
  /** Alt was held at the press: the first move drops a copy and drags it. */
  copy: boolean;
  /** What the commit calls the gesture; null until it has changed something. */
  label: string | null;
}

const DOT = 4.5;
const GRAB = 9;
const RING_GRAB = 6;

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** Distance between two UV points with the photo's long edge as 1. */
function longEdgeDistance(a: Uv, b: Uv, aspect: number): number {
  const long = Math.max(aspect, 1);
  return Math.hypot(((a.x - b.x) * aspect) / long, (a.y - b.y) / long);
}

function takeAction(action: string, run: boolean): boolean {
  if (action !== "mask.delete") return false;
  const index = store().getState().selected;
  if (index < 0 || index >= readAll().length) return false;
  if (run) deletePoint(index);
  return true;
}

export const POINTS_TOOL: CanvasTool = {
  overlay: PointsOverlay,
  zoomable: true,
  onEscape: () => store().getState().setShowing(false),
  onAction: (action) => takeAction(action, true),
  wants: (action) => takeAction(action, false),
};

export function PointsOverlay(_props: { rect: unknown }) {
  const overlay = api.develop.useDevelopOverlay();
  api.stores.useDevelopStore((s) => s.paramBag);
  const photoId = api.stores.useDevelopStore((s) => s.photoId);
  const selected = store()((s) => s.selected);
  const root = React.useRef<HTMLDivElement | null>(null);
  const drag = React.useRef<Drag | null>(null);
  const [hover, setHover] = React.useState<string | null>(null);

  const finish = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    store().getState().setGesture(false);
    if (d.label) commit(d.label);
  };

  React.useEffect(() => finish, [photoId]);
  React.useEffect(() => () => finish(), []);

  const { toScreen, toImage, imageAspect } = overlay;
  if (!toScreen || !toImage || !photoId) return null;
  const points = readAll();

  const pointerUv = (e: PointerEvent<Element>): Uv | null => {
    if (!root.current) return null;
    const at = api.develop.framePoint(root.current, e.clientX, e.clientY);
    return toImage(at.x, at.y);
  };

  const begin = (e: PointerEvent<Element>, d: Omit<Drag, "pointerId">) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { ...d, pointerId: e.pointerId };
    store().getState().setGesture(true);
  };

  const onSurfaceDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = pointerUv(e);
    if (!at || at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1) return;
    const point = { ...DEFAULT_POINT, u: at.x, v: at.y };
    if (!addPoint(point)) return;
    begin(e, { kind: "move", index: points.length, start: at, point, copy: false, label: "add point" });
  };

  const onPointDown = (index: number) => (e: PointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    const at = pointerUv(e);
    if (!at) return;
    store().getState().select(index);
    begin(e, { kind: "move", index, start: at, point: points[index], copy: e.altKey, label: null });
  };

  const onRingDown = (e: PointerEvent<SVGElement>) => {
    if (e.button !== 0 || !points[selected]) return;
    const at = pointerUv(e);
    if (!at) return;
    begin(e, { kind: "resize", index: selected, start: at, point: points[selected], copy: false, label: null });
  };

  const onMove = (e: PointerEvent<Element>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId || e.buttons === 0) return;
    const at = pointerUv(e);
    if (!at || (d.label === null && at.x === d.start.x && at.y === d.start.y)) return;
    if (d.kind === "resize") {
      const centre = { x: d.point.u, y: d.point.v };
      const grown = (longEdgeDistance(at, centre, imageAspect) - longEdgeDistance(d.start, centre, imageAspect)) * 100;
      const size = Math.round(Math.min(Math.max(d.point.size + grown, RANGES.size.min), RANGES.size.max));
      updatePoint(d.index, { size });
      d.label = "resize point";
      return;
    }
    if (d.copy && d.label === null) {
      if (!addPoint({ ...d.point })) return;
      d.index = readAll().length - 1;
      d.label = "duplicate point";
    }
    const u = clamp01(d.point.u + at.x - d.start.x);
    const v = clamp01(d.point.v + at.y - d.start.y);
    updatePoint(d.index, { u, v });
    d.label ??= "move point";
  };

  const onUp = (e: PointerEvent<Element>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    finish();
  };

  const tracking = { onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp, onLostPointerCapture: onUp };
  const hovers = (id: string) => ({
    onPointerEnter: () => setHover(id),
    onPointerLeave: () => setHover((h) => (h === id ? null : h)),
  });

  const chosen = points[selected];
  const centre = chosen ? toScreen(chosen.u, chosen.v) : null;
  const long = Math.max(imageAspect, 1);
  const edge = chosen ? toScreen(chosen.u + ((chosen.size / 100) * long) / imageAspect, chosen.v) : null;
  const radius = centre && edge ? Math.hypot(edge.x - centre.x, edge.y - centre.y) : 0;
  const ringHot = drag.current?.kind === "resize" || hover === "ring";

  return (
    <div ref={root} style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      <div
        data-cp-surface=""
        style={{ position: "absolute", inset: 0, cursor: api.cursors.resolve("crosshair"), touchAction: "none" }}
        onPointerDown={onSurfaceDown}
        {...tracking}
      />
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>
        {centre && (
          <g>
            <circle cx={centre.x} cy={centre.y} r={radius} fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth={ringHot ? 4 : 3} />
            <circle cx={centre.x} cy={centre.y} r={radius} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={ringHot ? 2 : 1} />
            <circle
              data-cp-ring=""
              cx={centre.x}
              cy={centre.y}
              r={radius}
              fill="none"
              stroke="transparent"
              strokeWidth={2 * RING_GRAB}
              pointerEvents="stroke"
              style={{ cursor: api.cursors.resolve("crop-resize-ew"), touchAction: "none" }}
              onPointerDown={onRingDown}
              {...tracking}
              {...hovers("ring")}
            >
              <title>Drag to change how far the point reaches</title>
            </circle>
          </g>
        )}
        {points.map((pt, i) => {
          const s = toScreen(pt.u, pt.v);
          const strong = i === selected || hover === `p${i}`;
          return (
            <g key={i}>
              <circle cx={s.x} cy={s.y} r={DOT + 1.5} fill="rgba(0,0,0,0.75)" />
              <circle cx={s.x} cy={s.y} r={DOT} fill={strong ? "#fff" : "rgba(255,255,255,0.6)"} />
              <circle
                data-cp-point={i}
                cx={s.x}
                cy={s.y}
                r={GRAB}
                fill="transparent"
                pointerEvents="all"
                style={{ cursor: api.cursors.resolve("crop-move"), touchAction: "none" }}
                onPointerDown={onPointDown(i)}
                {...tracking}
                {...hovers(`p${i}`)}
              >
                <title>Drag to move the point, Alt-drag to copy it</title>
              </circle>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
