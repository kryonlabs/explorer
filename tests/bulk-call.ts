import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { zoneDate } from "ziran/lua/os";
import { renameRule, letterStart, bulkName, ruleProblem } from "../src/rename";
import { joinPath, parentPath, matchPattern } from "../src/model";
import { fixture } from "./bulk-fixture.c";
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const result = fixture(
    {
      state: input.state,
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
