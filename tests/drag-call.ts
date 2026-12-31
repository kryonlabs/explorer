import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./drag-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const error = { value: "" };
  const tab = input.tab;
  const results = fixture({
    ...input.signals, bulkSignal: () => input.signals.bulkOpen, error, boxes: input.boxes,
    fileCapabilities: () => input.caps,
    acceptSaves: () => effects.push(["acceptSaves"]),
    readDrop: () => input.drop,
    saveDrop: (path: string | null) => { effects.push(["saveDrop",path]); return { ok: true }; },
    addBatchPaths: (paths: string[]) => effects.push(["addBatchPaths",paths]),
    currentTab: () => tab,
    activatePane: (p: number) => effects.push(["activatePane",p]),
    entryPath: (_: unknown, row: any) => row.path,
    startDrag: (paths: string[]) => { effects.push(["startDrag",paths]); return { ok: true }; }
  }, input.steps);
  print(JSON.stringify({ results, effects, error: error.value }));
}
