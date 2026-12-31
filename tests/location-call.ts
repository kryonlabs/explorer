import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { isHidden } from "../src/model";
import { completionRequest, matchNames, serverMatches, browseMatches } from "../src/completion.c";
import { fixture } from "./location-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const state = fixture({
    ...input.signals,
    completionRequest, matchNames, serverMatches, browseMatches, isHidden,
    mountedParents: input.parents,
    currentTab: () => input.tab,
    networkListing: (path: string) => input.listings[path],
    resolvePath: (base: string, path: string) => input.paths[path],
    directory_open: (path: string) => input.directories[path],
    hiddenNames: (path: string) => input.hidden[path],
    directory_tick: () => false,
    directory_close: () => {},
    visitMounted: (uri: string, name: string, parent: string) => effects.push(["./store", "visitMounted", uri, name, parent]),
    navigateTracked: (uri: string) => effects.push(["./store", "navigateTracked", uri]),
    openPath: (path: string) => effects.push(["./store", "openPath", path]),
    openLocation: (item: unknown) => effects.push(["./network-core.c", "openLocation", item]),
    enterLocation: (uri: string) => effects.push(["./devices", "enterLocation", uri]),
    focus: (id: string, caret: number) => effects.push(["ziran", "focus", id, caret]),
    focusFiles: () => effects.push(["./navigation", "focusFiles"])
  }, input);
  print(JSON.stringify({ state, effects, signals: input.signals }));
}
