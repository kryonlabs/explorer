#include <zx.h>
#define eq(a, b) zxv_equal(a, zx(b))
#define lower(s) zx_call(zx_import("./model.c", "toLower"), s)
#define decode(s) zx_call(zx_import("./startup-host.c", "decodeName"), s)
#define at(s, i) zx_method(s, "charAt", i)
#define slice(s, a, b) zx_method(s, "slice", a, b)
#define rest(s, a) zx_method(s, "slice", a)
#define indexOf(s, c) ((int)zx_number(zx_method(s, "indexOf", c)))
#define trim(s) zx_method(s, "trim")
#define starts(s, p) zx_truth(zx_method(s, "startsWith", p))
#define ends(s, p) zx_truth(zx_method(s, "endsWith", p))
#define push(a, v) zx_method(a, "push", v)

// A remote authority must never turn into a local path. Validate delimiters
// before decoding so that escaped names cannot add path components.
Value localFilePath(Value uri) {
  Value prefix = lower(slice(uri, 0, 17));
  if (!starts(prefix, "file:"))
    return zx("");
  Value path = rest(uri, 5);
  if (eq(prefix, "file://localhost/"))
    path = rest(uri, 16);
  else if (starts(path, "///"))
    path = rest(path, 2);
  else if (starts(path, "//"))
    return zx("");
  if (!starts(path, "/") || indexOf(path, "?") >= 0 ||
      indexOf(path, "#") >= 0 || indexOf(lower(path), "%2f") >= 0)
    return zx("");
  Value decoded = decode(path);
  if (!zxv_is_string(decoded))
    return zx("");
  for (int i = 0; i < zx_length(decoded); i++)
    if (zx_number(zx_method(decoded, "charCodeAt", i)) == 0)
      return zx("");
  return decoded;
}

// Only persist reopenable server addresses without passwords or control bytes.
Value serverAddress(Value uri) {
  int split = indexOf(uri, "://");
  if (split < 1 || zx_length(uri) > 8192 || indexOf(uri, "?") >= 0 ||
      indexOf(uri, "#") >= 0 || indexOf(uri, " ") >= 0)
    return zx_bool(0);
  Value schemes = zx_list("dav", "davs", "sftp", "smb", "ftp", "ftps", "afp",
                          "nfs", "dav+sd", "davs+sd");
  if (indexOf(schemes, lower(slice(uri, 0, split))) < 0)
    return zx_bool(0);
  Value tail = rest(uri, split + 3),
        authority = zx_get(zx_method(tail, "split", "/"), 0);
  if (!zx_truth(authority) || indexOf(lower(tail), "%2f") >= 0)
    return zx_bool(0);
  Value host = decode(authority), decoded = decode(tail);
  if (!zx_truth(host) || !zx_truth(decoded))
    return zx_bool(0);
  Value parts = zx_method(host, "split", "@");
  int n = zx_length(parts);
  if (n > 2 || (n == 2 && indexOf(zx_get(parts, 0), ":") >= 0) ||
      !zx_truth(zx_get(parts, n - 1)))
    return zx_bool(0);
  for (int i = 0; i < zx_length(decoded); i++) {
    int code = zx_number(zx_method(decoded, "charCodeAt", i));
    if (code < 32 || code == 92 || code == 127)
      return zx_bool(0);
  }
  return zx_bool(1);
}
static Value withoutSlash(Value path) {
  return ends(path, "/") ? slice(path, 0, -1) : path;
}
// Build breadcrumbs only inside the most specific mounted share.
Value mountedTrail(Value uri, Value devices) {
  if (!zx_truth(serverAddress(uri)))
    return zx_array();
  Value end = withoutSlash(uri), root = zx(""), label = zx("");
  for (int i = 0; i < zx_length(devices); i++) {
    Value device = zx_get(devices, i), path = zx_get(device, "uri");
    if (!zx_truth(path))
      continue;
    Value prefix = withoutSlash(path);
    if (zx_length(prefix) > zx_length(root) &&
        (zxv_equal(end, prefix) || starts(end, zx_join(prefix, "/")))) {
      root = prefix;
      label = zx_get(device, "name");
    }
  }
  if (!zx_truth(root))
    return zx_array();
  if (zxv_equal(root, end))
    return zx_list(zx_props("uri", uri, "name", label));
  Value trail = zx_list(zx_props("uri", zx_join(root, "/"), "name", label)),
        folder = root;
  Value parts = zx_method(rest(end, zx_length(root) + 1), "split", "/");
  for (int i = 0; i < zx_length(parts); i++) {
    Value part = zx_get(parts, i), name = decode(part);
    if (!zx_truth(name) || eq(name, ".") || eq(name, ".."))
      return zx_array();
    folder = zx_join(folder, "/", part);
    push(trail,
         zx_props("uri", zxv_equal(folder, end) ? uri : folder, "name", name));
  }
  return trail;
}
Value bookmarkAddress(Value path) {
  return zx_bool(starts(path, "/") || eq(path, "recent:///") ||
                 eq(path, "network:///") || eq(path, "computer:///") ||
                 zx_truth(serverAddress(path)));
}
Value gtkBookmarks(Value text) {
  Value items = zx_array(), lines = zx_method(text, "split", "\n");
  for (int i = 0; i < zx_length(lines); i++) {
    Value line = trim(zx_get(lines, i));
    int space = indexOf(line, " ");
    Value uri = space < 0 ? line : slice(line, 0, space),
          path = zx_truth(serverAddress(uri)) ? uri : localFilePath(uri);
    if (zx_truth(path))
      push(items, zx_props("path", path, "label",
                           space < 0 ? zx("") : trim(rest(line, space + 1))));
  }
  return items;
}
// user-dirs.dirs is data. Expand only a leading $HOME and quoted escapes.
Value userFolders(Value text, Value home) {
  Value folders = zx_object(), lines = zx_method(text, "split", "\n");
  for (int i = 0; i < zx_length(lines); i++) {
    Value line = trim(zx_get(lines, i));
    int split = indexOf(line, "=");
    if (split < 0)
      continue;
    Value key = trim(slice(line, 0, split)),
          quoted = trim(rest(line, split + 1));
    if (!starts(key, "XDG_") || !ends(key, "_DIR") || !starts(quoted, "\""))
      continue;
    Value path = zx("");
    int pos = 1;
    if (starts(quoted, "\"$HOME/") || starts(quoted, "\"$HOME\"")) {
      path = home;
      pos = 6;
      if (eq(home, "/") && eq(at(quoted, pos), "/"))
        pos++;
    } else if (!eq(at(quoted, pos), "/"))
      continue;
    int start = pos;
    for (; pos < zx_length(quoted); pos++) {
      Value c = at(quoted, pos);
      if (eq(c, "\"") || eq(c, "$") || eq(c, "`"))
        break;
      if (eq(c, "\\")) {
        path = zx_join(path, slice(quoted, start, pos));
        pos++;
        start = indexOf(zx("\"\\$`"), at(quoted, pos)) < 0 ? pos - 1 : pos;
      }
    }
    Value tail = trim(rest(quoted, pos + 1));
    if (eq(at(quoted, pos), "\"") && (!zx_truth(tail) || starts(tail, "#")))
      zx_set(folders, key, zx_join(path, slice(quoted, start, pos)));
  }
  return folders;
}

Value encodeSegment(Value value) { return zxv_encode_component(value); }
