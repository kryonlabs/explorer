import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import {
  actionPrefix,
  changeTool,
  decodeToolbar,
  encodeToolbar,
  toolbarDefaults,
  toolLabel,
  withActions
} from "../src/toolbar.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const a = input.args;
  switch (input.op) {
    case "actionPrefix":
      print(JSON.stringify(actionPrefix()));
      break;
    case "toolLabel":
      print(JSON.stringify(toolLabel(a[0])));
      break;
    case "toolbarDefaults":
      print(JSON.stringify(toolbarDefaults()));
      break;
    case "changeTool":
      print(JSON.stringify(changeTool(a[0], a[1], a[2])));
      break;
    case "withActions":
      print(JSON.stringify(withActions(a[0], a[1])));
      break;
    case "decodeToolbar":
      print(JSON.stringify(decodeToolbar(a[0])));
      break;
    case "encodeToolbar":
      print(JSON.stringify(encodeToolbar(a[0])));
      break;
  }
}
