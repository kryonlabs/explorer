import { signal } from "ziran";
import type { KeyEvent } from "ziran";
import { searchKey } from "./model";
import { currentTab, dialog, editingLocation, context, menuIndex } from "./store";
import { prefixExpired, prefixKey } from "./list-input.c";

export const typeaheadHint = signal("");
let state: ReturnType<typeof prefixKey>["state"] = null;
export function resetPrefix(): void {
  if (!state) return;
  state = null;
  typeaheadHint.value = "";
}
export function expirePrefix(): boolean {
  if (!state) return false;
  const blocked = !!(dialog.value.kind || editingLocation.value || menuIndex.value || context.value);
  if (!prefixExpired(state, currentTab(), blocked, Date.now())) return false;
  resetPrefix();
  return true;
}
export function typeahead(
  event: KeyEvent,
  rows: Parameters<typeof prefixKey>[3],
  focused: number,
  select: (index: number) => void
): boolean {
  expirePrefix();
  const result = prefixKey(state, currentTab(), event, rows, focused, Date.now(), searchKey);
  state = result.state;
  typeaheadHint.value = state ? state.hint : "";
  if (result.index !== undefined) select(result.index);
  return result.consumed;
}
