import { bounds, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { measureTextWidth } from "ziran/ui/text-width";
import { activePane, focusFiles } from "./navigation";
import { setViewMode } from "./store";
import {
  columnDefaults,
  columnLayout,
  decodeColumns,
  dragColumns,
  editColumn
} from "./column-model.c";
import * as core from "./columns.c";

type Column = { id: number; visible: boolean; width: number };
const layout = signal(decodeColumns(readData("explorer", "columns", "[]")));
const editing = signal(-1);
export const autoColumns = signal(
  readData<string>("explorer", "autoColumns", "0") === "1"
);
const fitted = signal<number[][]>([[], []]);
core.initializeColumns({
  layout,
  editing,
  automatic: autoColumns,
  fitted,
  folders: ["", ""],
  bounds,
  columnDefaults,
  dragColumns,
  editColumn,
  focusFiles: () => focusFiles(),
  save: (rows: Column[]) => writeData("explorer", "columns", JSON.stringify(rows)),
  saveAutomatic: (enabled: boolean) =>
    writeData("explorer", "autoColumns", enabled ? "1" : "0")
});
export const columnLabel = core.columnLabel;
export const ColumnEditor = core.ColumnEditor;
export const Divider = core.Divider;
export const fitColumns = core.fitColumns;
export function configureColumns(): void {
  setViewMode("list");
  editing.value = activePane.value;
}
export function visibleColumns(pane: number = 0, available: number = 0): Column[] {
  return columnLayout(
    layout.value,
    autoColumns.value ? fitted.value[pane] : null,
    available
  );
}
export function columnMeasure(
  pane: number,
  index: number,
  id: number,
  text: string
): Element {
  return measureTextWidth(core.measureId(pane, index, id), () => text).measurements;
}
