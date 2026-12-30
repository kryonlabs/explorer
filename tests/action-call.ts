import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { actionArgs, actionMatches, actionMenu, actionProblem, actionTarget, folderActions, identifyActions, decodeActions } from "../src/action-command.c";
export function main(): void {
  const args = argv();
  const a = parseJson(args[2]).value as any[];
  if (args[1] === "identifyActions") print(JSON.stringify(identifyActions(a[0])));
  if (args[1] === "decodeActions") print(JSON.stringify(decodeActions(a[0])));
  if (args[1] === "actionArgs") print(JSON.stringify(actionArgs(a[0], a[1])));
  if (args[1] === "actionMatches") print(JSON.stringify(actionMatches(a[0], a[1])));
  if (args[1] === "actionMenu") print(JSON.stringify(actionMenu(a[0], a[1], a[2])));
  if (args[1] === "actionTarget") print(JSON.stringify(actionTarget(a[0], a[1], a[2])));
  if (args[1] === "actionProblem") print(JSON.stringify(actionProblem(a[0])));
  if (args[1] === "folderActions") print(JSON.stringify(folderActions(a[0])));
}
