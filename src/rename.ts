import { bindExpressions } from "./rename.c";

// Let Ziran link the JavaScript RegExp constructor and replacement protocol.
bindExpressions(
  (source: string, flags: string) => new RegExp(source, flags),
  (text: string, pattern: RegExp, replacement: string) =>
    text.replace(pattern, replacement)
);
export {
  stemLength,
  expandedName,
  offset,
  renameRule,
  letterStart,
  renameSelection,
  ruleProblem,
  bulkName
} from "./rename.c";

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
