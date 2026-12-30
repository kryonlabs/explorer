import type { Element } from "ziran";
import type { Tab } from "./store";
export function initializeColumns(bindings: object): void;
export function columnLabel(id: number): string;
export function measureId(pane: number, index: number, id: number): string;
export function fitColumns(
  pane: number,
  tab: Tab,
  first: number,
  end: number,
  icon: number
): boolean;
export function ColumnEditor(props: { pane: number }): Element;
export function Divider(props: {
  pane: number;
  id: number;
  rightId: number;
  percent: number;
  inset: number;
}): Element;
