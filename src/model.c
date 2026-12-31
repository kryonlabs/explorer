#include <math.h>
#include <zx.h>

static Value provider;
void bindModel(Value bindings) { provider = bindings; }
#define host(key) zx_get(provider, key)
#define setting(key) zx_get(host(key), "value")
#define eq(a, b) zxv_equal(a, zx(b))
#define missing(a) zxv_equal(a, zxv_undefined())
#define push(a, v) zx_method(a, "push", v)
#define at(s, i) zx_method(s, "charAt", i)
#define code(s, i) ((int)zx_number(zx_method(s, "charCodeAt", i)))
#define character(n) zxv_char(n)
#define slice(s, i, j) zx_method(s, "slice", i, j)
#define indexOf(s, c) ((int)zx_number(zx_method(s, "indexOf", c)))
#define transform(s, m)                                                        \
  zx_call(zx_import("ziran/text/standards", "transform"), s, m)
#define typeOf(e) zx_call(zx_import("./file-type.c", "entryType"), e)
#define fs(r) zx_call(host("filesystem"), r)

Value joinPath(Value base, Value name) {
  return zx_join(base, eq(base, "/") ? "" : "/", name);
}
Value lastOf(Value text, Value token) {
  for (int i = zx_length(text) - 1; i >= 0; i--)
    if (eq(at(text, i), token))
      return zx(i);
  return zx(-1);
}
Value parentPath(Value path) {
  int cut = zx_number(lastOf(path, zx("/")));
  return cut <= 0 ? zx("/") : slice(path, 0, cut);
}
Value baseName(Value path) {
  return eq(path, "/")
             ? path
             : zx_method(path, "slice", zx_number(lastOf(path, zx("/"))) + 1);
}
Value hiddenNames(Value folder) {
  Value names = zx_object(), r = fs(zx_props("action", "text", "path",
                                             joinPath(folder, zx(".hidden"))));
  if (zx_truth(zx_get(r, "ok")) && zx_truth(zx_get(r, "text"))) {
    Value lines = zx_method(zx_get(r, "text"), "split", "\n");
    for (int i = 0; i < zx_length(lines); i++) {
      Value name = zx_get(lines, i);
      if (zx_truth(name))
        zx_set(names, zx_join("/", name), zx_bool(1));
    }
  }
  return names;
}
Value isHidden(Value name, Value file, Value names) {
  return zx_bool(
      zx_truth(zx_method(name, "startsWith", ".")) ||
      (zx_truth(file) && zx_truth(zx_method(name, "endsWith", "~"))) ||
      (zx_truth(names) && eq(zx_get(names, zx_join("/", name)), zx_bool(1))));
}
// Keep the link's identity and kind for operations, even when it opens a
// folder.
Value fileEntry(Value item, Value path) {
  Value kind = zx_get(item, "kind"),
        e = zx_props("kind", eq(kind, "directory") ? "dir"
                             : eq(kind, "file")    ? "file"
                                                   : "other");
  Value keys = zx_list("name", "size", "allocatedSize", "id", "revision",
                       "link", "mode", "owner", "group", "uid", "gid",
                       "created", "accessed", "changed", "links", "modified");
  for (int i = 0; i < zx_length(keys); i++) {
    Value k = zx_get(keys, i);
    zx_set(e, k, zx_get(item, k));
  }
  if (zx_truth(path) && zx_truth(zx_get(item, "link"))) {
    Value r = fs(zx_props("action", "linkTarget", "path", path, "expected",
                          zx_get(item, "revision"))),
          target = zx_get(r, "entry");
    if (zx_truth(zx_get(r, "ok")) && zx_truth(zx_get(r, "path")) &&
        zx_truth(target)) {
      zx_set(e, "targetPath", zx_get(r, "path"));
      zx_set(e, "targetFolder",
             zx_bool(eq(zx_get(target, "kind"), "directory")));
      zx_set(e, "targetRevision", zx_get(target, "revision"));
    }
  }
  return e;
}
Value sortedEntries(Value entries, Value mode, Value reverse);
Value directoryEntries(Value directory, Value trash, Value sort, Value reverse,
                       Value showHidden) {
  Value folder = zx_get(directory, "path"),
        items = zx_get(directory, "entries"), entries = zx_array();
  Value names = missing(showHidden) || zx_truth(showHidden) || zx_truth(trash)
                    ? zxv_undefined()
                    : hiddenNames(folder);
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), name = zx_get(item, "name");
    if (zx_truth(names) &&
        zx_truth(
            isHidden(name, zx_bool(eq(zx_get(item, "kind"), "file")), names)))
      continue;
    Value path = zx_truth(trash) || zx_truth(zx_get(item, "link"))
                     ? joinPath(folder, name)
                     : zxv_undefined();
    Value e = fileEntry(item, zx_truth(trash) ? zxv_undefined() : path);
    if (zx_truth(trash)) {
      Value info = fs(zx_props("action", "trashInfo", "path", path, "expected",
                               zx_get(item, "id"))),
            original = zx_get(info, "path");
      zx_set(e, "path", path);
      if (zx_truth(zx_get(info, "ok")) && !missing(original)) {
        zx_set(e, "deleted", zx_get(info, "deleted"));
        zx_set(e, "original", original);
        zx_set(e, "name", baseName(original));
      }
    }
    push(entries, e);
  }
  return missing(sort) ? entries : sortedEntries(entries, sort, reverse);
}
Value listDir(Value path, Value showHidden) {
  Value d =
      zx_call(host("openDirectory"), path, zx_props("hidden", showHidden));
  while (zx_truth(zx_get(d, "loading")))
    zx_call(host("tickDirectory"), d, 0);
  Value entries =
      directoryEntries(d, zx_bool(0), zxv_undefined(), zx_bool(0), showHidden);
  zx_call(host("closeDirectory"), d);
  Value error = zx_get(d, "error");
  return zx_props("ok", zx_bool(eq(error, "")), "entries", entries, "error",
                  error);
}

