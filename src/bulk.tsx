import { BulkPicker, chooseFiles, pickingFiles, closePicker } from "./bulk-picker";
import { readFiles } from "ziran/clipboard/clipboard";
import { filesystem } from "ziran/namespace/filesystem";
import { zoneDate } from "ziran/lua/os";
import { signal, readData, writeData } from "ziran";
import type { Element, KeyEvent } from "ziran";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import {
  currentTab,
  entryPath,
  isTrash,
  submitRenameNames,
  targets,
  mountedParents,
  networkRevision,
  openPrompt,
  error
} from "./store";
import {
  networkListing,
  networkRows,
  selectedLocations,
  remoteName,
  submitServerRenames,
  serverRenamePath
} from "./network";
import { serverEntry } from "./server-preview";
import { joinPath, parentPath, fileEntry, baseName, sortedEntries } from "./model";
import type { Entry } from "./model";
import { activePane, focusFiles } from "./navigation";
import { letterStart, bulkName, renameRule, ruleProblem } from "./rename";
import type { RenameRule } from "./rename";

export const bulkOpen = signal(false);
const modes = ["Number", "Case", "Insert", "Remove", "Replace", "Pattern", "Date"];
let drafts: Record<string, RenameRule> = {};
const rule = signal(renameRule("Number"));
const problem = signal("");
const page = signal(0);
const pageSize = 5;
const marked = signal<string[]>([]);
function toggleMarked(path: string): void {
  marked.value =
    marked.value.indexOf(path) < 0
      ? marked.value.concat([path])
      : marked.value.filter((item) => item !== path);
}
function excludeMarked(): void {
  const excluded: Record<string, boolean> = {};
  for (const path of marked.value) excluded[path] = true;
  items = items.filter((_, index) => !excluded[paths[index]]);
  paths = paths.filter((path) => !excluded[path]);
  marked.value = [];
  page.value = Math.max(
    0,
    Math.min(page.value, Math.floor((items.length - 1) / pageSize))
  );
  change({ ...rule.value });
}
export function bulkKey(event: KeyEvent): boolean {
  if (
    serverBatch ||
    pickingFiles() ||
    event.altKey ||
    event.shiftKey ||
    !event.ctrlKey ||
    event.key.toLowerCase() !== "o"
  )
    return false;
  chooseFiles(paths);
  return true;
}
let openedAt = 0;
let initialFocus = false;
let items: Entry[] = [];
let paths: string[] = [];

let serverBatch = false;
let listingRevision = 0;
export function renameSelected(forceBulk = false): void {
  const tab = currentTab();
  if (!mountedParents[tab.cwd]) {
    if (forceBulk || targets().length > 1) openBulkRenamer();
    else openPrompt("rename", "");
    return;
  }
  const rows = networkRows(activePane.value, tab, networkListing(tab.cwd));
  const selection = selectedLocations(tab, rows);
  if (!selection.length) error.value = "Select server items to rename";
  else if (!forceBulk && selection.length === 1) remoteName(selection[0]);
  else
    openBulkRenamer(
      selection.map((item) => ({ ...serverEntry(item), path: item.uri })),
      true
    );
}

