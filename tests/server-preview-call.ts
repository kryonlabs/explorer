import { parseJson, print } from "ziran";
import { argv } from "ziran/process/command";
import { entryType, isTextEntry, showThumbnail, thumbnails, thumbnailLimit } from "../src/model";
import { serverEntry } from "../src/network-entry.c";
import { fixture } from "./server-preview-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const items = input.items;
  if (input.state) {
    input.state.selected = items[input.state.selected];
    input.state.fetching = items[input.state.fetching];
    for (const tile of input.state.tiles) tile.item = items[tile.item];
  }
  input.arg = input.op === "tickServerItems"
    ? input.arg.map((id: number) => items[id])
    : items[input.arg];
  thumbnails.value = input.thumbnails;
  thumbnailLimit.value = input.limit;
  const calls: unknown[] = [];
  function call(name: string, args: unknown) {
    const index = calls.length;
    calls.push({ name, args });
    return input.responses[index] || { ok: false };
  }
  const output = fixture({
    revision: input.revision, entryType, isTextEntry, showThumbnail, serverEntry,
    desktopNetwork: (args: unknown) => call("desktopNetwork", args),
    desktopRequest: (args: unknown) => call("desktopRequest", args)
  }, input) as any;
  const state = output.state;
  state.selected = items.indexOf(state.selected);
  state.fetching = items.indexOf(state.fetching);
  for (const tile of state.tiles) tile.item = items.indexOf(tile.item);
  print(JSON.stringify({ state, calls, result: output.result }));
}
