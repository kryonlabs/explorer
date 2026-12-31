import { parseJson, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import { env } from "ziran/process/command";
import { currentTab, entryPath, targets } from "./store";
import { focusFiles } from "./navigation";
import type { Entry } from "./model";
import * as core from "./marks.c";
type Draft = ReturnType<typeof core.beginMarks>;
type Mark = ReturnType<typeof core.lookupMark>;
type Marks = ReturnType<typeof core.decodeMarks>;
import "./marks.css";

const root = filesystem({ action: "stat", path: "/" });
const scope = JSON.stringify([
  env("ZX_NAMESPACE_ROOT"),
  root.ok && root.entry ? root.entry.id : ""
]);
function readMarks(): Marks {
  const parsed = parseJson(readData("explorer", "marks", "[]"));
  return core.decodeMarks(parsed.ok ? parsed.value : []);
}
const marks = signal(readMarks());
export const shortcutEmblems = signal(true);
export const marksOpen = signal(false);
export const markStyle = core.markStyle;
export const emblemText = core.emblemText;
export function fileMark(entry: Entry, path: string): Mark {
  return core.lookupMark(marks.value.index, scope, entry.id, path);
}
export function treeMark(path: string, id?: string): number {
  const key = path === "/" && root.ok && root.entry ? root.entry.id : id;
  return core.lookupMark(marks.value.index, scope, key, path).emblems;
}
let checkedMarks: Marks | undefined;
let checkedBookmarks: string[] = [];
const cache = { cursor: 0, time: -10000, paths: [] as string[] };
let badges: Record<string, number> = {};
export function shortcutBadge(path: string): string {
  return shortcutEmblems.value ? emblemText(badges[path] || 0, false) : "";
}
export function refreshBadges(
  time: number,
  places: { path: string }[],
  bookmarks: string[]
): boolean {
  if (!shortcutEmblems.value) return false;
  const restart = checkedMarks !== marks.value || checkedBookmarks !== bookmarks;
  checkedMarks = marks.value;
  checkedBookmarks = bookmarks;
  const paths = core.badgeBatch(
    cache,
    time,
    restart,
    marks.value.hasBadges,
    places,
    bookmarks
  );
  if (!cache.paths.length) {
    if (!Object.keys(badges).length) return false;
    badges = {};
    return true;
  }
  let changed = false;
  for (const path of paths) {
    const result = filesystem({ action: "stat", path });
    const bits =
      result.ok && result.entry
        ? core.lookupMark(marks.value.index, scope, result.entry.id, path).emblems
        : 0;
    if ((badges[path] || 0) !== bits) {
      badges[path] = bits;
      changed = true;
    }
  }
  return changed;
}
const draft = signal<Draft | undefined>(undefined);
export function openMarks(explicit?: Entry[]): void {
  const tab = currentTab();
  const items = explicit || targets();
  if (!items.length) return;
  marks.value = readMarks();
  draft.value = core.beginMarks(
    marks.value.index,
    scope,
    items,
    items.map((item: Entry) => entryPath(tab, item))
  );
  marksOpen.value = true;
}
function closeMarks(): void {
  draft.value = undefined;
  marksOpen.value = false;
  focusFiles();
}
function apply(): void {
  if (!draft.value) return;
  const rows = core.mergeMarks(readMarks(), draft.value);
  if (!rows) return;
  writeData("explorer", "marks", JSON.stringify(rows));
  marks.value = core.decodeMarks(rows);
  closeMarks();
}
function refresh(): void {
  if (draft.value) draft.value = { ...draft.value };
}
export function MarksDialog(): Element | null {
  if (!marksOpen.value || !draft.value) return null;
  return core.marksView({
    draft: draft.value,
    refresh,
    apply,
    close: closeMarks,
    open: () => marksOpen.value
  });
}
