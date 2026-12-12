// Control Points in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel and the points on the photo read it
// through api.i18n, and what it registers (the panel's title) Safelight
// translates under the same keys. Every locale file translates every key the
// extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { DEFAULT_POINT, pointsPatch } from "../src/params";
import { PointsPanel } from "../src/Panel";
import { POINTS_TOOL, PointsOverlay } from "../src/Points";
import { React } from "../src/rt";
import { store } from "../src/store";
import manifest from "../safelight.json";
import { fakeApi } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

afterEach(() => {
  cleanup();
  deactivate();
});

/** Every key the extension shows: what it registers, what its panel asks for
 *  with no points and with one selected, the tool held and let go, and what
 *  the points on the photo ask for. */
function shownKeys(): Set<string> {
  const keys = new Set<string>([manifest.name]);
  const empty = fakeApi();
  activate(empty.api);
  for (const p of empty.panels) keys.add(p.title);
  render(<PointsPanel />);
  cleanup();
  deactivate();
  for (const k of empty.asked) keys.add(k);

  const rig = fakeApi(pointsPatch([{ ...DEFAULT_POINT, u: 0.5, v: 0.5 }]));
  activate(rig.api);
  act(() => rig.setImageRect({ x: 0, y: 0, w: 600, h: 400 }));
  act(() => store().getState().select(0));
  render(<PointsPanel />);
  act(() => rig.api.develop.setCanvasTool(POINTS_TOOL));
  render(<PointsOverlay />);
  for (const k of rig.asked) keys.add(k);
  return keys;
}

describe("Control Points in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels its buttons and sliders in the language in use, and keeps Undo's step names in English", () => {
    const fr = locale("fr");
    const rig = fakeApi(pointsPatch([{ ...DEFAULT_POINT, u: 0.5, v: 0.5 }]), { language: "fr", messages: fr });
    activate(rig.api);
    const { container } = render(<PointsPanel />);
    const buttons = () => [...container.querySelectorAll("button")];
    expect(buttons().map((b) => b.textContent)).toEqual(["1", fr["Add Points"], fr.Show, fr.Delete]);
    expect(buttons()[0].getAttribute("aria-label")).toBe("Point 1");
    fireEvent.click(buttons()[0]);
    expect(buttons()[1].textContent).toBe(fr.Done);
    const sliders = rig.sliders(container);
    expect(sliders[0].label).toBe(fr.Size);
    expect(sliders[0].title).toBe(fr["How far the point reaches, in percent of the photo's long edge. Drag its ring on the photo to change it there"]);
    act(() => sliders[0].onChange(30));
    act(() => rig.sliders(container)[0].onCommit?.());
    expect(rig.commits.at(-1)).toBe("Control Points: size");
  });
});
