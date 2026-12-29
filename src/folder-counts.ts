import { filesystem } from "ziran/namespace/filesystem";
import { entryPath, serverPath } from "./store";
import type { Tab } from "./store";

type Count = {
  revision: string;
  total: number;
  label: string;
  cursor: number;
  done: boolean;
};
const visible: Record<string, Count>[] = [{}, {}];

const active = ["", ""];
const populated = [false, false];

function cancel(row: Count): void {
  if (row.cursor) filesystem({ action: "close", handle: row.cursor });
  row.cursor = 0;
}

export function clearCounts(pane: number): void {
  if (!populated[pane]) return;
  if (active[pane]) cancel(visible[pane][active[pane]]);
  active[pane] = "";
  populated[pane] = false;
  visible[pane] = {};
}

export function folderLabel(pane: number, path: string, revision: string): string {
  const row = visible[pane][path];
  return row && row.revision === revision ? row.label : "";
}

// One page per pane and frame. Keep only rows in the viewport, including
// the cursor for a partially counted folder while it remains visible.
export function tickCounts(
  pane: number,
  tab: Tab,
  first: number,
  end: number,
  local = true,
  server = false
): boolean {
  const old = visible[pane];
  const rows: Record<string, Count> = {};
  let pending = "";
  let started = "";
  for (let i = first; i < end; i++) {
    const entry = tab.entries[i];
    if (entry.kind !== "dir" || entry.link) continue;
    const path = entryPath(tab, entry);
    if (!(serverPath(path) ? server : local)) continue;
    const revision =
      entry.revision === undefined ? "" + entry.modified : entry.revision;
    const last = old[path];
    const row =
      last && last.revision === revision
        ? last
        : { revision, total: 0, label: "", cursor: 0, done: false };
    rows[path] = row;
    if (row.cursor) started = path;
    if (!row.done && !pending) pending = path;
  }
  if (active[pane] && !started) cancel(old[active[pane]]);
  active[pane] = "";
  populated[pane] = true;
  visible[pane] = rows;
  const path = started || pending;
  if (!path) return false;
  const row = rows[path];
  const page = row.cursor
    ? filesystem({ action: "next", handle: row.cursor })
    : filesystem({ action: "list", path });
  if (!page.ok) {
    cancel(row);
    row.done = true;
    return false;
  }
  row.total += page.entries?.length || 0;
  row.cursor = page.cursor || 0;
  if (row.cursor) {
    active[pane] = path;
    return false;
  }
  row.done = true;
  row.label = row.total + (row.total === 1 ? " item" : " items");
  return true;
}
