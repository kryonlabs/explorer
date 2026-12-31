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
