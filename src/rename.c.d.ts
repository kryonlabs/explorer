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
export function ruleProblem(
  rule: RenameRule,
  valid: (rule: RenameRule) => boolean
): string;
export function bulkName(
  name: string,
  folder: boolean,
  rule: RenameRule,
  index: number,
  replace: (text: string, rule: RenameRule) => string
): string;
