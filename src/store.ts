// The panel's own state, never stored with the photo: how many panels show,
// the selected point, whether its weight shows over the photo, and whether a
// gesture on the canvas is under way (refs.ts then leaves the commit to it).
// Whether points are being edited on the photo is whether this extension
// holds the canvas tool (api.develop.useCanvasToolHeld).

import { api } from "./rt";
import type { AppStore } from "./safelight";

export interface PointsUi {
  panels: number;
  /** The selected point's index, or -1. */
  selected: number;
  /** The selected point's weight shows over the photo. */
  showing: boolean;
  gesture: boolean;
  select(index: number): void;
  setShowing(on: boolean): void;
  setGesture(on: boolean): void;
  panelShown(shown: boolean): void;
}

let instance: AppStore<PointsUi> | null = null;

export function initStore(): void {
  instance = api.stores.create<PointsUi>()((set) => ({
    panels: 0,
    selected: -1,
    showing: false,
    gesture: false,
    select: (selected) => set({ selected }),
    setShowing: (showing) => set({ showing }),
    setGesture: (gesture) => set({ gesture }),
    panelShown: (shown) =>
      set((s) => {
        const panels = Math.max(0, s.panels + (shown ? 1 : -1));
        return panels === 0 ? { panels, showing: false } : { panels };
      }),
  }));
}

export function store(): AppStore<PointsUi> {
  if (!instance) throw new Error("Control Points' store is used before activate()");
  return instance;
}
