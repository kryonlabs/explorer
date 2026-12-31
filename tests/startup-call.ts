import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fileEntry, isHidden, joinPath, lastOf, toLower } from "../src/model";
import { serverAddress } from "../src/locations.c";
import { bulkArguments, decodeName } from "../src/startup-host.c";
import { fixture } from "./startup-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const result = fixture(
    {
      bulkArguments,
      bulkSignal: () => ({ value: false }),
      fileEntry,
      isHidden,
      joinPath,
      lastOf,
      toLower,
      serverAddress,
      decodeName,
      startLocalTabs: () => input.embedded,
      argv: () => {
        if (input.embedded)
          throw new Error("Embedded tabs must take precedence over argv");
        return input.args;
      },
      currentTab: () => input.tab,
      virtualName: () => false,
      preferTabs: { value: false },
      startSplit: { value: false },
      error: { value: "" },
      dialog: { value: { kind: "" } },
      deviceBusy: { value: false },
      networkRevision: { value: 0 },
      mountedParents: {},
      reload: () => effects.push(["reload"]),
      enterLocation: (path: string, destination: string) =>
        effects.push(["enterLocation", path, destination]),
      openBulkRenamer: (items: unknown[]) => effects.push(["openBulkRenamer", items])
    },
    input
  );
  print(JSON.stringify({ ...result, effects }));
}
