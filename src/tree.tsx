import { emblemText, treeMark } from "./marks";
import { symbolicSidebar, treeEmblems, treeLines, treeSize } from "./preferences";
import { sidebarPicture } from "./sidebar-icon.c";
import { placeIcon } from "./places";
import { bounds, focus, signal } from "ziran";
import type { Element } from "ziran";
import {
  openDirectory,
  closeDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import {
  hiddenNames,
  isHidden,
  baseName,
  joinPath,
  parentPath,
  directoryEntries
} from "./model";
import { currentTab, navigateTracked, openTreeMenu, sidebarVisible } from "./store";
import { middleOpen, treeVisible } from "./navigation";

type Branch = {
  id?: string;
  path: string;
  depth: number;
  expanded: boolean;
  error: string;
  last: boolean;
};
export const branches = signal<Branch[]>([]);
let visible: Directory[] = [];
let previous = "";
let hidden = false;
let following = "";

function ancestor(path: string, cwd: string): boolean {
  return path !== cwd && cwd.indexOf(path === "/" ? "/" : path + "/") === 0;
}

function appendBranch(
  path: string,
  depth: number,
  rows: Branch[],
  old: Record<string, Directory>,
  toggle: string,
  id?: string
): void {
  const cached = old[path];
  const open =
    path === toggle ? !cached || !!cached.error : !!cached || ancestor(path, following);
  const row = { id, path, depth, expanded: false, error: "", last: true };
  rows.push(row);
  if (!open) return;
  const directory =
    cached && path !== toggle
      ? cached
      : openDirectory(path, { hidden: true, watch: true });
  visible.push(directory);
  row.error = directory.error;
  if (row.error) return;
  row.expanded = true;
  const children = directoryEntries(directory, false, "name");
  const names = hidden ? undefined : hiddenNames(path);
  let sibling = -1;
  for (let i = 0; i < children.length; i++) {
    const item = children[i];
    if (item.kind !== "dir" || item.link) continue;
    const child = joinPath(path, item.name);
    if (
      !hidden &&
      isHidden(item.name, false, names) &&
      child !== previous &&
      !ancestor(child, previous)
    )
      continue;
    if (sibling >= 0) rows[sibling].last = false;
    sibling = rows.length;
    appendBranch(child, depth + 1, rows, old, toggle, item.id);
  }
}

function rebuild(toggle: string): void {
  const old: Record<string, Directory> = {};
  const before = visible;
  for (let i = 0; i < before.length; i++) old[before[i].path] = before[i];
  visible = [];
  const rows: Branch[] = [];
  appendBranch("/", 0, rows, old, toggle);
  for (let i = 0; i < before.length; i++)
    if (visible.indexOf(before[i]) < 0) closeDirectory(before[i]);
  branches.value = rows;
  for (let i = 0; i < visible.length; i++) if (visible[i].loading) return;
  following = "";
}

function expand(index: number): void {
  following = "";
  rebuild(branches.value[index].path);
}

export function tickTree(time: number): boolean {
  if (!treeVisible.value || !sidebarVisible.value) {
    if (!branches.value.length) return false;
    for (let i = 0; i < visible.length; i++) closeDirectory(visible[i]);
    visible = [];
    branches.value = [];
    previous = "";
    following = "";
    return true;
  }
  const tab = currentTab();
  let changed =
    !branches.value.length || tab.cwd !== previous || hidden !== tab.showHidden;
  if (changed) {
    previous = tab.cwd;
    hidden = tab.showHidden;
    following = previous;
  }
  for (let i = 0; i < visible.length; i++)
    if (tickDirectory(visible[i], time)) changed = true;
  if (changed) rebuild("");
  return changed;
}

export function DirectoryTree(): Element {
  const rows: Element[] = [];
  const continuing: boolean[] = [];
  for (let i = 0; i < branches.value.length; i++) {
    const index = i;
    const branch = branches.value[i];
    const name =
      branch.path === "/" ? "drive-harddisk" : placeIcon(branch.path) || "folder";
    const label = branch.path === "/" ? "File System" : baseName(branch.path);
    const bits = treeEmblems.value ? treeMark(branch.path, branch.id) : 0;
    const lines: Element[] = [];
    if (treeLines.value) {
      for (let level = 1; level < branch.depth; level++)
        lines.push(
          <span style="width:14px;flex-shrink:0;text-align:center" aria-hidden="true">
            {continuing[level] ? "│" : ""}
          </span>
        );
      continuing[branch.depth] = !branch.last;
      if (branch.depth)
        lines.push(
          <span aria-hidden="true" style="width:14px;flex-shrink:0;text-align:right">
            {branch.last ? "└─" : "├─"}
          </span>
        );
    }
    rows.push(
      <div className="explorer-tree-row" key={branch.path}>
        {lines}
        <button
          className="explorer-tree-toggle"
          aria-label={(branch.expanded ? "Collapse " : "Expand ") + branch.path}
          style={"margin-left:" + (treeLines.value ? 0 : branch.depth * 14) + "px"}
          onClick={() => expand(index)}
        >
          {branch.expanded ? "−" : "+"}
        </button>
        <button
          id={"explorer-tree-" + branch.path}
          className={
            "explorer-place" + (currentTab().cwd === branch.path ? " active" : "")
          }
          role="treeitem"
          aria-label={label + emblemText(bits, true)}
          aria-level={branch.depth + 1}
          aria-expanded={branch.expanded}
          aria-selected={currentTab().cwd === branch.path}
          onContextMenu={(event) => {
            openTreeMenu(event.clientX, event.clientY, branch.path);
            return true;
          }}
          pointerMiddle={true}
          onPointerDown={(event) => {
            if (event.button === 1) middleOpen(branch.path);
            return true;
          }}
          onPointerUp={(event) => {
            if (event.button === 0) navigateTracked(branch.path);
            return true;
          }}
          onClick={(event) => {
            if (event.detail === 0) navigateTracked(branch.path);
            return true;
          }}
          onKeyDown={(event) => {
            if (
              event.key === "ContextMenu" ||
              (!event.ctrlKey && !event.altKey && event.shiftKey && event.key === "F10")
            ) {
              const row = bounds("explorer-tree-" + branch.path);
              if (row) openTreeMenu(row.x + 24, row.y + row.height, branch.path);
              return true;
            }
            if (event.key === "Enter" || event.key === " ") {
              navigateTracked(branch.path);
              return true;
            }
            if (event.key === "ArrowRight") {
              if (!branch.expanded) {
                expand(index);
              } else if (
                index + 1 < branches.value.length &&
                branches.value[index + 1].depth > branch.depth
              ) {
                focus("explorer-tree-" + branches.value[index + 1].path);
              }
              return true;
            }
            if (event.key === "ArrowLeft") {
              if (branch.expanded) {
                expand(index);
              } else {
                focus("explorer-tree-" + parentPath(branch.path));
              }
              return true;
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              const to = index + (event.key === "ArrowDown" ? 1 : -1);
              if (to >= 0 && to < branches.value.length) {
                focus("explorer-tree-" + branches.value[to].path);
              }
              return true;
            }
            return false;
          }}
        >
          {sidebarPicture(name, treeSize.value, symbolicSidebar.value)}
          <span>
            {emblemText(bits, false)}
            {label}
          </span>
        </button>
        <span className="explorer-tree-error" role="status" when={branch.error !== ""}>
          {branch.error}
        </span>
      </div>
    );
  }
  return (
    <div role="tree" aria-label="Folders" className="explorer-tree">
      {rows}
    </div>
  );
}
