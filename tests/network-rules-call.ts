import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import * as rules from "../src/network-rules.c";
export function main(): void {
  const { op, args } = parseJson(argv()[1]).value as any;
  let result: unknown;
  switch (op) {
    case "pausable": result = rules.pausable(args[0]); break;
    case "hasMoveHistory": result = rules.hasMoveHistory(args[0]); break;
    case "historyAction": result = rules.historyAction(args[0], args[1]); break;
    case "transferPath": result = rules.transferPath(args[0]); break;
    case "queuedServerLabel": result = rules.queuedServerLabel(args[0]); break;
    case "canTrashItems": result = rules.canTrashItems(args[0]); break;
    case "canEditServerPermissions": result = rules.canEditServerPermissions(args[0]); break;
    case "selectedLocations": result = rules.selectedLocations(args[0], args[1]).map((item: any) => item.uri); break;
  }
  print(JSON.stringify(result));
}
