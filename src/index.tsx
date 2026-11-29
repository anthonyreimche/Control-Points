// Control Points, a Safelight extension (GPL-3.0-or-later).
//
// Click the photo to drop a point with its own sliders; its effect spreads to
// nearby pixels of similar colour and tone, with no mask to paint. Registers
// the stage (stage.ts), the panel (Panel.tsx), follows the open photo's
// reference colours (refs.ts) and the Show view (the selected point's weight).

import { clearPoints, useRefs } from "./edit";
import { PointsPanel } from "./Panel";
import { EXT_ID, KEYS, PANEL_ID, STAGE_ID, readPoints } from "./params";
import { startRefs, type RefsController } from "./refs";
import { initRuntime } from "./rt";
import type { SafelightAPI } from "./safelight";
import { pointsStage } from "./stage";
import { initStore, store } from "./store";

export { EXT_ID, PANEL_ID };

let host: SafelightAPI | null = null;
let refs: RefsController | null = null;
let stops: (() => void)[] = [];

export function activate(api: SafelightAPI): void {
  initRuntime(api);
  initStore();
  host = api;
  api.registerProcessingStage(pointsStage());
  api.registerPanel({
    id: PANEL_ID,
    title: "Control Points",
    component: PointsPanel,
    defaultDock: { module: "develop", direction: "right", width: 268 },
    modules: ["develop"],
    onReset: clearPoints,
    ownsBag: [`${STAGE_ID}.`],
  });

  refs = startRefs();
  useRefs(refs);
  void refs.sync();

  // Show draws the selected point's weight while it names a point there is.
  let shown: number | null = null;
  const syncView = () => {
    const { selected, showing } = store().getState();
    const n = readPoints(api.stores.useDevelopStore.getState().paramBag).length;
    const want = showing && selected >= 0 && selected < n ? selected : null;
    if (want === shown) return;
    shown = want;
    api.develop.setViewValues(want === null ? null : { [KEYS.show]: want });
  };
  stops = [
    store().subscribe(syncView),
    api.stores.useDevelopStore.subscribe(syncView),
    // With the last panel the points leave the photo.
    store().subscribe((s, prev) => {
      if (s.panels === 0 && prev.panels > 0) api.develop.setCanvasTool(null);
    }),
    // Another photo starts with nothing selected.
    api.stores.useDevelopStore.subscribe((s, prev) => {
      if (s.photoId !== prev.photoId) store().getState().select(-1);
    }),
  ];
}

export function deactivate(): void {
  const api = host;
  if (!api) return;
  host = null;
  // A throw here would skip the host's sweep of this extension's
  // registrations, so a failure is logged instead.
  try {
    for (const stop of stops) stop();
    stops = [];
    refs?.stop();
    refs = null;
    useRefs(null);
    api.develop.setViewValues(null);
    api.develop.setCanvasTool(null);
    api.unregisterProcessingStage(STAGE_ID);
  } catch (err) {
    console.warn("[control-points] deactivate failed:", err);
  }
}