Value toLower(Value text) {
  Value out = zx("");
  int start = 0;
  for (int i = 0; i < zx_length(text); i++) {
    int c = code(text, i);
    if (c >= 65 && c <= 90) {
      out = zx_join(out, slice(text, start, i), character(c + 32));
      start = i + 1;
    }
  }
  return start ? zx_join(out, zx_method(text, "slice", start)) : text;
}
Value searchKey(Value value, Value accents, Value sensitive) {
  int ascii = 1;
  for (int i = 0; i < zx_length(value); i++)
    if (code(value, i) > 127) {
      ascii = 0;
      break;
    }
  if (ascii)
    return zx_truth(sensitive) ? value : toLower(value);
  Value folded = zx_truth(sensitive) ? value : transform(value, 4);
  if (zx_truth(accents))
    return transform(folded, 1);
  Value d = transform(folded, 0), text = zx("");
  int start = 0;
  for (int i = 0; i < zx_length(d); i++) {
    int c = code(d, i);
    if ((c >= 0x300 && c <= 0x36f) || (c >= 0x1ab0 && c <= 0x1aff) ||
        (c >= 0x1dc0 && c <= 0x1dff) || (c >= 0x20d0 && c <= 0x20ff) ||
        (c >= 0xfe20 && c <= 0xfe2f)) {
      text = zx_join(text, slice(d, start, i));
      start = i + 1;
    }
  }
  return transform(zx_join(text, zx_method(d, "slice", start)), 1);
}
static int matchRange(Value p, int i, int end, int c) {
  int neg = eq(at(p, i), "!") || eq(at(p, i), "^");
  if (neg)
    i++;
  while (i < end) {
    if (i + 2 < end && eq(at(p, i + 1), "-")) {
      if (c >= code(p, i) && c <= code(p, i + 2))
        return !neg;
      i += 3;
    } else {
      if (c == code(p, i))
        return !neg;
      i++;
    }
  }
  return neg;
}
static int advance(Value name, int i) {
  return zx_number(
      zx_call(zx_import("./rename.c", "offset"), name, i, 1, zx_bool(0)));
}
static Value glob(Value p, Value name, int ranges) {
  int i = 0, j = 0, star = -1, retry = 0, n = zx_length(p);
  while (j < zx_length(name)) {
    if (i < n) {
      Value t = at(p, i);
      if (eq(t, "*")) {
        star = i++;
        retry = j;
        continue;
      }
      if (eq(t, "?")) {
        i++;
        j = advance(name, j);
        continue;
      }
      if (ranges && eq(t, "[")) {
        int end = i + 1;
        while (end < n && !eq(at(p, end), "]"))
          end++;
        if (end < n && end > i + 1 &&
            matchRange(p, i + 1, end, code(name, j))) {
          i = end + 1;
          j++;
          continue;
        }
      } else if (eq(t, at(name, j))) {
        i++;
        j++;
        continue;
      }
    }
    if (star < 0)
      return zx_bool(0);
    i = star + 1;
    retry = advance(name, retry);
    j = retry;
  }
  while (i < n && eq(at(p, i), "*"))
    i++;
  return zx_bool(i == n);
}
Value matchPattern(Value pattern, Value name) {
  return glob(searchKey(pattern, zx_bool(1), zx_bool(0)),
              searchKey(name, zx_bool(1), zx_bool(0)), 1);
}
Value matchSelectionPattern(Value pattern, Value name, Value accents,
                            Value sensitive) {
  return glob(searchKey(pattern, accents, sensitive),
              searchKey(name, accents, sensitive), 0);
}
Value searchMatches(Value query, Value name, Value accents, Value sensitive) {
  Value key = searchKey(name, accents, sensitive);
  int open = indexOf(query, "[");
  if (indexOf(query, "*") >= 0 || indexOf(query, "?") >= 0 ||
      (open >= 0 && indexOf(query, "]") > open))
    return glob(query, key, 1);
  Value words = zx_method(query, "split", " ");
  for (int i = 0; i < zx_length(words); i++)
    if (indexOf(key, zx_get(words, i)) < 0)
      return zx_bool(0);
  return zx_bool(1);
}
Value canReadImage(Value e) {
  return zx_bool(eq(zx_get(e, "kind"), "file") &&
                 zx_number(zx_get(e, "size")) <=
                     zx_number(setting("thumbnailLimit")) * 1048576 &&
                 eq(typeOf(e), "Image"));
}
Value showThumbnail(Value e) {
  return zx_truth(setting("thumbnails")) ? canReadImage(e) : zx_bool(0);
}
Value byteCount(Value size) {
  return eq(size, 1) ? zx("1 byte")
                     : zx_join(zx_text(zx(floor(zx_number(size)))), " bytes");
}
Value formatSize(Value size) {
  int binary = zx_truth(setting("binarySizes")), base = binary ? 1024 : 1000,
      unit = 0;
  double value = zx_number(size);
  if (value < base)
    return byteCount(size);
  Value units = binary ? zx_list("bytes", "KiB", "MiB", "GiB", "TiB", "PiB")
                       : zx_list("bytes", "kB", "MB", "GB", "TB", "PB");
  while (value >= base && unit < 5) {
    value /= base;
    unit++;
  }
  double tenths = floor(value * 10 + 0.5), whole = floor(tenths / 10);
  return zx_join(zx_text(zx(whole)), ".", zx_text(zx(tenths - whole * 10)), " ",
                 zx_get(units, unit));
}
Value propertySize(Value size) {
  Value label = formatSize(size);
  if (eq(label, byteCount(size)))
    return label;
  Value digits = zx_text(size), out = zx("");
  int n = zx_length(digits);
  for (int i = 0; i < n; i++)
    out = zx_join(out, i && (n - i) % 3 == 0 ? "," : "", at(digits, i));
  return zx_join(label, " (", out, " bytes)");
}
Value addAllocation(Value total, Value bytes) {
  if (missing(total) || missing(bytes))
    return zxv_undefined();
  double sum = zx_number(total) + zx_number(bytes);
  return sum > 9007199254740991.0 ? zxv_undefined() : zx(sum);
}
void appendSizes(Value lines, Value size, Value allocated, Value partial) {
  if (!missing(size))
    push(lines, zx_join(zx_truth(partial) ? "Partial size: " : "Size: ",
                        propertySize(size)));
  if (!zx_truth(partial) && !missing(allocated))
    push(lines, zx_join("Size on disk: ", propertySize(allocated)));
}

