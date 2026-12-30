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

// Persist only server addresses that can be reopened without storing credentials.
export function serverAddress(uri: string): boolean {
  const split = uri.indexOf("://");
  if (split < 1 || uri.length > 8192 || uri.indexOf("?") >= 0 || uri.indexOf("#") >= 0)
    return false;
  const schemes = [
    "dav",
    "davs",
    "sftp",
    "smb",
    "ftp",
    "ftps",
    "afp",
    "nfs",
    "dav+sd",
    "davs+sd"
  ];
  if (schemes.indexOf(toLower(uri.slice(0, split))) < 0) return false;
  const rest = uri.slice(split + 3);
  const authority = rest.split("/")[0];
  if (!authority || toLower(rest).indexOf("%2f") >= 0) return false;
  try {
    const parts = decodeURIComponent(authority).split("@");
    if (
      parts.length > 2 ||
      (parts.length === 2 && parts[0].indexOf(":") >= 0) ||
      !parts[parts.length - 1]
    )
      return false;
    const decoded = decodeURIComponent(rest);
    for (let i = 0; i < decoded.length; i++)
      if (
        decoded.charCodeAt(i) < 32 ||
        decoded.charAt(i) === "\\" ||
        decoded.charCodeAt(i) === 127
      )
        return false;
    return uri.indexOf(" ") < 0;
  } catch {
    return false;
  }
}

// A share can start below the server root. Only construct ancestors within
// the most specific mount reported by the host, retaining the original URI.
export function mountedTrail(
  uri: string,
  devices: { uri?: string; name: string }[]
): { uri: string; name: string }[] {
  if (!serverAddress(uri)) return [];
  const end = uri.endsWith("/") ? uri.slice(0, -1) : uri;
  let root = "";
  let label = "";
  for (const device of devices) {
    const path = device.uri;
    if (!path) continue;
    const prefix = path.endsWith("/") ? path.slice(0, -1) : path;
    if (
      prefix.length > root.length &&
      (end === prefix || end.indexOf(prefix + "/") === 0)
    ) {
      root = prefix;
      label = device.name;
    }
  }
  if (!root) return [];
  if (root === end) return [{ uri, name: label }];
  const trail = [{ uri: root + "/", name: label }];
  let folder = root;
  for (const part of end.slice(root.length + 1).split("/")) {
    const name = decodeURIComponent(part);
    if (!name || name === "." || name === "..") return [];
    folder += "/" + part;
    trail.push({ uri: folder === end ? uri : folder, name });
  }
  return trail;
}

export function bookmarkAddress(path: string): boolean {
  return (
    path.charAt(0) === "/" ||
    path === "recent:///" ||
    path === "network:///" ||
    path === "computer:///" ||
    serverAddress(path)
  );
}

export function gtkBookmarks(text: string): { path: string; label: string }[] {
  const items: { path: string; label: string }[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const space = line.indexOf(" ");
    const uri = space < 0 ? line : line.slice(0, space);
    const path = serverAddress(uri) ? uri : localFilePath(uri);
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

export function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}
