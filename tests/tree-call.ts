import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { baseName, parentPath, joinPath, isHidden } from "../src/model";
import { emblemText } from "../src/marks.c";
import { fixture } from "./tree-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const output = fixture({
    ...input.signals,
    preferenceValue: (key: string): any => (input.signals as any)[key],
    boxes: input.boxes,
    baseName, parentPath, joinPath, isHidden, emblemText,
    directoryEntries: (dir: any) => dir.entries,
    currentTab: () => input.tab,
    directory_open: (path: string) => input.directories[path],
    directory_close: (dir: any) => effects.push(["close", dir.path]),
    directory_tick: (dir: any) => {
      const next = input.directories[dir.path];
      if (!next || JSON.stringify(next.entries) === JSON.stringify(dir.entries)) return false;
      dir.entries = next.entries;
      dir.loading = false;
      return true;
    },
    hiddenNames: (path: string) => input.hidden[path],
    treeMark: (path: string) => input.marks[path],
    sidebarPlaceIcon: (path: string) => input.icons[path],
    themePicture: (name: string, size: number, symbolic: boolean) => ({ name, size, symbolic }),
    sidebarPicture: (name: string, size: number, symbolic: boolean) => ({ name, size, symbolic }),
    middleOpen: (path: string) => effects.push(["middle", path]),
    navigateTracked: (path: string) => effects.push(["navigate", path]),
    openTreeMenu: (x: number, y: number, path: string) => effects.push(["menu", x, y, path]),
    focus: (id: string) => effects.push(["focus", id])
  }, input);
  print(JSON.stringify({ output, effects }));
}
