// The single-item editor selects the stem, including dots inside a folder name.
// Thunar treats a short extension before a compression suffix as part of it.
export function stemLength(name: string, folder: boolean): number {
  if (folder || name.endsWith(".")) return name.length;
  let previous = 0;
  let last = 0;
  for (let i = 1; i < name.length; i++) {
    if (name.charAt(i) !== ".") continue;
    previous = last;
    last = i;
  }
  if (!last) return name.length;
  const length = last - previous - 1;
  if (
    previous &&
    length >= 2 &&
    length <= 5 &&
    ["gz", "bz2", "xz", "lzma", "lzo", "lrz", "z"].indexOf(
      name.slice(last + 1).toLowerCase()
    ) >= 0
  )
    return previous;
  return last;
}

// ZX applies each numbered selection once, even across input redraws.
let selectionRequest = 0;
export function renameSelection(name: string, folder: boolean): string {
  return ++selectionRequest + " 0 " + stemLength(name, folder) + " 0";
}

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
  fromEnd?: boolean;
  until?: "start" | "end";
  overwrite?: boolean;
  regex?: boolean;
  ignoreCase?: boolean;
  separator?: string;
};

export function renameRule(mode: string): RenameRule {
  if (mode === "Date")
    return { mode, part: "Name", first: "0", second: "%Y-%m-%d-", option: "Modified" };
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
    separator: "-",
    second: mode === "Number" || mode === "Remove" ? "1" : "",
    option: mode === "Case" ? "Uppercase" : "Suffix"
  };
}
const alphabet = "abcdefghijklmnopqrstuvwxyz";
export function letterStart(value: string): boolean {
  return value.length === 1 && alphabet.indexOf(value.toLowerCase()) >= 0;
}
function sequence(rule: RenameRule, index: number): string {
  if (letterStart(rule.first)) {
    let value = alphabet.indexOf(rule.first.toLowerCase()) + index + 1;
    let letters = "";
    while (value > 0) {
      value--;
      letters = alphabet.charAt(value % 26) + letters;
      value = Math.floor(value / 26);
    }
    return rule.first === rule.first.toUpperCase() ? letters.toUpperCase() : letters;
  }
  let number = "" + (Number(rule.first) + index);
  const width = Math.min(12, Number(rule.second));
  while (number.length < width) number = "0" + number;
  return number;
}
function natural(value: string): boolean {
  if (!value || value.length > 9) return false;
  for (let i = 0; i < value.length; i++)
    if ("0123456789".indexOf(value.charAt(i)) < 0) return false;
  return true;
}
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
export function ruleProblem(rule: RenameRule): string {
  if (rule.mode === "Date") {
    if (!natural(rule.first)) return "Enter a nonnegative position.";
    if (!rule.second) return "Enter a date format.";
    for (let i = 0; i < rule.second.length; i++) {
      if (rule.second.charAt(i) !== "%") continue;
      i++;
      if (
        i === rule.second.length ||
        "aAbBcCdeFgGhHIjklmMpPrRsSTuUVwWXyYzZ%".indexOf(rule.second.charAt(i)) < 0
      )
        return "Unknown date format. Try %F, %a, %B, %H%M or %% for a percent sign.";
    }
  }
  if (rule.mode === "Replace") {
    if (!rule.first) return "Enter the text to find.";
    if (rule.regex) {
      try {
        expression(rule);
      } catch {
        return "Invalid regular expression.";
      }
    }
  }
  if (rule.mode === "Number" || rule.mode === "Remove" || rule.mode === "Insert") {
    if (rule.mode === "Number") {
      if (letterStart(rule.first)) return "";
      if (!natural(rule.first))
        return "Start with a single letter A–Z or a number of up to nine digits.";
    }
    if (!natural(rule.first))
      return "Enter a nonnegative whole number (up to nine digits).";
    if (rule.mode === "Remove" && rule.until) {
      if (!natural(rule.second)) return "Enter a nonnegative end position.";
      if (
        (rule.until === "end") === !!rule.fromEnd &&
        (rule.fromEnd
          ? Number(rule.first) <= Number(rule.second)
          : Number(rule.first) >= Number(rule.second))
      )
        return "Choose an end position after the start.";
      return "";
    }
    if (rule.mode !== "Insert" && (!natural(rule.second) || Number(rule.second) < 1))
      return "Enter a positive whole number.";
    if (rule.mode === "Number" && Number(rule.second) > 12)
      return "Use at most 12 digits.";
  }
  return "";
}
// Positions count Unicode code points. Never split a surrogate pair.
export function offset(
  text: string,
  start: number,
  count: number,
  backwards: boolean
): number {
  let i = start;
  while (count > 0 && (backwards ? i > 0 : i < text.length)) {
    const code = text.charCodeAt(backwards ? i - 1 : i);
    i += backwards ? -1 : 1;
    if (
      backwards &&
      code >= 56320 &&
      code <= 57343 &&
      i > 0 &&
      text.charCodeAt(i - 1) >= 55296 &&
      text.charCodeAt(i - 1) <= 56319
    )
      i--;
    if (
      !backwards &&
      code >= 55296 &&
      code <= 56319 &&
      i < text.length &&
      text.charCodeAt(i) >= 56320 &&
      text.charCodeAt(i) <= 57343
    )
      i++;
    count--;
  }
  return i;
}
function transform(text: string, rule: RenameRule, index: number): string {
  if (rule.mode === "Number") {
    const number = sequence(rule, index);
    if (rule.option === "Only") return number;
    const separator = rule.separator === undefined ? "-" : rule.separator;
    if (rule.option === "Text first") return separator + number;
    if (rule.option === "Text last") return number + separator;
    return rule.option === "Prefix"
      ? number + separator + text
      : text + separator + number;
  }
  if (rule.mode === "Case") {
    if (rule.option === "Uppercase") return text.toUpperCase();
    if (rule.option === "Lowercase") return text.toLowerCase();
    if (rule.option === "Title case") {
      let result = "";
      let start = true;
      for (let i = 0; i < text.length; i++) {
        const c = text.charAt(i);
        result += start ? c.toUpperCase() : c.toLowerCase();
        start = " -_.".indexOf(c) >= 0;
      }
      return result;
    }
    return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
  }
  if (rule.mode === "Replace") {
    if (!rule.first) return text;
    if (rule.regex) return text.replace(expression(rule), rule.second);
    if (!rule.ignoreCase) return text.split(rule.first).join(rule.second);
    let result = "";
    const needle = rule.first.toLowerCase();
    for (let i = 0; i < text.length;) {
      if (text.slice(i, i + rule.first.length).toLowerCase() === needle) {
        result += rule.second;
        i += rule.first.length;
      } else result += text.charAt(i++);
    }
    return result;
  }
  const backwards = !!rule.fromEnd;
  const at = offset(text, backwards ? text.length : 0, Number(rule.first), backwards);
  if (rule.mode === "Remove") {
    if (rule.until) {
      const right = rule.until === "end";
      const end = offset(text, right ? text.length : 0, Number(rule.second), right);
      // A short name may have no characters between the two boundaries.
      if (end <= at) return text;
      return text.slice(0, at) + text.slice(end);
    }
    const other = offset(text, at, Number(rule.second), backwards);
    return text.slice(0, Math.min(at, other)) + text.slice(Math.max(at, other));
  }
  let end = at;
  if (rule.overwrite) {
    for (let i = 0; i < rule.second.length; i = offset(rule.second, i, 1, false))
      end = offset(text, end, 1, false);
  }
  return text.slice(0, at) + rule.second + text.slice(end);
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
