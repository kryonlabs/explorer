import { signal } from "ziran";
import type { KeyEvent } from "ziran";
import { searchKey } from "./model";
import { currentTab, dialog, editingLocation, context, menuIndex } from "./store";

export const typeaheadHint = signal("");
let query = "";
let owner = "";
let updated = 0;
type Row = { name: string; id?: string; path?: string; uri?: string };
let matched: Row | undefined;

function sameItem(row: Row | undefined): boolean {
  return (
    !!matched &&
    !!row &&
    matched.id === row.id &&
    matched.path === row.path &&
    matched.uri === row.uri &&
    matched.name === row.name
  );
}

function location(): string {
  const tab = currentTab();
  return tab.id + "\n" + tab.cwd + "\n" + tab.searchQuery;
}
export function resetPrefix(): void {
  if (!query) return;
  query = "";
  matched = undefined;
  typeaheadHint.value = "";
}
export function expirePrefix(): boolean {
  if (!query) return false;
  const age = Date.now() - updated;
  if (
    age >= 0 &&
    age < 5000 &&
    owner === location() &&
    !dialog.value.kind &&
    !editingLocation.value &&
    !menuIndex.value &&
    !context.value
  )
    return false;
  resetPrefix();
  return true;
}

// Local rows and mounted locations share the same ordered, non-wrapping search.
// Re-evaluate against live rows: a watch can replace the listing between keys.
export function typeahead(
  event: KeyEvent,
  rows: Row[],
  focused: number,
  select: (index: number) => void
): boolean {
  expirePrefix();
  const key = event.key;
  if (key === "Shift") return false;
  const plain = !event.altKey && !event.ctrlKey;
  let step = 0;
  if (plain && query && (key === "ArrowUp" || key === "ArrowDown")) {
    step = key === "ArrowUp" ? -1 : 1;
  } else if (plain && query && key === "Backspace") {
    if (query.length === 1) {
      resetPrefix();
      select(-1);
      return true;
    }
    query = query.slice(0, -1);
  } else if (
    plain &&
    key.length === 1 &&
    key !== "/" &&
    key !== "~" &&
    (key !== " " || query)
  ) {
    query += key;
  } else {
    const consume =
      plain &&
      !!query &&
      (key === "Escape" || (key === "Enter" && !sameItem(rows[focused])));
    resetPrefix();
    return consume;
  }
  updated = Date.now();
  owner = location();
  const prefix = searchKey(query, false, false);
  const start = step ? focused + step : 0;
  for (let i = start; i >= 0 && i < rows.length; i += step || 1) {
    if (searchKey(rows[i].name, false, false).startsWith(prefix)) {
      matched = rows[i];
      typeaheadHint.value = "Select by name · " + query;
      select(i);
      return true;
    }
  }
  if (!step) {
    matched = undefined;
    typeaheadHint.value = "No match · " + query;
    select(-1);
  }
  return true;
}
