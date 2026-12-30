import { normalize, isNetworkPath, virtualLabel, breadcrumbTrail, resolveLocation, visitHistory, historyStep } from "../src/tab-path.c";
import { completionRequest, serverMatches, matchNames, browseMatches } from "../src/completion.c";
import { restoreSize, resizeWindow, restoredSidebar, sidebarLimit } from "../src/window-size.c";
import { extension, entryType, isTextEntry } from "../src/file-type.c";
import { networkIcon, serverEntry } from "../src/network-entry.c";
import { columnDefaults, columnLayout, decodeColumns, detailText, dragColumns, editColumn } from "../src/column-model.c";
import { listMetrics, compactMetrics, compactWheelTarget } from "../src/list-layout.c";
import { prefixKey, prefixExpired, listClick, listKeyAction } from "../src/list-input.c";
import { searchKey } from "../src/model";
import { localSelection, remoteSelection } from "../src/selection.c";
import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import {
  bandEndpoint,
  bandRowsMatch,
  bandScrollTarget,
  bandSelection,
} from "../src/rubber-band.c";
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const a = input.args;
  switch (input.op) {
    case "normalize": print(JSON.stringify(normalize(a[0]))); return;
    case "isNetworkPath": print(JSON.stringify(isNetworkPath(a[0], a[1]))); return;
    case "virtualLabel": print(JSON.stringify(virtualLabel(a[0], a[1]))); return;
    case "breadcrumbTrail": print(JSON.stringify(breadcrumbTrail(a[0], a[1], a[2]))); return;
    case "resolveLocation": print(JSON.stringify(resolveLocation(a[0], a[1], a[2], a[3]))); return;
    case "visitHistory": print(JSON.stringify(visitHistory(a[0], a[1], a[2], a[3], a[4]))); return;
    case "historyStep": print(JSON.stringify(historyStep(a[0], a[1], a[2], a[3], a[4]))); return;
    case "completionRequest": print(JSON.stringify(completionRequest(a[0], a[1], a[2], a[3]))); return;
    case "serverMatches": print(JSON.stringify(serverMatches(a[0], a[1]))); return;
    case "matchNames": print(JSON.stringify(matchNames(a[0], a[1], a[2]))); return;
    case "browseMatches": print(JSON.stringify(browseMatches(a[0], a[1], a[2], a[3], a[4]))); return;
    case "restoreSize": print(JSON.stringify(restoreSize(a[0], a[1]))); return;
    case "resizeWindow": print(JSON.stringify(resizeWindow(a[0], a[1], a[2], a[3]))); return;
    case "restoredSidebar": print(JSON.stringify(restoredSidebar(a[0]))); return;
    case "sidebarLimit": print(JSON.stringify(sidebarLimit(a[0]))); return;
    case "extension": print(JSON.stringify(extension(a[0]))); return;
    case "entryType": print(JSON.stringify(entryType(a[0]))); return;
    case "isTextEntry": print(JSON.stringify(isTextEntry(a[0]))); return;
    case "networkIcon": print(JSON.stringify(networkIcon(a[0], a[1]))); return;
    case "serverEntry": print(JSON.stringify(serverEntry(a[0]))); return;
    case "detailText": print(JSON.stringify(detailText(a[0], a[1], a[2], a[3]))); return;
    case "columnDefaults": print(JSON.stringify(columnDefaults())); return;
    case "decodeColumns": print(JSON.stringify(decodeColumns(a[0]))); return;
    case "columnLayout": print(JSON.stringify(columnLayout(a[0], a[1], a[2]))); return;
    case "editColumn": print(JSON.stringify(editColumn(a[0], a[1], a[2], a[3]))); return;
    case "dragColumns": print(JSON.stringify(dragColumns(a[0], a[1], a[2], a[3]))); return;
  }
  if (input.op === "keyAction") {
    print(JSON.stringify(listKeyAction(a[0], a[1])));
    return;
  }
  if (input.op === "wheel") {
    print(JSON.stringify(compactWheelTarget(a[0], a[1], a[2])));
    return;
  }
  if (input.op === "metrics") {
    print(JSON.stringify(listMetrics(a[0], a[1], a[2], a[3])));
    return;
  }
  if (input.op === "compact") {
    print(JSON.stringify(compactMetrics(a[0], a[1], a[2], a[3])));
    return;
  }
  if (input.op === "click") {
    print(JSON.stringify(listClick(a[0], a[1], a[2], a[3])));
    return;
  }
  if (input.op === "expired") {
    print(JSON.stringify(prefixExpired(a[0], a[1], a[2], a[3])));
    return;
  }
  if (input.op === "prefix") {
    print(JSON.stringify(prefixKey(a[0], a[1], a[2], a[3], a[4], a[5], searchKey)));
    return;
  }
  if (input.op === "local") {
    print(JSON.stringify(localSelection(a[0], a[1], a[2], a[3], a[4])));
    return;
  }
  if (input.op === "remote") {
    print(JSON.stringify(remoteSelection(a[0], a[1], a[2], a[3], a[4], a[5], a[6])));
    return;
  }
  if (input.op === "endpoint") {
    print(JSON.stringify(bandEndpoint(a[0], a[1], a[2], a[3], a[4])));
    return;
  }
  if (input.op === "scroll") {
    print(JSON.stringify(bandScrollTarget(a[0], a[1], a[2], a[3])));
    return;
  }
  if (input.op === "match") {
    print(JSON.stringify(bandRowsMatch(a[0], a[1])));
    return;
  }
  input.grid.hit = (i: number) => input.hits[i];
  print(
    JSON.stringify(
      bandSelection(
        input.grid,
        input.start,
        input.end,
        input.initial,
        input.ctrl,
        input.shift,
      ),
    ),
  );
}
