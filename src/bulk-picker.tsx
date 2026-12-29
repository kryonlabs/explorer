import { signal } from "ziran";
import type { Element } from "ziran";
import {
  openDirectory,
  closeDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import { currentTab, homeDirectory, resolvePath, isTrashPath } from "./store";
import { joinPath, parentPath, directoryEntries, matchPattern } from "./model";
import type { Entry } from "./model";

const listing = signal<Directory | undefined>(undefined);
const location = signal("");
const pattern = signal("*");
const problem = signal("");
const hidden = signal(false);
const page = signal(0);
const size = 6;
const chosen = signal<Entry[]>([]);
let existing: string[] = [];
let visible: Entry[] = [];

function browse(path: string): void {
  if (path.charAt(0) !== "/" || isTrashPath(path)) {
    problem.value = "Choose a local folder outside Trash";
    return;
  }
  const next = openDirectory(path, {
    hidden: hidden.value,
    sort: "name",
    watch: false
  });
  if (next.error) {
    problem.value = next.error;
    if (!listing.value) listing.value = next;
    else closeDirectory(next);
    return;
  }
  if (listing.value) closeDirectory(listing.value);
  visible = directoryEntries(next, false, undefined, false, hidden.value);
  listing.value = next;
  location.value = path;
  page.value = 0;
  problem.value = "";
}
export function chooseFiles(paths: string[]): void {
  const tab = currentTab();
  existing = paths;
  pattern.value = "*";
  chosen.value = [];
  hidden.value = tab.showHidden;
  browse(tab.cwd.charAt(0) === "/" ? tab.cwd : homeDirectory);
}
export function tickPicker(time: number): boolean {
  const dir = listing.value;
  if (!dir || !dir.loading) return false;
  const changed = tickDirectory(dir, time);
  if (dir.error) problem.value = dir.error;
  if (changed) {
    visible = directoryEntries(dir, false, undefined, false, hidden.value);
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
  chosen.value = [];
  existing = [];
  visible = [];
}
function selectMatching(): void {
  const dir = listing.value;
  if (!dir || dir.loading || dir.error || !pattern.value) return;
  const selected = chosen.value.slice();
  const used: Record<string, boolean> = {};
  for (const path of existing) used[path] = true;
  for (const item of selected) if (item.path) used[item.path] = true;
  for (const entry of visible) {
    const path = joinPath(dir.path, entry.name);
    if (used[path] || isTrashPath(path) || !matchPattern(pattern.value, entry.name))
      continue;
    selected.push({ ...entry, path });
  }
  problem.value =
    selected.length === chosen.value.length
      ? "No additional items match this pattern"
      : "";
  chosen.value = selected;
}
export function BulkPicker(props: { add: (items: Entry[]) => void }): Element {
  const dir = listing.value;
  if (!dir) return <div />;
  const rows: Element[] = [];
  const start = page.value * size;
  for (let i = start; i < visible.length && i < start + size; i++) {
    const item = visible[i];
    const path = joinPath(dir.path, item.name);
    const included = existing.indexOf(path) >= 0;
    const checked = chosen.value.some((entry) => entry.path === path);
    rows.push(
      <div className="explorer-batch-row" key={path}>
        <button
          disabled={included || isTrashPath(path)}
          aria-pressed={checked || included}
          aria-label={"Select " + item.name}
          onClick={() => {
            if (checked)
              chosen.value = chosen.value.filter((entry) => entry.path !== path);
            else chosen.value = chosen.value.concat([{ ...item, path }]);
          }}
        >
          {checked || included ? "✓" : "○"}
        </button>
        <p title={path}>{item.name}</p>
        <button when={item.kind === "dir" && !item.link} onClick={() => browse(path)}>
          Open
        </button>
      </div>
    );
  }
  function go(): void {
    if (dir) browse(resolvePath(dir.path, location.value));
  }
  return (
    <Dialog
      id="explorer-batch-picker"
      open={pickingFiles}
      label={() => "Select files to rename"}
      width={() => 600}
      scrollable={true}
      onCancel={closePicker}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Select files to rename</h2>
        <div className="explorer-batch-row">
          <button
            disabled={dir.path === "/"}
            onClick={() => browse(parentPath(dir.path))}
          >
            Up
          </button>
          <input
            autoFocus={true}
            aria-label="Folder"
            value={location.value}
            onInput={(text) => {
              location.value = text;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return false;
              go();
              return true;
            }}
          />
          <button onClick={go}>Go</button>
          <button
            aria-pressed={hidden.value}
            onClick={() => {
              hidden.value = !hidden.value;
              browse(dir.path);
            }}
          >
            Hidden
          </button>
        </div>
        <div className="explorer-batch-row">
          <input
            aria-label="Name pattern"
            value={pattern.value}
            onInput={(text) => {
              pattern.value = text;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return false;
              selectMatching();
              return true;
            }}
          />
          <button
            disabled={dir.loading || !!dir.error || !pattern.value}
            onClick={selectMatching}
          >
            Select matches
          </button>
          <button
            disabled={!chosen.value.length}
            onClick={() => {
              chosen.value = [];
              problem.value = "";
            }}
          >
            Clear selection
          </button>
        </div>
        {rows}
        <p when={!!problem.value}>{problem.value}</p>
        <p when={!dir.loading && !rows.length && !problem.value}>
          This folder is empty.
        </p>
        <div className="explorer-dialog-actions" when={visible.length > size}>
          <button
            disabled={!start}
            onClick={() => {
              page.value--;
            }}
          >
            Previous
          </button>
          <button
            disabled={start + size >= visible.length}
            onClick={() => {
              page.value++;
            }}
          >
            Next
          </button>
        </div>
      </DialogBody>
      <DialogActions>
        <button onClick={closePicker}>Cancel</button>
        <button
          disabled={!chosen.value.length}
          onClick={() => {
            const selection = chosen.value;
            closePicker();
            props.add(selection);
          }}
        >
          {"Add selected (" + chosen.value.length + ")"}
        </button>
      </DialogActions>
    </Dialog>
  );
}
