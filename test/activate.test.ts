// What activate() registers, under the manifest's id, and what deactivate()
// takes down again.

import { describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import pkg from "../package.json";
import { activate, deactivate } from "../src/index";
import { PointsPanel } from "../src/Panel";
import { POINTS_TOOL } from "../src/Points";
import { EXT_ID, PANEL_ID, STAGE_ID } from "../src/params";
import { fakeApi } from "./support/fake-api";

describe("activate", () => {
  it("registers the stage and the panel, and deactivate takes them and the tool down", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.stages.map((s) => s.id)).toEqual([STAGE_ID]);
    expect(rig.panels).toMatchObject([
      { id: PANEL_ID, title: "Control Points", component: PointsPanel, defaultDock: { module: "develop" }, modules: ["develop"], ownsBag: [`${STAGE_ID}.`] },
    ]);
    rig.api.develop.setCanvasTool(POINTS_TOOL);
    deactivate();
    expect(rig.unregistered).toEqual([STAGE_ID]);
    expect(rig.tool()).toBeNull();
  });

  it("names everything under the manifest's id", () => {
    expect(EXT_ID).toBe(manifest.id);
    for (const id of [STAGE_ID, PANEL_ID]) expect(id.startsWith(`${manifest.id}.`)).toBe(true);
  });

  // The kit controls and themed handles it uses came in 3.2.10, and its text
  // follows the app's language from 3.2.11.
  it("keeps the manifest and package versions in step, and needs the core its API calls came in", () => {
    expect(pkg.version).toBe(manifest.version);
    expect(manifest.minAppVersion).toBe("3.2.11");
    expect(pkg.keywords).toContain("safelight-extension");
  });

  it("names no other program in what the user reads", () => {
    const text = JSON.stringify([manifest.name, manifest.description, manifest.keywords]).toLowerCase();
    for (const name of ["nik", "viveza", "u point", "u-point", "dxo", "lightroom", "darktable"]) expect(text).not.toContain(name);
  });
});
