import type { Element } from "ziran";
export function file_art(
  pane: number,
  index: number,
  width: number,
  height: number,
  picture: Element | null,
  badges: string
): Element;
export function file_label(
  pane: number,
  index: number,
  text: string,
  style: string
): Element;
export function file_hit(
  pane: number,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number
): number;
export function file_band_hit(
  pane: number,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
  drag: { x: number; y: number; cells: unknown[] }
): number;
export function file_target(
  key: string,
  index: number,
  count: number,
  columns: number,
  page: number,
  rows: number
): number;
export function file_column_width(
  available: number,
  size: number,
  beside: boolean
): number;
export function compact_list(
  props: {
    id: string;
    count: number;
    focused: number;
    render: (index: number) => Element;
  },
  layout: { rows: number; width: number; first: number; end: number },
  height: number
): Element;
