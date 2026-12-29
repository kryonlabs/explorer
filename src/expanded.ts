import {
  closeDirectory,
  openDirectory,
  refreshDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import { directoryEntries, joinPath } from "./model";
import type { Entry } from "./model";
import type { Tab } from "./store";

export type Branch = { directory: Directory; id?: string; hidden: boolean };

export function closeBranches(tab: Tab): void {
  const branches = tab.branches ?? [];
  for (let i = 0; i < branches.length; i++) closeDirectory(branches[i].directory);
  tab.branches = [];
}

export function tickBranches(tab: Tab, time: number): boolean {
  const branches = tab.branches ?? [];
  let changed = false;
  for (let i = 0; i < branches.length; i++) {
    if (tickDirectory(branches[i].directory, time)) changed = true;
  }
  return changed;
}

export function refreshBranches(tab: Tab, watch: boolean): void {
  const branches = tab.branches ?? [];
  for (let i = 0; i < branches.length; i++) {
    const branch = branches[i];
    if (branch.hidden === tab.showHidden) refreshDirectory(branch.directory);
    else {
      closeDirectory(branch.directory);
      branch.directory = openDirectory(branch.directory.path, {
        hidden: tab.showHidden,
        watch
      });
      branch.hidden = tab.showHidden;
    }
  }
}

// Sort siblings independently. Only retain watches reachable from a visible parent.
function appendRows(
  tab: Tab,
  rows: Entry[],
  entries: Entry[],
  parent: string,
  depth: number,
  byPath: Record<string, Branch>,
  kept: Branch[]
): void {
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    rows.push(entry);
    if (depth > 0) {
      entry.depth = depth;
      entry.path = joinPath(parent, entry.name);
    }
    if (entry.kind !== "dir" || entry.link) continue;
    const path = joinPath(parent, entry.name);
    const branch = byPath[path];
    if (!branch || branch.id !== entry.id || branch.directory.error) continue;
    kept.push(branch);
    entry.expanded = true;
    const children = directoryEntries(
      branch.directory,
      false,
      tab.sortMode,
      tab.sortReverse,
      tab.showHidden
    );
    appendRows(tab, rows, children, path, depth + 1, byPath, kept);
  }
}
export function expandedRows(tab: Tab, entries: Entry[]): Entry[] {
  const branches = tab.branches ?? [];
  if (!branches.length) return entries;
  const byPath: Record<string, Branch> = {};
  for (let i = 0; i < branches.length; i++)
    byPath[branches[i].directory.path] = branches[i];
  const rows: Entry[] = [];
  const kept: Branch[] = [];
  appendRows(tab, rows, entries, tab.cwd, 0, byPath, kept);
  if (kept.length !== branches.length) {
    for (let i = 0; i < branches.length; i++)
      if (kept.indexOf(branches[i]) < 0) closeDirectory(branches[i].directory);
  }
  tab.branches = kept;
  return rows;
}
