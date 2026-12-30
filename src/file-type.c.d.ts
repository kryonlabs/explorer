import type { Entry } from "./model";
export function extension(name: string): string;
export function entryType(entry: Entry): string;
export function isTextEntry(entry: Entry): boolean;
