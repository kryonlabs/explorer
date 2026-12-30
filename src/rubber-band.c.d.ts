export type Point = { x: number; y: number };
export type Grid = {
  width: number;
  height: number;
  columns: number;
  rows?: number;
  inset?: number;
  hit: (index: number, x: number, y: number, w: number, h: number) => boolean;
};

export function bandSelection(
  grid: Grid,
  start: Point,
  end: Point,
  initial: boolean[],
  ctrl: boolean,
  shift: boolean,
): {
  selected: boolean[];
  focus: number;
  left: number;
  top: number;
  width: number;
  height: number;
};

type Rect = Point & { width: number; height: number };
type Pointer = { clientX: number; clientY: number };
export function bandEndpoint(
  area: Rect,
  list: Rect,
  pointer: Pointer,
  start: Point,
  active: boolean,
): Point | null;
export function bandScrollTarget(
  area: Rect,
  list: Rect,
  pointer: Pointer,
  horizontal: boolean,
): number;
export function bandRowsMatch(before: object[], after: object[]): boolean;
