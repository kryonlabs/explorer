import * as core from "./rename.c";
export const stemLength = core.stemLength;
export const expandedName = core.expandedName;
export const offset = core.offset;
export const renameRule = core.renameRule;
export const letterStart = core.letterStart;

// ZX applies each numbered selection once, even across input redraws.
let selectionRequest = 0;
export function renameSelection(name: string, folder: boolean): string {
  return ++selectionRequest + " 0 " + stemLength(name, folder) + " 0";
}

export type RenameRule = {
  mode: string;
  part: string;
  first: string;
  second: string;
  option: string;
  fromEnd?: boolean;
  until?: "start" | "end";
  overwrite?: boolean;
  regex?: boolean;
  ignoreCase?: boolean;
  separator?: string;
};

// Preview and submission use the same expression across all selected filenames.
let pattern: RegExp | undefined;
let patternText = "";
let insensitive = false;
function expression(rule: RenameRule): RegExp {
  if (!pattern || patternText !== rule.first || insensitive !== !!rule.ignoreCase) {
    pattern = new RegExp(rule.first, rule.ignoreCase ? "giu" : "gu");
    patternText = rule.first;
    insensitive = !!rule.ignoreCase;
  }
  return pattern;
}
function validExpression(rule: RenameRule): boolean {
  try {
    expression(rule);
    return true;
  } catch {
    return false;
  }
}
function replaceExpression(text: string, rule: RenameRule): string {
  return text.replace(expression(rule), rule.second);
}
export function ruleProblem(rule: RenameRule): string {
  return core.ruleProblem(rule, validExpression);
}
export function bulkName(
  name: string,
  folder: boolean,
  rule: RenameRule,
  index: number
): string {
  return core.bulkName(name, folder, rule, index, replaceExpression);
}
