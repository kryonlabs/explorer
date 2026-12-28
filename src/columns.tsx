import { parseJson, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { activePane, focusFiles } from "./navigation";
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
  "Owner ID",
  "Group ID",
  "Accessed",
  "Changed",
  "Links",
  "Deleted"
];
const widths = [42, 16, 18, 24, 15, 20, 18, 32, 32, 14, 14, 24, 24, 10, 24];
type Column = { id: number; visible: boolean; width: number };
function defaults(): Column[] {
  const rows: Column[] = [];
  for (let id = 0; id < widths.length; id++) {
    rows.push({ id, width: widths[id], visible: id < 4 });
  }
  return rows;
}
function loadColumns(): Column[] {
  const parsed = parseJson(readData("explorer", "columns", "[]"));
  if (
    !parsed.ok ||
    !Array.isArray(parsed.value) ||
    (parsed.value.length !== 9 &&
      parsed.value.length !== 14 &&
      parsed.value.length !== labels.length)
  )
    return defaults();
  const rows = parsed.value as Column[];
  const seen: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (
      !row ||
      typeof row.id !== "number" ||
      labels[row.id] === undefined ||
      seen.indexOf(row.id) >= 0 ||
      typeof row.visible !== "boolean" ||
      (row.id === 0 && !row.visible) ||
      typeof row.width !== "number" ||
      row.width < 6 ||
      row.width > 80
    )
      return defaults();
    seen.push(row.id);
  }
  const initial = defaults();
  for (let i = 0; i < initial.length; i++)
    if (seen.indexOf(i) < 0) rows.push(initial[i]);
  return rows;
}
const layout = signal(loadColumns());
const editing = signal(-1);
export function configureColumns(): void {
  setViewMode("list");
  editing.value = activePane.value;
}
function save(rows: Column[]): void {
  layout.value = rows;
  writeData("explorer", "columns", JSON.stringify(rows));
}
export function visibleColumns(): Column[] {
  const result: Column[] = [];
  let total = 0;
  const rows = layout.value;
  for (let i = 0; i < rows.length; i++) if (rows[i].visible) total += rows[i].width;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.visible)
      result.push({ id: row.id, visible: true, width: (row.width * 100) / total });
  }
  return result;
}
export function columnLabel(id: number): string {
  return labels[id];
}
function change(index: number, move: number, resize: number): void {
  const rows = layout.value.map((row) => row);
  const row = rows[index];
  if (move !== 0) {
    if (index + move < 0 || index + move >= rows.length) return;
    rows[index] = rows[index + move];
    rows[index + move] = row;
  } else {
    rows[index] = {
      id: row.id,
      visible: resize === 0 ? row.id === 0 || !row.visible : row.visible,
      width: Math.max(6, Math.min(80, row.width + resize))
    };
  }
  save(rows);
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
        disabled={!row.visible || row.width <= 6}
        onClick={() => change(i, 0, -2)}
      >
        −
      </button>
      <button
        aria-label={"Widen " + label}
        disabled={!row.visible || row.width >= 80}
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
        <button onClick={() => save(defaults())}>Reset</button>
        <button onClick={closeEditor}>Done</button>
      </div>
      {options}
    </div>
  );
}
