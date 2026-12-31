import { listMetrics, compactMetrics, compactWheelTarget } from "../src/list-layout.c";
import { bandEndpoint, bandSelection, bandScrollTarget, bandRowsMatch } from "../src/rubber-band.c";
import { offset } from "../src/rename.c";
import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { listClick } from "../src/list-input.c";
import { fixture } from "./file-list-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const tabs = { value: [input.tab] };
  const currentTab = () => tabs.value[0];
  const effects: unknown[] = [];
  const area = input.area;
  let pressed = false;
  let last = input.last;
  let time = input.time;
  function hit(pane: number, index: number, x: number, y: number, w: number, h: number) {
    const box = input.cells[index];
    return x < box.x + box.width && x + w > box.x && y < box.y + box.height && y + h > box.y;
  }
  const off = { value: false };
  const host = {
    preferenceValue: (key: string): any => (host as any)[key],

    listMetrics, compactMetrics, compactWheelTarget, offset,
    bandEndpoint, bandSelection, bandScrollTarget, bandRowsMatch,
    tabs, currentTab, paneTab: currentTab, active: { value: 0 }, activePane: { value: 0 },
    singleClick: { value: input.single }, hoverDelay: { value: input.delay },
    compactChars: { value: input.chars }, beside: { value: input.beside },
    busy: off, preferencesOpen: off, context: off, menuIndex: off, editingLocation: off,
    dialog: { value: { kind: "" } }, folderCounts: off, serverFolderCounts: off,
    now: () => time,
    iconSize: () => input.icon,
    bounds: (id: string) => id === "explorer-list-0" ? input.list : area,
    file_hit: hit, file_band_hit: hit,
    activatePane() {}, selectTab() {}, focusFiles() {}, clearCounts() {},
    requestArtwork() {}, showThumbnail: () => false, fitColumns: () => false,
    entryPath: (_tab: unknown, entry: any) => entry.path || entry.name,
    clearPrefix: () => effects.push(["resetPrefix"]),
    clearClick: () => { last = null; },
    beginDrag: (_pane: number, _index: number, e: any) => { pressed = e.button === 0; },
    moveDrag: () => effects.push(["moveDrag"]),
    endDrag: () => { const clicked = pressed; pressed = false; return clicked; },
    clearSelection: () => {
      tabs.value = [{ ...currentTab(), selected: currentTab().selected.map(() => false) }];
    },
    clickRow: (i: number, ctrl: boolean, shift: boolean) => effects.push(["clickRow", i, ctrl, shift]),
    middleOpen: (path: string) => effects.push(["middleOpen", path]),
    activate: (index: number) => effects.push(["activate", index]),
    clickRepeated: (tab: string, pane: number, path: string, event: any) => {
      const result = listClick(last, { tab, pane, path }, event, time);
      last = result.next;
      return result.repeat;
    }
  };
  const results: unknown[] = [];
  for (const step of input.steps) {
    if (step.action === "refresh") {
      const entries = currentTab().entries.map((entry: any, i: number) =>
        i ? { ...entry } : { ...entry, ...step.event });
      tabs.value = [{ ...currentTab(), entries }];
      continue;
    }
    time += step.elapsed || 0;
    results.push(fixture(host, input.index, step.action, step.event));
  }
  print(JSON.stringify({ results, effects, last }));
}
