import { bulkArguments } from "../src/startup-host.c";
import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import * as paths from "../src/locations.c";

export function main(): void {
  const [name, a, b] = parseJson(argv()[1]).value as any;
  let value: unknown;
  switch (name) {
    case "bulkArguments": value = bulkArguments(a); break;
    case "encodeSegment": value = paths.encodeSegment(a); break;
    case "localFilePath": value = paths.localFilePath(a); break;
    case "serverAddress": value = paths.serverAddress(a); break;
    case "mountedTrail": value = paths.mountedTrail(a, b); break;
    case "bookmarkAddress": value = paths.bookmarkAddress(a); break;
    case "gtkBookmarks": value = paths.gtkBookmarks(a); break;
    case "userFolders": value = paths.userFolders(a, b); break;
    default: throw new Error("Unknown location operation");
  }
  print(JSON.stringify(value));
}