export function openBulkRenamer(initial?: Entry[], server = false): void {
  if (isTrash() || bulkOpen.value) return;
  const tab = currentTab();
  serverBatch = server;
  listingRevision = networkRevision.value;
  items = initial === undefined ? targets() : initial.slice();
  initialFocus = items.length > 0;
  openedAt = Math.floor(Date.now() / 1000);
  paths = items.map((item) => entryPath(tab, item));
  const mode = readData("explorer", "last-renamer", "Number");
  rule.value = renameRule(modes.indexOf(mode) >= 0 ? mode : "Number");
  problem.value = "";
  page.value = 0;
  marked.value = [];
  bulkOpen.value = true;
  if (!items.length) chooseFiles(paths);
}
function close(): void {
  closePicker();
  marked.value = [];
  bulkOpen.value = false;
  serverBatch = false;
  drafts = {};
  items = [];
  paths = [];
  focusFiles();
}
function change(next: RenameRule): void {
  initialFocus = false;
  rule.value = next;
  problem.value = "";
}
function switchRule(mode: string): void {
  const current = rule.value;
  if (mode === current.mode) return;
  drafts[current.mode] = current;
  const next = drafts[mode] || renameRule(mode);
  change({ ...next, part: current.part });
}
function sortBatch(reverse: boolean): void {
  // Keep absolute paths even when two folders contain the same filename.
  const entries = items.map((item, i) => ({ ...item, path: paths[i] }));
  items = sortedEntries(entries, "name", reverse);
  paths = items.map((item) => entryPath(currentTab(), item));
  page.value = 0;
  change({ ...rule.value });
}
function clearBatch(): void {
  items = [];
  paths = [];
  marked.value = [];
  page.value = 0;
  change({ ...rule.value });
}
function editBatch(index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= items.length) return;
  if (delta === 0) {
    if (marked.value.indexOf(paths[index]) >= 0) toggleMarked(paths[index]);
    items.splice(index, 1);
    paths.splice(index, 1);
  } else {
    const item = items[index];
    const path = paths[index];
    items[index] = items[target];
    paths[index] = paths[target];
    items[target] = item;
    paths[target] = path;
  }
  page.value = Math.max(0, Math.floor(Math.min(target, items.length - 1) / pageSize));
  change({ ...rule.value });
}
function addCopiedFiles(): void {
  const data = readFiles();
  if (!data.ok) {
    problem.value = data.message;
    return;
  }
  if (data.action === "cut") {
    problem.value = "Copy files before adding them to the batch";
    return;
  }
  addBatchPaths(data.paths);
}
export function addBatchPaths(incoming: string[]): void {
  if (!bulkOpen.value || pickingFiles()) return;
  if (serverBatch) {
    problem.value = "Select items in the mounted folder before starting Bulk Rename";
    return;
  }
  const added: Entry[] = [];
  const sources: string[] = [];
  for (const path of incoming) {
    if (paths.indexOf(path) >= 0 || sources.indexOf(path) >= 0) continue;
    if (path === "/" || path.charAt(0) !== "/") {
      problem.value = "Choose local files or folders";
      return;
    }
    const result = filesystem({ action: "stat", path });
    if (!result.ok || !result.entry) {
      problem.value = result.ok ? "File unavailable" : result.message;
      return;
    }
    const entry = fileEntry(result.entry);
    entry.name = baseName(path);
    entry.path = path;
    added.push(entry);
    sources.push(path);
  }
  if (!added.length) {
    problem.value = "These files are already in the batch";
    return;
  }
  addItems(added);
}
function addItems(added: Entry[]): void {
  const sources = added.map((item) => entryPath(currentTab(), item));
  page.value = Math.floor(items.length / pageSize);
  items = items.concat(added);
  paths = paths.concat(sources);
  change({ ...rule.value });
}
function choices(
  labels: string[],
  selected: string,
  select: (label: string) => void
): Element {
  const buttons: Element[] = [];
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    buttons.push(
      <button aria-pressed={label === selected} onClick={() => select(label)}>
        {(selected === label ? "✓ " : "") + label}
      </button>
    );
  }
  return (
    <div className="explorer-dialog-actions" style="flex-wrap:wrap">
      {buttons}
    </div>
  );
}
function controls(r: RenameRule): Element {
  if (r.mode === "Case")
    return choices(
      ["Uppercase", "Lowercase", "Capitalize", "Title case"],
      r.option,
      (option) => change({ ...r, option })
    );
  const number = r.mode === "Number";
  const textLabel =
    r.option === "Text first" || r.option === "Text last" ? "Text" : "Separator";
  const pattern = r.mode === "Pattern";
  const first = number
    ? "Start at · number or letter (a–z, A–Z)"
    : pattern
      ? "Pattern · {n} name · {N} upper · {l} lower · {#} number · {e} extension"
      : r.mode === "Replace"
        ? r.regex
          ? "Find regular expression"
          : "Find text"
        : r.fromEnd
          ? "Position from end (0 is the end)"
          : "Position (0 is the start)";
  const second =
    r.mode === "Date"
      ? "Format · %F date · %a weekday · %B month · %H%M%S time"
      : number
        ? "Minimum digits"
        : r.mode === "Replace"
          ? r.regex
            ? "Replace all with · $1, $2 for captured groups"
            : "Replace all with"
          : r.mode === "Remove"
            ? r.until === "end"
              ? "End position from end (0 is the end)"
              : r.until === "start"
                ? "End position from start (exclusive)"
                : "Characters to remove"
            : "Text to insert";
  return (
    <div>
      <p className="explorer-modal-line">{first}</p>
      <input
        id="explorer-bulk-first"
        aria-label={first}
        value={r.first}
        onInput={(first) => change({ ...rule.value, first })}
      />
      <div when={!pattern && !(number && letterStart(r.first))}>
        <p className="explorer-modal-line">{second}</p>
        <input
          id="explorer-bulk-second"
          aria-label={second}
          value={r.second}
          onInput={(second) => change({ ...rule.value, second })}
        />
      </div>
      {r.mode === "Date"
        ? choices(["Modified", "Created", "Accessed", "Current"], r.option, (option) =>
            change({ ...r, option })
          )
        : null}
      <div
        className="explorer-dialog-actions"
        when={r.mode === "Date" || r.mode === "Insert" || r.mode === "Remove"}
      >
        <button
          aria-pressed={!!r.fromEnd}
          onClick={() => change({ ...r, fromEnd: !r.fromEnd })}
        >
          {r.fromEnd ? "✓ " : ""}
          {r.until ? "Start from end" : "Count from end"}
        </button>
        <button
          when={r.mode === "Remove"}
          title="Choose a count or an end position for the removal"
          onClick={() =>
            change({
              ...r,
              until: !r.until ? "start" : r.until === "start" ? "end" : undefined
            })
          }
        >
          {r.until === "start"
            ? "To position from start"
            : r.until === "end"
              ? "To position from end"
              : "By character count"}
        </button>
        <button
          when={r.mode === "Insert"}
          aria-pressed={!!r.overwrite}
          onClick={() => change({ ...r, overwrite: !r.overwrite })}
        >
          {r.overwrite ? "✓ " : ""}Overwrite
        </button>
      </div>
      <div when={r.mode === "Replace"} className="explorer-dialog-actions">
        <button
          aria-pressed={!!r.regex}
          onClick={() => change({ ...r, regex: !r.regex })}
        >
          {r.regex ? "✓ " : ""}Regular expression
        </button>
        <button
          aria-pressed={!!r.ignoreCase}
          onClick={() => change({ ...r, ignoreCase: !r.ignoreCase })}
        >
          {r.ignoreCase ? "✓ " : ""}Ignore case
        </button>
      </div>
      <div when={number}>
        <div when={r.option !== "Only"}>
          <p className="explorer-modal-line">{textLabel}</p>
          <input
            id="explorer-bulk-separator"
            aria-label={textLabel}
            value={r.separator || ""}
            onInput={(separator) => change({ ...rule.value, separator })}
          />
        </div>
        {choices(
          ["Prefix", "Suffix", "Only", "Text first", "Text last"],
          r.option,
          (option) => change({ ...r, option })
        )}
      </div>
    </div>
  );
}
export function BulkRenamer(): Element {
  if (pickingFiles()) return <BulkPicker add={addItems} />;
  const r = rule.value;
  const rows: Element[] = [];
  const names: string[] = [];
  const seen: Record<string, boolean> = {};
  let issue = ruleProblem(r);
  const start = page.value * pageSize;
  let changed = 0;
  if (!issue) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let applied = r;
      if (r.mode === "Date") {
        const seconds =
          r.option === "Current"
            ? openedAt
            : r.option === "Created"
              ? item.created
              : r.option === "Accessed"
                ? item.accessed
                : item.modified;
        if (seconds === undefined) {
          issue = r.option + " date unavailable for " + item.name;
          break;
        }
        // A leading ! is literal filename text, not Lua's UTC flag.
        const formatted = zoneDate(" " + r.second, seconds);
        if (typeof formatted !== "string" || !formatted.length) {
          issue = "Cannot format the date for " + item.name;
          break;
        }
        applied = { ...r, mode: "Insert", second: formatted.slice(1) };
      }
      const name = bulkName(item.name, item.kind === "dir", applied, i);
      names.push(name);
      if (name !== item.name) changed++;
      const source = serverBatch ? serverRenamePath(paths[i]) : paths[i];
      const path = joinPath(parentPath(source), name);
      if (!issue && (!name || name === "." || name === ".." || name.indexOf("/") >= 0))
        issue = "Invalid name for " + item.name;
      if (!issue && seen[path]) issue = "Duplicate destination: " + name;
      seen[path] = true;
    }
  }
  for (let i = start; i < items.length && i < start + pageSize; i++) {
    const index = i;
    const path = paths[i];
    const checked = marked.value.indexOf(path) >= 0;
    const preview = items[i].name + (names[i] === undefined ? "" : " → " + names[i]);
    rows.push(
      <div className="explorer-batch-row">
        <button
          aria-label={"Select " + items[i].name}
          aria-pressed={checked}
          title="Select for exclusion · Delete removes selected rows from this batch"
          onClick={() => toggleMarked(path)}
          onKeyDown={(event) => {
            if (event.ctrlKey && event.key.toLowerCase() === "a")
              marked.value = paths.slice();
            else if (event.key === "Delete") {
              if (marked.value.length) excludeMarked();
              else editBatch(index, 0);
            } else return false;
            return true;
          }}
        >
          {checked ? "✓" : "○"}
        </button>
        <p className="explorer-modal-line" title={path}>
          {preview}
        </p>
        <button
          disabled={i === 0}
          aria-label="Move up"
          onClick={() => editBatch(index, -1)}
        >
          ↑
        </button>
        <button
          disabled={i === items.length - 1}
          aria-label="Move down"
          onClick={() => editBatch(index, 1)}
        >
          ↓
        </button>
        <button onClick={() => editBatch(index, 0)}>Exclude</button>
      </div>
    );
  }
  return (
    <Dialog
      id="explorer-bulk"
      open={() => bulkOpen.value}
      label={() => "Bulk rename"}
      onCancel={close}
      scrollable={true}
      width={() => 660}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Bulk rename</h2>
        {choices(modes, r.mode, switchRule)}
        <div when={r.mode !== "Pattern"}>
          {choices(["Name", "Extension", "Full name"], r.part, (part) =>
            change({ ...r, part })
          )}
        </div>
        {controls(r)}
        <div className="explorer-batch-row">
          <p>{"Preview · " + changed + " of " + items.length + " will change"}</p>
          <button
            when={items.length > 1}
            title="Sort by name, ascending"
            onClick={() => sortBatch(false)}
          >
            A–Z
          </button>
          <button
            when={items.length > 1}
            title="Sort by name, descending"
            onClick={() => sortBatch(true)}
          >
            Z–A
          </button>
          <button
            when={items.length > 0}
            title="Remove all rows from the batch"
            onClick={clearBatch}
          >
            Clear list
          </button>
          <button when={marked.value.length > 0} onClick={excludeMarked}>
            {"Exclude selected (" + marked.value.length + ")"}
          </button>
        </div>
        {rows}
        <div when={items.length > pageSize} className="explorer-dialog-actions">
          <button
            disabled={start === 0}
            onClick={() => {
              page.value--;
            }}
          >
            Previous
          </button>
          <button
            disabled={start + pageSize >= items.length}
            onClick={() => {
              page.value++;
            }}
          >
            Next
          </button>
        </div>
        <p when={serverBatch}>
          If a rename fails, completed renames stay in place. Press Ctrl+Z after the
          batch finishes to undo them.
        </p>
        <p when={!!issue || !!problem.value}>{issue || problem.value}</p>
      </DialogBody>
      <DialogActions>
        <button
          when={!serverBatch}
          title="Add files · Ctrl+O"
          onClick={() => chooseFiles(paths)}
        >
          Add files…
        </button>
        <button when={!serverBatch} onClick={addCopiedFiles}>
          Add copied files
        </button>
        <button onClick={close}>Cancel</button>
        <button
          autoFocus={initialFocus}
          disabled={!!issue || !changed}
          onClick={() => {
            problem.value = serverBatch
              ? submitServerRenames(items, paths, names, listingRevision)
              : submitRenameNames(items, paths, names);
            if (!problem.value) {
              writeData("explorer", "last-renamer", r.mode);
              close();
            }
          }}
        >
          Rename
        </button>
      </DialogActions>
    </Dialog>
  );
}
