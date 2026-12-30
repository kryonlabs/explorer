import { columnDefaults, columnLayout, decodeColumns, dragColumns, editColumn } from "./column-model.c";
type Column = { id: number; visible: boolean; width: number };
import { bounds, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { activePane, focusFiles } from "./navigation";
import { measureTextWidth } from "ziran/ui/text-width";
import type { Tab } from "./store";
import { setViewMode } from "./store";

const labels = [
  "Name",
  "Size",
  "Type",
  "Modified",
  "Extension",
  "Permissions",
  "Size in bytes",
  "Location",
  "Original path",
  "Owner",
  "Group",
  "Accessed",
  "Changed",
  "Links",
  "Deleted",
  "Created"
];
const layout = signal(decodeColumns(readData("explorer", "columns", "[]")));
const editing = signal(-1);
export function configureColumns(): void {
  setViewMode("list");
  editing.value = activePane.value;
}
function save(rows: Column[]): void {
  layout.value = rows;
  writeData("explorer", "columns", JSON.stringify(rows));
}
export const autoColumns = signal(
  readData<string>("explorer", "autoColumns", "0") === "1"
);
const fitted = signal<number[][]>([[], []]);
const measuredFolder = ["", ""];
function setAutomatic(enabled: boolean): void {
  autoColumns.value = enabled;
  fitted.value = [[], []];
  writeData("explorer", "autoColumns", enabled ? "1" : "0");
}
function measureId(pane: number, index: number, id: number): string {
  return "explorer-width-" + pane + "-" + index + "-" + id;
}
export function columnMeasure(
  pane: number,
  index: number,
  id: number,
  text: string
): Element {
  return measureTextWidth(measureId(pane, index, id), () => text).measurements;
}
// Only measure rows already mounted by the virtual list. Keep the widest
// value seen while scrolling, separately for the two panes.
export function fitColumns(
  pane: number,
  tab: Tab,
  first: number,
  end: number,
  icon: number
): boolean {
  if (!autoColumns.value || tab.viewMode !== "list") return false;
  const folder = tab.id + ":" + tab.zoom + ":" + tab.cwd;
  let changed = measuredFolder[pane] !== folder;
  const widths = changed ? [] : fitted.value[pane].slice();
  measuredFolder[pane] = folder;
  for (const field of layout.value) {
    if (!field.visible) continue;
    let width = Math.max(widths[field.id] || 0, 36 + labels[field.id].length * 8);
    for (let i = first; i < end; i++) {
      const box = bounds(measureId(pane, i, field.id));
      if (!box) continue;
      const padding =
        field.id === 0 ? icon + 48 + (tab.entries[i]?.depth || 0) * 16 : 18;
      width = Math.max(width, Math.ceil(box.width) + padding);
    }
    if (widths[field.id] !== width) {
      widths[field.id] = width;
      changed = true;
    }
  }
  if (changed) {
    const next = fitted.value.slice();
    next[pane] = widths;
    fitted.value = next;
  }
  return changed;
}
export function visibleColumns(pane: number = 0, available: number = 0): Column[] {
  return columnLayout(layout.value, autoColumns.value ? fitted.value[pane] : null, available);
}
export function columnLabel(id: number): string {
  return labels[id];
}
function change(index: number, move: number, resize: number): void {
  const next = editColumn(layout.value, index, move, resize);
  if (next !== layout.value) save(next);
}
function closeEditor(): void {
  editing.value = -1;
  focusFiles();
}
function ColumnOption(props: { index: number }): Element {
  const i = props.index;
  const row = layout.value[i];
  const label = labels[row.id];
  return (
    <div className="explorer-column-option">
      <button
        className="explorer-column-toggle"
        disabled={row.id === 0}
        aria-pressed={row.visible}
        onClick={() => change(i, 0, 0)}
      >
        {row.visible ? "✓ " : "  "}
        {label}
      </button>
      <button
        aria-label={"Move " + label + " left"}
        disabled={i === 0}
        onClick={() => change(i, -1, 0)}
      >
        ↑
      </button>
      <button
        aria-label={"Move " + label + " right"}
        disabled={i === labels.length - 1}
        onClick={() => change(i, 1, 0)}
      >
        ↓
      </button>
      <button
        aria-label={"Narrow " + label}
        disabled={autoColumns.value || !row.visible || row.width <= 6}
        onClick={() => change(i, 0, -2)}
      >
        −
      </button>
      <button
        aria-label={"Widen " + label}
        disabled={autoColumns.value || !row.visible || row.width >= 80}
        onClick={() => change(i, 0, 2)}
      >
        +
      </button>
    </div>
  );
}
export function ColumnEditor(props: { pane: number }): Element {
  const options: Element[] = [];
  if (editing.value === props.pane)
    for (let i = 0; i < labels.length; i++) options.push(<ColumnOption index={i} />);
  return (
    <div
      className="explorer-column-editor"
      when={editing.value === props.pane}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          closeEditor();
          return true;
        }
        return false;
      }}
    >
      <div className="explorer-column-option">
        <span className="explorer-column-toggle">Columns</span>
        <button
          onClick={() => {
            setAutomatic(false);
            save(columnDefaults());
          }}
        >
          Reset
        </button>
        <button onClick={closeEditor}>Done</button>
      </div>
      <button
        aria-pressed={autoColumns.value}
        onClick={() => setAutomatic(!autoColumns.value)}
      >
        {autoColumns.value ? "✓ " : ""}Automatically expand columns as needed
      </button>
      {options}
    </div>
  );
}

// Move just the two columns on either side of the divider. Keep the original
// weights until release so cancelling a drag can restore the exact layout.
let drag:
  | { rows: Column[]; start: number; scale: number; left: number; right: number }
  | undefined;
function moveDivider(x: number): void {
  if (!drag) return;
  const { rows, start, scale, left, right } = drag;
  const next = dragColumns(rows, left, right, (x - start) * scale);
  if (layout.value[left].width !== next[left].width) layout.value = next;
}
export function Divider(props: {
  pane: number;
  id: number;
  rightId: number;
  percent: number;
  inset: number;
}): Element {
  const rows = layout.value;
  let left = -1;
  let right = -1;

  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].visible) continue;

    if (rows[i].id === props.id) left = i;
    else if (rows[i].id === props.rightId) right = i;
  }
  return (
    <div
      className="explorer-column-divider"
      role="separator"
      aria-orientation="vertical"
      aria-label={"Resize " + columnLabel(props.id)}
      title={"Resize " + columnLabel(props.id)}
      onPointerDown={(event) => {
        const area = bounds("explorer-files-" + props.pane);
        if (
          event.button !== 0 ||
          left < 0 ||
          right < 0 ||
          !area ||
          area.width <= props.inset
        )
          return false;
        drag = {
          rows,
          left,
          right,
          start: event.clientX,
          scale: (rows[left].width * 100) / (props.percent * (area.width - props.inset))
        };
        return true;
      }}
      onPointerMove={(event) => {
        if (!drag) return false;
        moveDivider(event.clientX);
        return true;
      }}
      onPointerUp={(event) => {
        if (!drag) return false;
        moveDivider(event.clientX);
        if (layout.value !== drag.rows) save(layout.value);
        drag = undefined;
        return true;
      }}
      onPointerCancel={() => {
        if (drag) layout.value = drag.rows;
        drag = undefined;
      }}
    />
  );
}
