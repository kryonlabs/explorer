#include <zx.h>
#define eq(a, b) zxv_equal(a, zx(b))
#define len(v) ((int)zxv_length(v))
#define has(v, s) (zx_number(zx_method(v, "indexOf", s)) >= 0)
#define model(name) zx_import("./model.c", name)

Value actionTarget(Value entry, Value path, Value types) {
  Value kind = zx_call(zx_import("./file-type.c", "entryType"), entry);
  Value type = eq(kind, "Text document") ? zx("Text")
               : has(types, kind)        ? kind
                                         : zx("Other");
  return zx_props("name", zx_get(entry, "name"), "path", path, "type", type);
}

// Only template characters participate in quoting. Never parse file data as
// command text, including when the file name contains quotes or percent signs.
static Value expand(Value command, Value items, int requirePlural) {
  int multiple = 0, started = 0, plural = 0;
  Value args = zx_array(), quote = zx(""), word = zx("");
  int n = len(command);
  for (int i = 0; i <= n; i++) {
    Value c = zx_method(command, "charAt", i);
    if (i == n || (!zx_truth(quote) && has(zx(" \t\n"), c))) {
      if (zx_truth(quote))
        return zx_array();
      if (started && !plural)
        zx_method(args, "push", word);
      if (len(args) > 512)
        return zx_array();
      started = plural = 0;
      word = zx("");
    } else if (zxv_equal(c, quote))
      quote = zx("");
    else if (!zx_truth(quote) && (eq(c, "\"") || eq(c, "'"))) {
      quote = c;
      started = 1;
    } else {
      if (plural)
        return zx_array();
      started = 1;
      if (eq(c, "\\") && !eq(quote, "'")) {
        if (++i >= n)
          return zx_array();
        word = zx_join(word, zx_method(command, "charAt", i));
      } else if (!eq(c, "%"))
        word = zx_join(word, c);
      else {
        if (++i >= n)
          return zx_array();
        Value code = zx_method(command, "charAt", i);
        if (eq(code, "%")) {
          word = zx_join(word, "%");
          continue;
        }
        if (!len(args) || !len(items) || !has(zx("fFdDnN"), code))
          return zx_array();
        plural = has(zx("FDN"), code);
        if (plural && (zx_truth(word) || len(items) > 512 - len(args)))
          return zx_array();
        if (plural)
          multiple = 1;
        for (int j = 0; j < (plural ? len(items) : 1); j++) {
          Value item = zx_get(items, j), value = zx_get(item, "path");
          if (has(zx("nN"), code))
            value = zx_get(item, "name");
          else if (has(zx("dD"), code))
            value = zx_call(model("parentPath"), value);
          if (plural)
            zx_method(args, "push", value);
          else
            word = zx_join(word, value);
        }
      }
    }
  }
  if ((requirePlural || len(items) > 1) && !multiple)
    return zx_array();
  return zx_truth(zx_get(args, 0)) ? args : zx_array();
}
Value actionArgs(Value command, Value items) {
  return expand(command, items, 0);
}

