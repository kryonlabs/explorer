import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { zoneDate } from "ziran/lua/os";
import { renameRule, letterStart, bulkName, ruleProblem } from "../src/rename";
import {
  joinPath,
  parentPath,
  matchPattern,
  directoryEntries,
  sortedEntries,
  fileEntry,
  baseName
} from "../src/model";
import { fixture } from "./bulk-fixture.c";
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const result = fixture(
    {
      state: input.state,
      currentTab: () => input.tab,
      networkRevision: { value: 1 },
      isTrash: () => input.inTrash,
      entryPath: (tab: any, entry: any) =>
        entry.path ?? joinPath(tab.cwd, entry.name),
      now: () => Date.now(),
      lastRenamer: () => input.last,
      focusFiles: () => {},
      add: (items: unknown) => effects.push(["add", items]),
      directory_open: (path: string) => ({
        path,
        entries: input.tree[path],
        error: ""
      }),
      directory_close: () => {},
      filesystem_request: ({ path }: { path: string }) => {
        effects.push(["stat", path]);
        return input.stats[path] ?? { ok: false };
      },
      directoryEntries,
      sortedEntries,
      fileEntry,
      baseName,
      renameRule,
      letterStart,
      bulkName,
      ruleProblem,
      joinPath,
      parentPath,
      matchPattern,
      zoneDate,
      isTrashPath: (path: string) => input.trash.includes(path),
      serverRenamePath: (path: string) => input.sources[path],
      refresh: () => {},
      effect: (op: string, arg: unknown) => effects.push([op, arg])
    },
    input
  );
  print(JSON.stringify({ result, state: input.state, effects }));
}
