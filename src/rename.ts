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
