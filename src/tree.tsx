import { focus, signal } from "ziran";
import type { Element } from "ziran";
import { baseName, joinPath, listDir, parentPath } from "./model";
import { currentTab, navigateTracked } from "./store";

type Branch = { path: string; depth: number; expanded: boolean; error: string };
const branches = signal<Branch[]>([
  { path: "/", depth: 0, expanded: false, error: "" }
]);

function expand(index: number): void {
  const branch = branches.value[index];
  const result = branch.expanded
    ? undefined
    : listDir(branch.path, currentTab().showHidden);
  const next: Branch[] = [];
  for (let i = 0; i < branches.value.length; i++) {
    const item = branches.value[i];
    if (
      i > index &&
      branch.expanded &&
      item.path.indexOf(branch.path === "/" ? "/" : branch.path + "/") === 0
    ) {
      continue;
    }
    next.push(
      i === index
        ? {
            path: branch.path,
            depth: branch.depth,
            expanded: result !== undefined && result.ok,
            error: result !== undefined && !result.ok ? result.error : ""
          }
        : item
    );
    if (i === index && result !== undefined && result.ok) {
      for (let j = 0; j < result.entries.length; j++) {
        const entry = result.entries[j];
        if (entry.kind === "dir") {
          next.push({
            path: joinPath(branch.path, entry.name),
            depth: branch.depth + 1,
            expanded: false,
            error: ""
          });
        }
      }
    }
  }
  branches.value = next;
}

export function DirectoryTree(): Element {
  const rows: Element[] = [];
  for (let i = 0; i < branches.value.length; i++) {
    const index = i;
    const branch = branches.value[i];
    rows.push(
      <div className="explorer-tree-row" key={branch.path}>
        <button
          className="explorer-tree-toggle"
          aria-label={(branch.expanded ? "Collapse " : "Expand ") + branch.path}
          style={"margin-left:" + branch.depth * 14 + "px"}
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
          aria-level={branch.depth + 1}
          aria-expanded={branch.expanded}
          aria-selected={currentTab().cwd === branch.path}
          onClick={() => navigateTracked(branch.path)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              navigateTracked(branch.path);
              return true;
            }
            if (event.key === "ArrowRight") {
              if (!branch.expanded) {
                expand(index);
              } else if (index + 1 < branches.value.length) {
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
          {branch.path === "/" ? "File System" : baseName(branch.path)}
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
