import { signal } from "ziran";
import type { Element } from "ziran";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import { currentTab, entryPath, isTrash, submitRenameNames, targets } from "./store";
import { joinPath, parentPath } from "./model";
import type { Entry } from "./model";
import { focusFiles } from "./navigation";
import { bulkName, renameRule, ruleProblem } from "./rename";
import type { RenameRule } from "./rename";

export const bulkOpen = signal(false);
const rule = signal(renameRule("Number"));
const problem = signal("");
const page = signal(0);
const pageSize = 5;
let items: Entry[] = [];
let paths: string[] = [];

export function openBulkRenamer(initial?: Entry[]): void {
  if (isTrash() || bulkOpen.value) return;
  const tab = currentTab();
  items = initial === undefined ? targets() : initial;
  if (!items.length) return;
  paths = items.map((item) => entryPath(tab, item));
  rule.value = renameRule("Number");
  problem.value = "";
  page.value = 0;
  bulkOpen.value = true;
}
function close(): void {
  bulkOpen.value = false;
  items = [];
  paths = [];
  focusFiles();
}
function change(next: RenameRule): void {
  rule.value = next;
  problem.value = "";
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
  return <div className="explorer-dialog-actions">{buttons}</div>;
}
function controls(r: RenameRule): Element {
  if (r.mode === "Case")
    return choices(["Uppercase", "Lowercase", "Capitalize"], r.option, (option) =>
      change({ ...r, option })
    );
  const number = r.mode === "Number";
  const pattern = r.mode === "Pattern";
  const first = number
    ? "Start at"
    : pattern
      ? "Pattern · {n} name · {N} upper · {l} lower · {#} number · {e} extension"
      : r.mode === "Replace"
        ? "Find (literal, case sensitive)"
        : "Position (0 is the start)";
  const second = number
    ? "Minimum digits"
    : r.mode === "Replace"
      ? "Replace all with"
      : r.mode === "Remove"
        ? "Characters to remove"
        : "Text to insert";
  return (
    <div>
      <p className="explorer-modal-line">{first}</p>
      <input
        aria-label={first}
        value={r.first}
        onInput={(first) => change({ ...r, first })}
      />
      <div when={!pattern}>
        <p className="explorer-modal-line">{second}</p>
        <input
          aria-label={second}
          value={r.second}
          onInput={(second) => change({ ...r, second })}
        />
      </div>
      <div when={number}>
        {choices(["Prefix", "Suffix", "Only"], r.option, (option) =>
          change({ ...r, option })
        )}
      </div>
    </div>
  );
}
export function BulkRenamer(): Element {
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
      const name = bulkName(item.name, item.kind === "dir", r, i);
      names.push(name);
      if (name !== item.name) changed++;
      const path = joinPath(parentPath(paths[i]), name);
      if (!issue && (!name || name === "." || name === ".." || name.indexOf("/") >= 0))
        issue = "Invalid name for " + item.name;
      if (!issue && seen[path]) issue = "Duplicate destination: " + name;
      seen[path] = true;
      if (i >= start && i < start + pageSize)
        rows.push(<p className="explorer-modal-line">{item.name + " → " + name}</p>);
    }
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
        {choices(
          ["Number", "Case", "Insert", "Remove", "Replace", "Pattern"],
          r.mode,
          (mode) => change({ ...renameRule(mode), part: r.part })
        )}
        <div when={r.mode !== "Pattern"}>
          {choices(["Name", "Extension", "Full name"], r.part, (part) =>
            change({ ...r, part })
          )}
        </div>
        {controls(r)}
        <p>{"Preview · " + changed + " of " + items.length + " will change"}</p>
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
        <p when={!!issue || !!problem.value}>{issue || problem.value}</p>
      </DialogBody>
      <DialogActions>
        <button onClick={close}>Cancel</button>
        <button
          autoFocus={true}
          disabled={!!issue || !changed}
          onClick={() => {
            problem.value = submitRenameNames(items, paths, names);
            if (!problem.value) close();
          }}
        >
          Rename
        </button>
      </DialogActions>
    </Dialog>
  );
}
