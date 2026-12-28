// Expand the user's pattern in one pass so braces in filenames stay literal.
export function expandedName(
  pattern: string,
  name: string,
  folder: boolean,
  ordinal: number
): string {
  let dot = name.length;
  if (!folder) {
    for (let i = 1; i < name.length; i++) {
      if (name.charAt(i) === ".") dot = i;
    }
  }
  let result = "";
  for (let i = 0; i < pattern.length; i++) {
    const token = pattern.slice(i, i + 3);
    if (token === "{n}") result += name.slice(0, dot);
    else if (token === "{e}") result += name.slice(dot);
    else if (token === "{#}") result += ordinal;
    else if (token === "{N}") result += name.slice(0, dot).toUpperCase();
    else if (token === "{l}") result += name.slice(0, dot).toLowerCase();
    else {
      result += pattern.charAt(i);
      continue;
    }
    i += 2;
  }
  return result;
}

export type RenameRule = {
  mode: string;
  part: string;
  first: string;
  second: string;
  option: string;
};

export function renameRule(mode: string): RenameRule {
  return {
    mode,
    part: "Name",
    first:
      mode === "Number"
        ? "1"
        : mode === "Remove" || mode === "Insert"
          ? "0"
          : mode === "Pattern"
            ? "{n}-{#}{e}"
            : "",
    second: mode === "Number" || mode === "Remove" ? "1" : "",
    option: mode === "Case" ? "Uppercase" : "Suffix"
  };
}
function natural(value: string): boolean {
  if (!value || value.length > 9) return false;
  for (let i = 0; i < value.length; i++)
    if ("0123456789".indexOf(value.charAt(i)) < 0) return false;
  return true;
}
export function ruleProblem(rule: RenameRule): string {
  if (rule.mode === "Replace" && !rule.first) return "Enter the text to find.";
  if (rule.mode === "Number" || rule.mode === "Remove" || rule.mode === "Insert") {
    if (!natural(rule.first))
      return "Enter a nonnegative whole number (up to nine digits).";
    if (rule.mode !== "Insert" && (!natural(rule.second) || Number(rule.second) < 1))
      return "Enter a positive whole number.";
    if (rule.mode === "Number" && Number(rule.second) > 12)
      return "Use at most 12 digits.";
  }
  return "";
}
function transform(text: string, rule: RenameRule, index: number): string {
  if (rule.mode === "Number") {
    let number = "" + (Number(rule.first) + index);
    const width = Math.min(12, Number(rule.second));
    while (number.length < width) number = "0" + number;
    if (rule.option === "Only") return number;
    return rule.option === "Prefix" ? number + "-" + text : text + "-" + number;
  }
  if (rule.mode === "Case") {
    if (rule.option === "Uppercase") return text.toUpperCase();
    if (rule.option === "Lowercase") return text.toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }
  if (rule.mode === "Replace")
    return rule.first ? text.split(rule.first).join(rule.second) : text;
  const at = Number(rule.first);
  return (
    text.slice(0, at) +
    (rule.mode === "Insert"
      ? rule.second + text.slice(at)
      : text.slice(at + Number(rule.second)))
  );
}
export function bulkName(
  name: string,
  folder: boolean,
  rule: RenameRule,
  index: number
): string {
  if (rule.mode === "Pattern") return expandedName(rule.first, name, folder, index + 1);
  if (rule.part === "Full name") return transform(name, rule, index);
  let dot = name.length;
  if (!folder)
    for (let i = 1; i < name.length; i++) if (name.charAt(i) === ".") dot = i;
  if (rule.part === "Extension") {
    if (dot === name.length) return name;
    const ext = transform(name.slice(dot + 1), rule, index);
    return name.slice(0, dot) + (ext ? "." + ext : "");
  }
  return transform(name.slice(0, dot), rule, index) + name.slice(dot);
}
