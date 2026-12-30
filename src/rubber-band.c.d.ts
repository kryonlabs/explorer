export type Point = { x: number; y: number };
export type Grid = {
  width: number;
  height: number;
  columns: number;
  rows?: number;
  hit: (index: number, x: number, y: number, w: number, h: number) => boolean;
};

export function bandSelection(
  grid: Grid,
  start: Point,
  end: Point,
  initial: boolean[],
  ctrl: boolean,
  shift: boolean
): {
  selected: boolean[];
  focus: number;
  left: number;
  top: number;
  width: number;
  height: number;
};
