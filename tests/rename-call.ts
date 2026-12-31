import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import {
  stemLength,
  renameSelection,
  expandedName,
  renameRule,
  letterStart,
  offset,
  ruleProblem,
  bulkName
} from "../src/rename";
import { planRenames } from "../src/rename-plan";
export function main(): void {
  const request = parseJson(argv()[1]).value as any;
  const a = request.args;
  switch (request.op) {
    case "renameSelection":
      print(JSON.stringify(renameSelection(a[0], a[1])));
      return;
    case "stemLength":
      print(JSON.stringify(stemLength(a[0], a[1])));
      return;
    case "expandedName":
      print(JSON.stringify(expandedName(a[0], a[1], a[2], a[3])));
      return;
    case "renameRule":
      print(JSON.stringify(renameRule(a[0])));
      return;
    case "letterStart":
      print(JSON.stringify(letterStart(a[0])));
      return;
    case "offset":
      print(JSON.stringify(offset(a[0], a[1], a[2], a[3])));
      return;
    case "ruleProblem":
      print(JSON.stringify(ruleProblem(a[0])));
      return;
    case "bulkName":
      print(JSON.stringify(bulkName(a[0], a[1], a[2], a[3])));
      return;
    case "planRenames": {
      const queries: string[] = [];
      const plan = planRenames(a[0], a[1], (path: string) => {
        queries.push(path);
        return path === request.taken;
      });
      print(JSON.stringify({ plan, queries }));
      return;
    }
  }
}
