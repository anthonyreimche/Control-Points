// The panel: a button per point (select it), Add Points / Done (hold the
// canvas tool or let it go), Show (the selected point's weight over the
// photo) and Delete, then the selected point's sliders. A slider drag writes
// live and commits on release, one undo step.

import { commit, deletePoint, readAll, updatePoint } from "./edit";
import { DEFAULT_POINT, LABELS, MAX_POINTS, RANGES, SLIDER_KEYS, type SliderKey } from "./params";
import { POINTS_TOOL } from "./Points";
import { React, api } from "./rt";
import { store } from "./store";

const TIPS: Readonly<Record<SliderKey, string>> = {
  size: "How far the point reaches, in percent of the photo's long edge. Drag its ring on the photo to change it there",
  range: "How different a colour and tone may be from the point's and still change: low keeps to the point's own colour, high takes in everything inside the ring",
  brightness: "Lightens or darkens, up to two stops",
  contrast: "Spreads the tones apart about mid grey, or draws them together",
  saturation: "Strengthens or weakens the colour; -100 is grey",
  warmth: "Shifts the colour towards yellow-red or towards blue",
};

export function PointsPanel() {
  const { Slider } = api.components;
  const { Button, Row, Stack } = api.ui;
  api.stores.useDevelopStore((s) => s.paramBag);
  const selected = store()((s) => s.selected);
  const showing = store()((s) => s.showing);
  const held = api.develop.useCanvasToolHeld();
  const points = readAll();
  const chosen = points[selected];
  const t = api.i18n.useT();

  React.useEffect(() => {
    store().getState().panelShown(true);
    return () => store().getState().panelShown(false);
  }, []);

  const hold = () => api.develop.setCanvasTool(POINTS_TOOL);

  const slider = (key: SliderKey) => {
    const range = RANGES[key];
    return (
      <Slider
        key={key}
        label={t(LABELS[key])}
        title={t(TIPS[key])}
        value={chosen ? chosen[key] : DEFAULT_POINT[key]}
        min={range.min}
        max={range.max}
        step={range.step}
        defaultValue={DEFAULT_POINT[key]}
        onChange={(v) => updatePoint(store().getState().selected, { [key]: Math.min(Math.max(Math.round(v / range.step) * range.step, range.min), range.max) })}
        onCommit={() => {
          const index = store().getState().selected;
          commit(LABELS[key].toLowerCase(), `Point ${index + 1} · ${LABELS[key]} ${readAll()[index]?.[key] ?? DEFAULT_POINT[key]}`);
        }}
      />
    );
  };

  return (
    <Stack gap={6} style={{ padding: 12 }}>
      {points.length > 0 && (
        <Row gap={4} wrap>
          {points.map((_, i) => (
            <Button
              key={i}
              size="sm"
              active={i === selected}
              aria-label={t("Point {number}", { number: i + 1 })}
              title={t("Select this point and show the points on the photo")}
              onClick={() => {
                store().getState().select(i);
                hold();
              }}
            >
              {i + 1}
            </Button>
          ))}
        </Row>
      )}
      <Row gap={4}>
        <Button
          size="sm"
          active={held}
          title={
            held
              ? t("Stop editing points on the photo (Esc)")
              : t("Click the photo to add a point, up to {max}; drag a point to move it, its ring to size it", { max: MAX_POINTS })
          }
          onClick={() => (held ? api.develop.setCanvasTool(null) : hold())}
        >
          {held ? t("Done") : t("Add Points")}
        </Button>
        <Button
          size="sm"
          active={showing && chosen !== undefined}
          disabled={!chosen}
          title={t("Show what the selected point changes, as white over black")}
          onClick={() => store().getState().setShowing(!showing)}
        >
          {t("Show")}
        </Button>
        <Button size="sm" disabled={!chosen} title={t("Delete the selected point (Delete)")} onClick={() => deletePoint(selected)}>
          {t("Delete")}
        </Button>
      </Row>
      {chosen && <Stack gap={2}>{SLIDER_KEYS.map(slider)}</Stack>}
    </Stack>
  );
}
