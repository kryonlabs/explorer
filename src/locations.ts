import { toLower } from "./model";

// Decode only local file URIs. An authority other than localhost must never
// silently become a path on this machine.
export function localFilePath(uri: string): string {
  const prefix = toLower(uri.slice(0, 17));
  if (prefix.slice(0, 5) !== "file:") return "";
  let path = uri.slice(5);
  if (prefix === "file://localhost/") path = uri.slice(16);
  else if (path.slice(0, 3) === "///") path = path.slice(2);
  else if (path.slice(0, 2) === "//") return "";
  if (
    path.charAt(0) !== "/" ||
    path.indexOf("?") >= 0 ||
    path.indexOf("#") >= 0 ||
    toLower(path).indexOf("%2f") >= 0
  )
    return "";
  try {
    const decoded = decodeURIComponent(path);
    return decoded.indexOf("\0") >= 0 ? "" : decoded;
  } catch {
    return "";
  }
}

export function localBookmarks(text: string): { path: string; label: string }[] {
  const items: { path: string; label: string }[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const space = line.indexOf(" ");
    const path = localFilePath(space < 0 ? line : line.slice(0, space));
    if (path)
      items.push({ path, label: space < 0 ? "" : line.slice(space + 1).trim() });
  }
  return items;
}

// user-dirs.dirs is data. Only expand a leading $HOME and quoted escapes.
export function userFolders(text: string, home: string): Record<string, string> {
  const folders: Record<string, string> = {};
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const split = line.indexOf("=");
    if (split < 0) continue;
    const key = line.slice(0, split).trim();
    if (key.slice(0, 4) !== "XDG_" || key.slice(-4) !== "_DIR") continue;
    const quoted = line.slice(split + 1).trim();
    if (quoted.charAt(0) !== '"') continue;
    let path = "";
    let at = 1;
    if (quoted.slice(1, 7) === "$HOME/" || quoted.slice(1, 7) === '$HOME"') {
      path = home;
      at = 6;
      if (home === "/" && quoted.charAt(at) === "/") at++;
    } else if (quoted.charAt(at) !== "/") continue;
    for (; at < quoted.length; at++) {
      let c = quoted.charAt(at);
      if (c === '"' || c === "$" || c === "`") break;
      if (c === "\\") {
        c = quoted.charAt(++at);
        if ('"\\$`'.indexOf(c) < 0) path += "\\";
      }
      path += c;
    }
    const tail = quoted.slice(at + 1).trim();
    if (quoted.charAt(at) === '"' && (!tail || tail.charAt(0) === "#"))
      folders[key] = path;
  }
  return folders;
}
