import type { Entry } from "./model";
import type { Tab } from "./store";
export function closeBranches(tab: Tab): void;
export function tickBranches(tab: Tab, time: number): boolean;
export function refreshBranches(tab: Tab, watch: boolean): void;
export function expandedRows(tab: Tab, entries: Entry[]): Entry[];
