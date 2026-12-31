import type { KeyEvent } from "ziran";
import { searchKey } from "./model";
import { currentTab, dialog, editingLocation, context, menuIndex } from "./store";
import * as core from "./interaction.c";
const state = core.prefixState(currentTab, dialog, editingLocation, menuIndex, context, searchKey);
export const typeaheadHint = state.hint;
export function resetPrefix(): void {
  core.resetPrefix(state);
}
export function expirePrefix(): boolean {
  return core.expirePrefix(state, Date.now());
}
export function typeahead(
  event: KeyEvent, rows: Parameters<typeof core.typeahead>[2], focused: number, select: (index: number) => void
): boolean {
  return core.typeahead(state, event, rows, focused, select, Date.now());
}
