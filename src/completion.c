#include <zx.h>
#define eq(a, b) zxv_equal(a, zx(b))
#define starts(a, b) zx_truth(zx_method(a, "startsWith", b))
#define ends(a, b) zx_truth(zx_method(a, "endsWith", b))
#define address(fn, s) zx_call(zx_import("./locations.c", fn), s)
#define slash(s)                                                               \
  ((int)zx_number(zx_call(zx_import("./model.c", "lastOf"), s, "/")))

static int isAddress(Value text) {
  int scheme = zx_number(zx_method(text, "indexOf", "://"));
  return eq(zx_method(zx_method(text, "slice", 0, 5), "toLowerCase"),
            "file:") ||
         (scheme > 0 && zx_number(zx_method(text, "indexOf", "/")) > scheme);
}
static Value trimSlash(Value text) {
  return ends(text, "/") ? zx_method(text, "slice", 0, -1) : text;
}
// Only follow recorded mount ancestors. The host may mount a subdirectory.
static Value relativePath(Value text, Value parent, Value parents) {
  Value path = zx(""), parts = zx_method(text, "split", "/");
  for (int i = 0; i < zx_length(parts); i++) {
    Value part = zx_get(parts, i);
    if (!zx_truth(part) || eq(part, "."))
      continue;
    if (!eq(part, ".."))
      path = zx_join(path, "/", address("encodeSegment", part));
    else if (zx_truth(path))
      path = zx_method(path, "slice", 0, slash(path));
    else {
      parent = zx_get(parents, parent);
      if (!zx_truth(parent) || !zx_truth(address("serverAddress", parent)))
        return zx("");
    }
  }
  return zx_join(trimSlash(parent), path,
                 !zx_truth(path) || ends(text, "/") ? "/" : "");
}
static Value mountedParent(Value uri, Value parents) {
  Value parent = zx_method(uri, "slice", 0, slash(uri) + 1);
  if (zx_truth(zx_get(parents, parent)))
    return parent;
  parent = trimSlash(parent);
  return zx_truth(zx_get(parents, parent)) ? parent : zx("");
}
Value completionRequest(Value text, Value cwd, Value parents,
                        Value showHidden) {
  int mounted = zx_truth(zx_get(parents, cwd)), remote = isAddress(text);
  int relative = mounted && zx_truth(text) && !remote && !starts(text, "/") &&
                 !eq(text, "~") && !starts(text, "~/");
  Value local = remote ? address("localFilePath", text) : text;
  int network = relative || (remote && !zx_truth(local));
  Value uri = zx("");
  if (relative)
    uri = relativePath(text, cwd, parents);
  else if (mounted && remote && zx_truth(address("serverAddress", text)))
    uri = text;
  Value path = network ? uri : local;
  int cut = slash(path) + 1;
  Value fragment = zx_method(path, "slice", cut);
  Value request = zx_props("network", zx_bool(network), "relative",
                           zx_bool(relative), "remote", zx_bool(remote), "uri",
                           uri, "fileAddress", zx_bool(remote && !network));
  zx_set(request, "parent",
         zx_truth(uri) ? mountedParent(uri, parents) : zx(""));
  zx_set(request, "openParent",
         zx_truth(uri) ? mountedParent(trimSlash(uri), parents) : zx(""));
  zx_set(request, "prefix", zx_method(path, "slice", 0, cut));
  zx_set(request, "fragment", fragment);
  zx_set(request, "hidden",
         zx_bool(zx_truth(showHidden) || starts(fragment, ".")));
  return request;
}
Value serverMatches(Value request, Value items) {
  Value matches = zx_array(), uri = zx_get(request, "uri");
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), target = zx_get(item, "uri");
    if (!starts(target, uri))
      continue;
    if (!zx_truth(zx_get(request, "hidden")) &&
        zx_truth(zx_call(zx_import("./model.c", "isHidden"),
                         zx_get(item, "name"),
                         zx_bool(zx_truth(zx_get(item, "file"))))))
      continue;
    zx_method(matches, "push", target);
  }
  return matches;
}
// Match the final component without changing the spelling of its parent.
// Use the file model's Unicode case folding, retaining accent distinctions.
static Value folded(Value name) {
  return zx_call(zx_import("./model.c", "searchKey"), name, zx_bool(1),
                 zx_bool(0));
}
Value matchNames(Value names, Value request, Value text) {
  Value fragment = zx_get(request, "fragment"), key = folded(fragment),
        prefix = zx_get(request, "prefix"), list = zx_array();
  int file = zx_truth(zx_get(request, "fileAddress"));
  Value parent = file ? zx_method(text, "slice", 0, slash(text) + 1) : prefix;
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i);
    int exact = starts(name, fragment);
    if (!exact && !starts(folded(name), key))
      continue;
    if (file) {
      // A case fold may change length. Only append to the original encoded
      // fragment when it matches byte for byte.
      Value suffix =
          exact ? zx_method(name, "slice", zx_length(fragment)) : name;
      zx_method(list, "push",
                zx_join(exact ? text : parent,
                        address("encodeSegment", trimSlash(suffix)),
                        ends(suffix, "/") ? "/" : ""));
    } else
      zx_method(list, "push", zx_join(prefix, name));
  }
  return list;
}
Value browseMatches(Value key, Value list, int index, Value text,
                    Value request) {
  int count = zx_length(list);
  if (!count)
    return zx_props("index", -1);
  if (eq(key, "ArrowUp"))
    return zx_props("index", index <= 0 ? count - 1 : index - 1);
  if (eq(key, "ArrowDown"))
    return zx_props("index", (index + 1) % count);
  if (index >= 0 || count == 1)
    return zx_props("text", zx_get(list, index < 0 ? 0 : index), "clear",
                    zx_bool(1));
  Value shared = zx_get(list, 0);
  for (int i = 1; i < count; i++) {
    Value item = zx_get(list, i);
    int n = 0;
    while (n < zx_length(shared) && zxv_equal(zx_method(shared, "charAt", n),
                                              zx_method(item, "charAt", n)))
      n++;
    shared = zx_method(shared, "slice", 0, n);
  }
  if (zx_truth(zx_get(request, "relative")) && !starts(shared, text))
    return zx_props("index", 0);
  // A shared prefix can end inside a percent-encoded UTF-8 character.
  while (
      zx_length(shared) > zx_length(text) &&
      (zx_truth(zx_get(request, "fileAddress"))
           ? !zx_truth(address("localFilePath", shared))
           : isAddress(shared) && !zx_truth(address("serverAddress", shared))))
    shared = zx_method(shared, "slice", 0, -1);
  return zx_length(shared) > zx_length(text) ? zx_props("text", shared)
                                             : zx_props("index", 0);
}
