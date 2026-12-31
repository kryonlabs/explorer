import type { RenameRule } from "./rename";
export function stemLength(name: string, folder: boolean): number;
export function expandedName(
  pattern: string,
  name: string,
  folder: boolean,
  ordinal: number
): string;
export function renameRule(mode: string): RenameRule;
export function letterStart(value: string): boolean;
export function offset(
  text: string,
  start: number,
  count: number,
  backwards: boolean
): number;
export function renameSelection(name: string, folder: boolean): string;
export function ruleProblem(rule: RenameRule): string;
export function bulkName(
  name: string,
  folder: boolean,
  rule: RenameRule,
  index: number
): string;
export function bindExpressions(
  compile: (source: string, flags: string) => RegExp,
  replace: (text: string, pattern: RegExp, replacement: string) => string
): void;
