import { print } from "ziran";
import { expandedRows } from "../src/expanded";
import { renameSelection, bulkName, ruleProblem } from "../src/rename";
import { planRenames } from "../src/rename-plan";
import {
  copyModes,
  intermediateModes,
  directCopy,
  intermediateMode
} from "../src/copy-policy";

export function main(): void {
  const tab: any = {
    cwd: "/",
    showHidden: true,
    sortMode: "name",
    sortReverse: false,
    branches: [
      {
        id: "d",
        directory: {
          path: "/dir",
          entries: [
            { name: "a10", kind: "file", size: 0 },
            { name: "a2", kind: "file", size: 0 }
          ]
        }
      }
    ]
  };
  const rows = expandedRows(tab, [
    { name: "dir", id: "d", kind: "dir", size: 0 }
  ]);
  const rule = {
    mode: "Replace",
    part: "Full name",
    option: "",
    regex: true,
    first: "(a)",
    second: "$1!",
    ignoreCase: true
  };
  const problem = ruleProblem(rule);
  const first = bulkName("Aa", false, rule, 0);
  rule.ignoreCase = false;
  const second = bulkName("Aa", false, rule, 1);
  intermediateMode.value = 1;
  print(
    JSON.stringify([
      rows[0].expanded,
      rows[1].path,
      rows[2].path,
      rows[2].depth,
      renameSelection("a.tar.gz", false),
      renameSelection("a.tar.gz", true),
      problem,
      first,
      second,
      planRenames(["/dir/a"], ["b"], (path: string) => false).steps[0]
        .destination,
      copyModes.length,
      intermediateModes.length,
      directCopy(true),
      directCopy(false)
    ])
  );
}
