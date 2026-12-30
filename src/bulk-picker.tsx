import { signal } from "ziran";
import type { Element } from "ziran";
import {
  openDirectory,
  closeDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import { pickerView } from "./bulk.c";
import { currentTab, homeDirectory, resolvePath, isTrashPath } from "./store";
import { joinPath, parentPath, directoryEntries, matchPattern } from "./model";
import type { Entry } from "./model";

const listing = signal<Directory | undefined>(undefined);
const revision = signal(0);
function refresh(): void {
  revision.value++;
}
const state = {
  picker: true,
  location: "",
  pattern: "*",
  problem: "",
  hidden: false,
  page: 0,
  chosen: [] as Entry[],
  existing: [] as string[],
  visible: [] as Entry[],
  path: "",
  loading: false,
  error: ""
};
function entries(dir: Directory): Entry[] {
  return directoryEntries(dir, false, undefined, false, state.hidden).map((item) => ({
    ...item,
    path: joinPath(dir.path, item.name)
  }));
}
function browse(path: string): void {
  if (path.charAt(0) !== "/" || isTrashPath(path)) {
    state.problem = "Choose a local folder outside Trash";
    return;
  }
  const next = openDirectory(path, {
    hidden: state.hidden,
    sort: "name",
    watch: false
  });
  if (next.error) {
    state.problem = next.error;
    if (!listing.value) listing.value = next;
    else closeDirectory(next);
    return;
  }
  if (listing.value) closeDirectory(listing.value);
  state.visible = entries(next);
  listing.value = next;
  state.location = path;
  state.page = 0;
  state.problem = "";
}
export function chooseFiles(paths: string[]): void {
  const tab = currentTab();
  state.existing = paths;
  state.pattern = "*";
  state.chosen = [];
  state.hidden = tab.showHidden;
  browse(tab.cwd.charAt(0) === "/" ? tab.cwd : homeDirectory);
}
export function tickPicker(time: number): boolean {
  const dir = listing.value;
  if (!dir || !dir.loading) return false;
  const changed = tickDirectory(dir, time);
  if (dir.error) state.problem = dir.error;
  if (changed) {
    state.visible = entries(dir);
    listing.value = { ...dir };
  }
  return changed;
}
export function pickingFiles(): boolean {
  return !!listing.value;
}
export function closePicker(): void {
  if (listing.value) closeDirectory(listing.value);
  listing.value = undefined;
  state.chosen = [];
  state.existing = [];
  state.visible = [];
}
export function BulkPicker(props: { add: (items: Entry[]) => void }): Element {
  const dir = listing.value;
  if (!dir) return <div />;
  revision.value;
  state.path = dir.path;
  state.loading = !!dir.loading;
  state.error = dir.error;
  function effect(op: string, arg: any): void {
    if (op === "close") closePicker();
    else if (op === "accept") {
      closePicker();
      props.add(arg);
    } else if (op === "go") browse(resolvePath(state.path, state.location));
    else if (op === "browse") browse(arg);
    else if (op === "hidden") {
      state.hidden = !state.hidden;
      browse(state.path);
    }
    refresh();
  }
  return pickerView({
    state,
    effect,
    refresh,
    open: pickingFiles,
    parentPath,
    isTrashPath,
    matchPattern
  });
}
