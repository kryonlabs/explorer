import { parseJson, readData, signal, writeData } from "ziran";
import { keyCombination } from "./bindings";
import { entryType, matchPattern, parentPath } from "./model";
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
  const kind = entryType(entry);
  const type =
    kind === "Text document" ? "Text" : actionTypes.indexOf(kind) >= 0 ? kind : "Other";
  return { name: entry.name, path, type };
}

// Parse the template before inserting any file data. No shell sees the result.
export function actionArgs(
  command: string,
  items: Target[],
  checkMultiple = false
): string[] {
  let multiple = false;
  const args: string[] = [];
  let quote = "",
    word = "",
    started = false,
    plural = false;
  for (let i = 0; i <= command.length; i++) {
    const c = command.charAt(i);
    if (c === "" || (!quote && " \t\n".indexOf(c) >= 0)) {
      if (quote) return [];
      if (started && !plural) args.push(word);
      started = false;
      plural = false;
      word = "";
    } else if (c === quote) quote = "";
    else if (!quote && (c === '"' || c === "'")) {
      quote = c;
      started = true;
    } else {
      if (plural) return [];
      started = true;
      if (c === "\\" && quote !== "'") {
        if (++i >= command.length) return [];
        word += command.charAt(i);
      } else if (c !== "%") word += c;
      else {
        const code = command.charAt(++i);
        if (code === "%") word += "%";
        else {
          if (!code || !args.length || !items.length || "fFdDnN".indexOf(code) < 0)
            return [];
          plural = "FDN".indexOf(code) >= 0;
          if (plural && word) return [];
          if (plural) multiple = true;
          for (let j = 0; j < (plural ? items.length : 1); j++) {
            const item = items[j];
            const value =
              code === "n" || code === "N"
                ? item.name
                : code === "d" || code === "D"
                  ? parentPath(item.path)
                  : item.path;
            if (plural) args.push(value);
            else word += value;
            if (args.length > 512) return [];
          }
        }
      }
    }
  }
  if ((checkMultiple || items.length > 1) && !multiple) return [];
  return args[0] && args.length <= 512 ? args : [];
}

function countMatches(range: string, count: number): boolean {
  if (!range) return true;
  const parts = range.split("-");
  if (parts.length > 2 || range === "-") return false;
  for (let i = 0; i < range.length; i++)
    if ("0123456789-".indexOf(range.charAt(i)) < 0) return false;
  const min = parts[0] ? Number(parts[0]) : 1;
  const max = parts.length === 1 ? min : parts[1] ? Number(parts[1]) : 2147483647;
  return min >= 1 && min <= max && (count === 0 || (count >= min && count <= max));
}
export function actionMatches(action: Action, items: Target[]): boolean {
  if (!items.length || !countMatches(action.range, items.length)) return false;
  // Check the template once without expanding the entire selection for each menu item.
  if (items.length > 1 && !actionArgs(action.command, [items[0]], true).length)
    return false;
  const patterns = action.patterns.split(";");
  for (let i = 0; i < items.length; i++) {
    if (action.types.indexOf(items[i].type) < 0) return false;
    let match = false;
    for (let j = 0; j < patterns.length; j++)
      if (matchPattern(patterns[j].trim(), items[i].name)) match = true;
    if (!match) return false;
  }
  return true;
}
export type ActionItem = {
  id: string;
  label: string;
  group?: string;
  description?: string;
  icon?: string;
};
export function actionMenu(selection: Target[], group: string): ActionItem[] {
  const result: ActionItem[] = [];
  const seen: string[] = [];
  const prefix = group ? group + "/" : "";
  for (let i = 0; i < actions.value.length; i++) {
    const action = actions.value[i];
    const path = action.submenu || "";
    if (path !== group && !path.startsWith(prefix)) continue;
    if (!actionMatches(action, selection)) continue;
    if (path === group) {
      result.push({
        id: "custom-" + i,
        label: action.name + (action.shortcut ? "  " + action.shortcut : ""),
        icon: action.icon,
        description: action.description
      });
    } else {
      const child = path.slice(prefix.length).split("/")[0];
      if (seen.indexOf(child) >= 0) continue;
      seen.push(child);
      result.push({ id: "submenu", label: child + "  ›", group: prefix + child });
    }
  }
  return result;
}
export function actionProblem(a: Action): string {
  if (a.icon) {
    const allowed = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.";
    if (a.icon.length > 255 || a.icon.startsWith("."))
      return "Enter a theme icon name.";
    for (let i = 0; i < a.icon.length; i++)
      if (allowed.indexOf(a.icon.charAt(i)) < 0)
        return "Use an icon name such as document-open, without a path.";
  }
  if (a.shortcut && !keyCombination(a.shortcut))
    return "Choose a function key, Ctrl or Alt with a letter, or Ctrl with a digit.";
  if (a.submenu && a.submenu.split("/").some((part) => !part.trim()))
    return "Enter a name for each submenu, separated by a slash.";
  if (!a.name.trim()) return "Enter a name.";
  if (a.startup && a.name.length > 255)
    return "Use a shorter name for startup notification.";
  if (!actionArgs(a.command, [{ name: "file", path: "/file", type: "Other" }]).length)
    return "Check the program, quotes and substitutions. Use plural codes as separate arguments.";
  if (!a.patterns.trim() || !a.types)
    return "Enter a pattern and select at least one type.";
  return countMatches(a.range, 0) ? "" : "Enter a positive count or range such as 2-5.";
}
function identify(list: Action[]): Action[] {
  const used = list.map((a) => a.id || "");
  let next = 1;
  return list.map((a) => {
    if (a.id) return a;
    while (used.indexOf("" + next) >= 0) next++;
    used.push("" + next);
    return { ...a, id: "" + next };
  });
}
export function newActionId(): string {
  return "n" + Date.now();
}
// Actions that can run on the folder being viewed.
export function folderActions(): Action[] {
  return actions.value.filter(
    (a) => a.types.indexOf("Folder") >= 0 && countMatches(a.range, 1)
  );
}
export function loadActions(): void {
  const saved = parseJson(readData("explorer", "actions", "[]"));
  const list: Action[] = [];
  if (saved.ok && Array.isArray(saved.value)) {
    for (let i = 0; i < saved.value.length; i++) {
      const a = saved.value[i] as Action;
      if (
        a &&
        typeof a.name === "string" &&
        typeof a.command === "string" &&
        typeof a.types === "string" &&
        typeof a.patterns === "string" &&
        typeof a.range === "string" &&
        (a.id === undefined || typeof a.id === "string") &&
        (a.submenu === undefined || typeof a.submenu === "string") &&
        (a.startup === undefined || typeof a.startup === "boolean") &&
        (a.icon === undefined || typeof a.icon === "string") &&
        (a.description === undefined || typeof a.description === "string") &&
        (a.shortcut === undefined || typeof a.shortcut === "string") &&
        !actionProblem(a)
      )
        list.push(a);
    }
  }
  actions.value = identify(list);
}
export function saveActions(changed: Action[]): void {
  const list = identify(changed);
  writeData("explorer", "actions", JSON.stringify(list));
  actions.value = list;
}
