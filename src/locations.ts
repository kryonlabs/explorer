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