// Encode significant digit lengths before digits. Delay zero padding until
// after the complete name so extensions still decide otherwise equal runs.
static int digit(int c) { return c >= 48 && c <= 57; }
static Value naturalKey(Value value, Value sensitive) {
  Value name = searchKey(value, zx_bool(1), sensitive), key = zx(""),
        padding = zx("");
  int i = 0, n = zx_length(name);
  while (i < n) {
    int c = code(name, i);
    if (c == 46) {
      key = zx_join(key, character(2));
      i++;
      continue;
    }
    if (c <= 5) {
      key = zx_join(key, character(5), at(name, i));
      i++;
      continue;
    }
    int start = i;
    if (!digit(c)) {
      int nonAscii = 0;
      while (i < n) {
        c = code(name, i);
        if (c <= 5 || c == 46 || digit(c))
          break;
        if (c > 127)
          nonAscii = 1;
        i++;
      }
      Value text = slice(name, start, i),
            base = nonAscii ? searchKey(text, zx_bool(0), zx_bool(1)) : text;
      key = eq(text, base) ? zx_join(key, text)
                           : zx_join(key, base, character(4), text);
      continue;
    }
    while (i < n && digit(code(name, i)))
      i++;
    int first = start;
    while (first < i - 1 && code(name, first) == 48)
      first++;
    if (first > start)
      padding = zx_join(padding, character(64 + first - start));
    key = zx_join(key, character(3), character(64 + i - first),
                  slice(name, first, i));
  }
  return zx_truth(padding) ? zx_join(key, character(1), padding) : key;
}
static int folder(Value e) {
  return eq(zx_get(e, "kind"), "dir") || zx_truth(zx_get(e, "targetFolder"));
}
static double numberOrZero(Value v) { return zx_truth(v) ? zx_number(v) : 0; }
static double sortNumber(Value e, Value mode) {
  if (eq(mode, "size") && folder(e))
    return 0;
  if (eq(mode, "permissions"))
    return ((int)numberOrZero(zx_get(e, "mode"))) & 4095;
  if (eq(mode, "size") || eq(mode, "links") || eq(mode, "deleted") ||
      eq(mode, "created") || eq(mode, "accessed") || eq(mode, "changed") ||
      eq(mode, "modified"))
    return numberOrZero(zx_get(e, mode));
  return 0;
}
static Value sortText(Value e, Value mode, Value sensitive) {
  Value text = zx("");
  if (eq(mode, "owner") || eq(mode, "group")) {
    text = zx_get(e, mode);
    if (!zx_truth(text))
      text = zx_text(
          zx(numberOrZero(zx_get(e, eq(mode, "owner") ? "uid" : "gid"))));
  } else if (eq(mode, "type"))
    text = folder(e) ? zx("Folder") : typeOf(e);
  else if (eq(mode, "extension") && !folder(e))
    text = zx_call(zx_import("./file-type.c", "extension"), zx_get(e, "name"));
  else if (eq(mode, "location")) {
    Value path = zx_get(e, "path");
    text = parentPath(zx_truth(path) ? path : zx(""));
  } else if (eq(mode, "original"))
    text = zx_get(e, "original");
  return zx_truth(text) ? naturalKey(text, sensitive) : zx("");
}
static int compareText(Value a, Value b) {
  if (zxv_equal(a, b))
    return 0;
  return zx_truth(
             zx_call(zx_import("ziran/javascript/operators", "less"), a, b))
             ? -1
             : 1;
}
static double compareRows(double direction, Value a, Value b) {
  double group = zx_number(zx_get(a, "group")) - zx_number(zx_get(b, "group"));
  if (group)
    return group;
  double amount =
      zx_number(zx_get(a, "amount")) - zx_number(zx_get(b, "amount"));
  if (amount)
    return amount < 0 ? -direction : direction;
  int result = compareText(zx_get(a, "type"), zx_get(b, "type"));
  if (!result)
    result = compareText(zx_get(a, "name"), zx_get(b, "name"));
  if (!result)
    result = compareText(zx_get(zx_get(b, "entry"), "name"),
                         zx_get(zx_get(a, "entry"), "name"));
  return result * direction;
}
Value sortedEntries(Value entries, Value mode, Value reverse) {
  Value rows = zx_array(), sensitive = setting("caseSensitive");
  int group = zx_truth(setting("foldersFirst"));
  for (int i = 0; i < zx_length(entries); i++) {
    Value e = zx_get(entries, i);
    push(rows,
         zx_props("entry", e, "group", group && folder(e) ? 0 : 1, "name",
                  naturalKey(zx_get(e, "name"), sensitive), "type",
                  sortText(e, mode, sensitive), "amount", sortNumber(e, mode)));
  }
  zx_method(rows, "sort", zx_bind(compareRows, zx_truth(reverse) ? -1 : 1));
  for (int i = 0; i < zx_length(rows); i++)
    zx_set(rows, i, zx_get(zx_get(rows, i), "entry"));
  return rows;
}
Value permissions(Value mode) {
  if (missing(mode))
    return zx("");
  int bits = zx_number(mode);
  Value result = zx("");
  for (int i = 0; i < 9; i++) {
    int enabled = bits & (256 >> i);
    if (i % 3 == 2 && (bits & (2048 >> (i / 3))))
      result = zx_join(result,
                       i == 8 ? (enabled ? "t" : "T") : (enabled ? "s" : "S"));
    else
      result = zx_join(result, enabled ? at(zx("rwx"), i % 3) : zx("-"));
  }
  return result;
}
// Compare local calendar days across leap days and DST changes.
static double calendarDay(Value date) {
  double m = zx_number(zx_get(date, "month")),
         y = zx_number(zx_get(date, "year"));
  if (m <= 2) {
    y--;
    m += 9;
  } else
    m -= 3;
  return 365 * y + floor(y / 4) - floor(y / 100) + floor(y / 400) +
         floor((153 * m + 2) / 5) + zx_number(zx_get(date, "day"));
}
static Value two(Value v) {
  return zx_join(zx_number(v) < 10 ? "0" : "", zx_text(v));
}
#define zone(pattern) zx_call(host("zoneDate"), pattern, seconds)
Value modifiedLabel(Value seconds) {
  if (missing(seconds))
    return zx("");
  int style = zx_number(setting("dateFormat"));
  if (style == 4 || style == 5 || style == 8) {
    double now = floor(zx_number(zx_call(host("now"))) / 1000);
    double age = calendarDay(zx_call(host("localTime"), now)) -
                 calendarDay(zx_call(host("localTime"), seconds));
    if (age >= 0 && age < 7) {
      Value day = age == 0   ? zx("Today")
                  : age == 1 ? zx("Yesterday")
                             : zone("%A");
      return style == 4 ? day : zx_join(day, " at ", zone("%H:%M"));
    }
  }
  Value pattern = style == 3 || style == 8
                      ? setting("customDate")
                      : zx(style == 4   ? "%x"
                           : style == 5 ? "%x %H:%M"
                           : style == 6 ? "%A, %B %d, %Y %H:%M:%S"
                           : style == 7 ? "%FT%T%z"
                                        : "");
  if (zx_truth(pattern)) {
    Value formatted = zone(pattern);
    return zxv_is_string(formatted) ? formatted : zx("");
  }
  Value d = zx_call(host("localTime"), seconds), m = two(zx_get(d, "month")),
        day = two(zx_get(d, "day")), y = zx_text(zx_get(d, "year"));
  Value date = style == 1   ? zx_join(day, "/", m, "/", y)
               : style == 2 ? zx_join(m, "/", day, "/", y)
                            : zx_join(y, "-", m, "-", day);
  return zx_join(date, " ", two(zx_get(d, "hour")), ":",
                 two(zx_get(d, "minute")));
}
