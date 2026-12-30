import { readData, signal, writeData } from "ziran";
import { actionTarget as target, actionMenu as menu, decodeActions, identifyActions, folderActions as folders } from "./action-command.c";
export { actionArgs, actionMatches, actionProblem } from "./action-command.c";
import type { Entry } from "./model";

export type Action = {
  // Links a toolbar button to its action after renaming or reordering.
  id?: string;
  name: string;
  command: string;
  patterns: string;
  types: string;
  range: string;
  shortcut?: string;
  startup?: boolean;
  submenu?: string;
  description?: string;
  icon?: string;
};
export type Target = { name: string; path: string; type: string };
export const actionTypes = ["Folder", "Image", "Audio", "Video", "Text", "Other"];
export const actions = signal<Action[]>([]);
export function actionTarget(entry: Entry, path: string): Target {
  return target(entry, path, actionTypes);
}

export type ActionItem = {
  id: string;
  label: string;
  group?: string;
  description?: string;
  icon?: string;
};
export function actionMenu(selection: Target[], group: string): ActionItem[] {
  return menu(actions.value, selection, group);
}
export function newActionId(): string {
  return "n" + Date.now();
}
// Actions that can run on the folder being viewed.
export function folderActions(): Action[] {
  return folders(actions.value);
}
export function loadActions(): void {
  actions.value = decodeActions(readData("explorer", "actions", "[]"));
}
export function saveActions(changed: Action[]): void {
  const list = identifyActions(changed);
  writeData("explorer", "actions", JSON.stringify(list));
  actions.value = list;
}
