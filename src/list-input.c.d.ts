import type { KeyEvent } from "ziran";
export type Row = { name: string; id?: string; path?: string; uri?: string };
type Location = { id: string; cwd: string; searchQuery: string };
export type Prefix = Location & { query: string; hint: string; updated: number; matched?: Row };
export type Click = { tab: string; pane: number; path: string };
export function listClick(
  previous: Click | null, target: Click,
  event: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }, now: number
): { repeat: boolean; next: Click | null };
export function prefixExpired(state: Prefix, tab: Location, blocked: boolean, now: number): boolean;
export function prefixKey(
  state: Prefix | null, tab: Location, event: KeyEvent, rows: Row[], focused: number,
  now: number, searchKey: (value: string, accents: boolean, sensitive: boolean) => string
): { state: Prefix | null; consumed: boolean; index?: number };
export function listKeyAction(event: KeyEvent, mode: string):
  "pass" | "menu" | "open" | "consume" | "space" | "tree" | "move";
