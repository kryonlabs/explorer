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
export type ActionItem = {
  id: string;
  label: string;
  group?: string;
  description?: string;
  icon?: string;
};
export function actionSignal(): { value: Action[] };
export function loadActions(): void;
export function saveActions(changed: Action[]): void;
