import type { Element } from "ziran";
import type { Entry } from "./model";
export type Mark = {
  key: string;
  foreground: string;
  background: string;
  emblems: number;
};
export type Marks = { rows: Mark[]; index: Record<string, Mark>; hasBadges: boolean };
export type Draft = {
  keys: string[];
  caption: string;
  foreground: string;
  background: string;
  emblems: number;
  mixed: number;
  keepText: boolean;
  keepFill: boolean;
};
export function decodeMarks(input: unknown): Marks;
export function lookupMark(
  index: Record<string, Mark>,
  scope: string,
  id: string | undefined,
  path: string
): Mark;
export function emblemText(mask: number, accessible: boolean): string;
export function markStyle(text: string, fill: string): string;
export function badgeBatch(
  cache: object,
  time: number,
  restart: boolean,
  hasBadges: boolean,
  places: { path: string }[],
  bookmarks: string[]
): string[];
export function beginMarks(
  index: Record<string, Mark>,
  scope: string,
  items: Entry[],
  paths: string[]
): Draft;
export function mergeMarks(data: Marks, draft: Draft): Mark[] | null;
export function marksView(host: object): Element;
