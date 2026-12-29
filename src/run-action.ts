import { desktopCapabilities, desktopRequest } from "ziran/desktop/desktop";
import { actionArgs, actionMatches, actionTarget } from "./actions";
import type { Action, Target } from "./actions";
import { baseName } from "./model";
import { currentTab, entryPath, error, isTrash } from "./store";

// A negative index means the current folder, even when it has selected items.
export function actionSelection(index: number): Target[] {
  const tab = currentTab();
  if (isTrash() || !desktopCapabilities().actions) return [];
  if (index < 0) {
    if (tab.cwd.charAt(0) !== "/") return [];
    return [{ name: baseName(tab.cwd), path: tab.cwd, type: "Folder" }];
  }
  if (!tab.entries[index]) return [];
  const items: Target[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[index] ? tab.selected[i] : i === index) {
      const entry = tab.entries[i];
      items.push(actionTarget(entry, entryPath(tab, entry)));
    }
  }
  return items;
}

export function runAction(action: Action | undefined, index: number): void {
  const items = actionSelection(index);
  if (!action || !actionMatches(action, items)) return;
  const argv = actionArgs(action.command, items);
  if (!argv.length) {
    error.value = "Too many arguments. Select fewer files.";
    return;
  }
  const result = desktopRequest({
    op: "action",
    path: currentTab().cwd,
    argv,
    startupName: action.startup ? action.name : undefined
  });
  if (!result.ok) error.value = result.message;
}
