export type Point = { x: number; y: number };
export type Grid = {
  width: number;
  height: number;
  columns: number;
  rows?: number;
  icons: boolean;
};

// Leave the cell padding available for starting a band even in a full pane.
export function inCell(grid: Grid, x: number, y: number): boolean {
  const dx = Math.min(grid.icons ? 6 : 8, grid.width / 4);
  const dy = grid.icons ? 8 : 4;
  return x >= dx && x < grid.width - dx && y >= dy && y < grid.height - dy;
}

export function bandSelection(
  grid: Grid,
  start: Point,
  end: Point,
  initial: boolean[],
  ctrl: boolean,
  shift: boolean
) {
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const right = Math.max(start.x, end.x) + 1;
  const bottom = Math.max(start.y, end.y) + 1;
  // Test only the rows or columns crossed by the drag, including unmounted cells.
  const first = Math.max(
    0,
    grid.rows
      ? Math.floor(left / grid.width) * grid.rows
      : Math.floor(top / grid.height) * grid.columns
  );
  const limit = Math.min(
    initial.length,
    grid.rows
      ? Math.ceil(right / grid.width) * grid.rows
      : Math.ceil(bottom / grid.height) * grid.columns
  );
  const selected = initial.map((value) => (ctrl || shift) && value);
  let focus = -1;
  let nearest = 0;
  for (let i = first; i < limit; i++) {
    const x = (grid.rows ? Math.floor(i / grid.rows) : i % grid.columns) * grid.width;
    const y = (grid.rows ? i % grid.rows : Math.floor(i / grid.columns)) * grid.height;
    // Test the point in the rectangle closest to this cell's centre.
    const cx = x + grid.width / 2;
    const cy = y + grid.height / 2;
    const hit = inCell(
      grid,
      Math.max(left, Math.min(right - 1, cx)) - x,
      Math.max(top, Math.min(bottom - 1, cy)) - y
    );
    if (!hit) continue;
    selected[i] = ctrl && !shift ? !initial[i] : true;
    const distance = Math.abs(cx - end.x) + Math.abs(cy - end.y);
    if (focus < 0 || distance < nearest) {
      nearest = distance;
      focus = i;
    }
  }
  return { selected, focus, left, top, width: right - left, height: bottom - top };
}
