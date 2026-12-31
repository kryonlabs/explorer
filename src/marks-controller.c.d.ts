import type { Element } from "ziran";
import type { Entry } from "./model";
import type { Mark } from "./marks.c";
export function initializeMarks(): {
  shortcutEmblems: { value: boolean };
  marksOpen: { value: boolean };
};
export function fileMark(entry: Entry, path: string): Mark;
export function treeMark(path: string, id?: string): number;
export function shortcutBadge(path: string): string;
export function refreshBadges(
  time: number,
  places: { path: string }[],
  bookmarks: string[],
): boolean;
export function openMarks(explicit?: Entry[]): void;
export function MarksDialog(): Element | null;
