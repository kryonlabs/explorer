import * as model from "../src/model.c";
import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";

// Ask the live Node provider for each missing response in call order.
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  let index = 0;
  let request: any;
  function read(method: string, args: any[]): any {
    if (index < input.responses.length) return input.responses[index++].value;
    if (!request) request = { method, args };
    if (method === "localTime") return { year: 1970, month: 1, day: 1, hour: 0, minute: 0 };
    return method === "zoneDate" ? "" : {};
  }
  model.bindModel({
    ...input.settings,
    character: (code: number) => String.fromCharCode(code),
    compare: (a: string, b: string) => a === b ? 0 : a < b ? -1 : 1,
    now: () => input.now,
    localTime: (seconds: number) => read("localTime", [seconds]),
    zoneDate: (pattern: string, seconds: number) => read("zoneDate", [pattern, seconds]),
    filesystem: (r: object) => read("filesystem", [r]),
    openDirectory: () => input.directory,
    closeDirectory: () => {}
  });
  const a = input.args;
  for (const i of input.missing) a[i] = undefined;
  let value: any;
  switch (input.op) {
    case "joinPath": value = model.joinPath(a[0], a[1]); break;
    case "lastOf": value = model.lastOf(a[0], a[1]); break;
    case "parentPath": value = model.parentPath(a[0]); break;
    case "baseName": value = model.baseName(a[0]); break;
    case "hiddenNames": value = model.hiddenNames(a[0]); break;
    case "isHidden": value = model.isHidden(a[0], a[1], a[2]); break;
    case "fileEntry": value = model.fileEntry(a[0], a[1]); break;
    case "directoryEntries": value = model.directoryEntries(a[0], a[1], a[2], a[3], a[4]); break;
    case "listDir": value = model.listDir(a[0], a[1]); break;
    case "toLower": value = model.toLower(a[0]); break;
    case "matchPattern": value = model.matchPattern(a[0], a[1]); break;
    case "matchSelectionPattern": value = model.matchSelectionPattern(a[0], a[1], a[2], a[3]); break;
    case "searchKey": value = model.searchKey(a[0], a[1], a[2]); break;
    case "searchMatches": value = model.searchMatches(a[0], a[1], a[2], a[3]); break;
    case "showThumbnail": value = model.showThumbnail(a[0]); break;
    case "canReadImage": value = model.canReadImage(a[0]); break;
    case "byteCount": value = model.byteCount(a[0]); break;
    case "formatSize": value = model.formatSize(a[0]); break;
    case "propertySize": value = model.propertySize(a[0]); break;
    case "addAllocation": value = model.addAllocation(a[0], a[1]); break;
    case "appendSizes": value = model.appendSizes(a[0], a[1], a[2], a[3]); break;
    case "sortedEntries": value = model.sortedEntries(a[0], a[1], a[2]); break;
    case "permissions": value = model.permissions(a[0]); break;
    case "modifiedLabel": value = model.modifiedLabel(a[0]); break;
  }
  print(JSON.stringify({ request, value: input.op === "appendSizes" ? a[0] : value }));
}
