import type { RemoteSelection } from "./store";
type Selection = { selected: boolean[]; focus: number; anchor: number };
export function localSelection(
  before: Selection & { viewMode: string },
  mode: string,
  index: number,
  ctrl: boolean,
  shift: boolean
): Selection;
export function remoteSelection(
  rows: { uri: string }[],
  before: RemoteSelection | undefined,
  details: boolean,
  mode: string,
  index: number,
  ctrl: boolean,
  shift: boolean
): RemoteSelection;