static int countMatches(Value range, int count) {
  if (!zx_truth(range))
    return 1;
  Value parts = zx_method(range, "split", "-");
  if (len(parts) > 2 || eq(range, "-"))
    return 0;
  for (int i = 0; i < len(range); i++)
    if (!has(zx("0123456789-"), zx_method(range, "charAt", i)))
      return 0;
  Value first = zx_get(parts, 0), last = zx_get(parts, 1);
  double min = zx_truth(first) ? zx_number(first) : 1;
  double max = len(parts) == 1  ? min
               : zx_truth(last) ? zx_number(last)
                                : 2147483647;
  return min >= 1 && min <= max && (!count || (count >= min && count <= max));
}
static int matches(Value action, Value items) {
  if (!len(items) || !countMatches(zx_get(action, "range"), len(items)))
    return 0;
  if (len(items) > 1 &&
      !len(expand(zx_get(action, "command"), zx_list(zx_get(items, 0)), 1)))
    return 0;
  Value patterns = zx_method(zx_get(action, "patterns"), "split", ";");
  for (int i = 0; i < len(items); i++) {
    Value item = zx_get(items, i);
    if (!has(zx_get(action, "types"), zx_get(item, "type")))
      return 0;
    int match = 0;
    for (int j = 0; j < len(patterns); j++)
      if (zx_truth(zx_call(model("matchPattern"),
                           zx_method(zx_get(patterns, j), "trim"),
                           zx_get(item, "name")))) {
        match = 1;
        break;
      }
    if (!match)
      return 0;
  }
  return 1;
}
Value actionMatches(Value action, Value items) {
  return zx_bool(matches(action, items));
}
Value folderActions(Value actions) {
  Value list = zx_array();
  for (int i = 0; i < len(actions); i++) {
    Value a = zx_get(actions, i);
    if (has(zx_get(a, "types"), "Folder") &&
        countMatches(zx_get(a, "range"), 1))
      zx_method(list, "push", a);
  }
  return list;
}
Value actionMenu(Value actions, Value selection, Value group) {
  Value result = zx_array(), seen = zx_array();
  Value prefix = zx_truth(group) ? zx_join(group, "/") : zx("");
  for (int i = 0; i < len(actions); i++) {
    Value a = zx_get(actions, i), path = zx_get(a, "submenu");
    if (!zx_truth(path))
      path = zx("");
    int direct = zxv_equal(path, group);
    if (!direct && !zx_truth(zx_method(path, "startsWith", prefix)))
      continue;
    if (!matches(a, selection))
      continue;
    if (direct) {
      Value label = zx_get(a, "name"), shortcut = zx_get(a, "shortcut");
      if (zx_truth(shortcut))
        label = zx_join(label, "  ", shortcut);
      zx_method(result, "push",
                zx_props("id", zx_join("custom-", zx_text(i)), "label", label,
                         "icon", zx_get(a, "icon"), "description",
                         zx_get(a, "description")));
    } else {
      Value child = zx_get(
          zx_method(zx_method(path, "slice", len(prefix)), "split", "/"), 0);
      if (has(seen, child))
        continue;
      zx_method(seen, "push", child);
      zx_method(result, "push",
                zx_props("id", "submenu", "label", zx_join(child, "  ›"),
                         "group", zx_join(prefix, child)));
    }
  }
  return result;
}
Value actionProblem(Value a) {
  Value icon = zx_get(a, "icon"), shortcut = zx_get(a, "shortcut"),
        submenu = zx_get(a, "submenu"), name = zx_get(a, "name");
  if (zx_truth(icon)) {
    Value allowed =
        zx("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.");
    if (len(icon) > 255 || zx_truth(zx_method(icon, "startsWith", ".")))
      return zx("Enter a theme icon name.");
    for (int i = 0; i < len(icon); i++)
      if (!has(allowed, zx_method(icon, "charAt", i)))
        return zx("Use an icon name such as document-open, without a path.");
  }
  if (zx_truth(shortcut) &&
      !zx_truth(
          zx_call(zx_import("./shortcuts.c", "keyCombination"), shortcut)))
    return zx("Choose a function key, Ctrl or Alt with a letter, or Ctrl with "
              "a digit.");
  if (zx_truth(submenu)) {
    Value parts = zx_method(submenu, "split", "/");
    for (int i = 0; i < len(parts); i++)
      if (!zx_truth(zx_method(zx_get(parts, i), "trim")))
        return zx("Enter a name for each submenu, separated by a slash.");
  }
  if (!zx_truth(zx_method(name, "trim")))
    return zx("Enter a name.");
  if (zx_truth(zx_get(a, "startup")) && len(name) > 255)
    return zx("Use a shorter name for startup notification.");
  Value sample = zx_props("name", "file", "path", "/file", "type", "Other");
  if (!len(expand(zx_get(a, "command"), zx_list(sample), 0)))
    return zx("Check the program, quotes and substitutions. Use plural codes "
              "as separate arguments.");
  if (!zx_truth(zx_method(zx_get(a, "patterns"), "trim")) ||
      !zx_truth(zx_get(a, "types")))
    return zx("Enter a pattern and select at least one type.");
  return countMatches(zx_get(a, "range"), 0)
             ? zx("")
             : zx("Enter a positive count or range such as 2-5.");
}

// Reserve existing toolbar IDs before assigning IDs to older saved actions.
Value identifyActions(Value list) {
  Value used = zx_array(), result = zx_array();
  for (int i = 0; i < len(list); i++)
    zx_method(used, "push", zx_get(zx_get(list, i), "id"));
  int next = 1;
  for (int i = 0; i < len(list); i++) {
    Value item = zx_get(list, i);
    if (!zx_truth(zx_get(item, "id"))) {
      while (has(used, zx_text(next)))
        next++;
      Value keys = zxv_keys(item), copy = zx_object();
      for (int j = 0; j < len(keys); j++) {
        Value k = zx_get(keys, j);
        zx_set(copy, k, zx_get(item, k));
      }
      zx_set(copy, "id", zx_text(next));
      next++;
      item = copy;
    }
    zx_method(result, "push", item);
  }
  return result;
}
static int validFields(Value item, Value fields, int optional) {
  for (int i = 0; i < len(fields); i++) {
    Value field = zx_get(item, zx_get(fields, i));
    if (!zxv_is_string(field) &&
        !(optional && zxv_equal(field, zxv_undefined())))
      return 0;
  }
  return 1;
}
Value decodeActions(Value text) {
  Value parsed = zxv_json_parse_safe(text), saved = zx_get(parsed, "value"),
        list = zx_array();
  if (!zx_truth(zx_get(parsed, "ok")) || !zxv_is_array(saved))
    return list;
  Value required = zx_list("name", "command", "types", "patterns", "range");
  Value optional = zx_list("id", "submenu", "icon", "description", "shortcut");
  for (int i = 0; i < len(saved); i++) {
    Value item = zx_get(saved, i);
    if (zxv_value_type(item) != ZXV_OBJECT || !validFields(item, required, 0) ||
        !validFields(item, optional, 1))
      continue;
    Value startup = zx_get(item, "startup");
    if (!zxv_equal(startup, zxv_undefined()) &&
        zxv_value_type(startup) != ZXV_BOOLEAN)
      continue;
    if (!zx_truth(actionProblem(item)))
      zx_method(list, "push", item);
  }
  return identifyActions(list);
}
