type Column = { id: number; visible: boolean; width: number };
export function columnDefaults(): Column[];
export function decodeColumns(text: string): Column[];
export function editColumn(rows: Column[], index: number, move: number, resize: number): Column[];
export function dragColumns(rows: Column[], left: number, right: number, distance: number): Column[];
export function columnLayout(rows: Column[], measured: number[] | null, available: number): Column[];
export function detailText(entry: import("./model").Entry, id: number, path: string, type: string): string;
