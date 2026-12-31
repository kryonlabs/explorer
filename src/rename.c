#include <zx.h>

#define eq(a, b) zxv_equal(a, zx(b))
#define at(s, i) zx_method(s, "charAt", i)
#define slice(s, i, j) zx_method(s, "slice", i, j)
#define tail(s, i) zx_method(s, "slice", i)
#define lower(s) zx_method(s, "toLowerCase")
#define upper(s) zx_method(s, "toUpperCase")
#define indexOf(s, v) ((int)zx_number(zx_method(s, "indexOf", v)))
#define field(k) zx_get(rule, k)
#define flag(k) zx_truth(field(k))
#define mode(m) eq(field("mode"), m)
#define option(o) eq(field("option"), o)

// Leading dots belong to the basename. Only the single-item editor groups
// a short extension with the compression suffix following it.
static int boundary(Value name, int folder, int single) {
  int n = zx_length(name), last = 0, previous = 0;
  if (folder)
    return n;
  for (int i = 1; i < n; i++)
    if (eq(at(name, i), ".")) {
      previous = last;
      last = i;
    }
  if (!last || (single && last == n - 1))
    return n;
  if (single && previous && last - previous >= 3 && last - previous <= 6 &&
      indexOf(zx_list("gz", "bz2", "xz", "lzma", "lzo", "lrz", "z"),
              lower(tail(name, last + 1))) >= 0)
    return previous;
  return last;
}
Value stemLength(Value name, Value folder) {
  return zx(boundary(name, zx_truth(folder), 1));
}
// ZX consumes each selection request once across redraws.
static double selectionRequest;
Value renameSelection(Value name, Value folder) {
  selectionRequest += 1;
  return zx_join(zx_text(zx(selectionRequest)), " 0 ",
                 zx_text(stemLength(name, folder)), " 0");
}
Value expandedName(Value pattern, Value name, Value folder, Value ordinal) {
  int dot = boundary(name, zx_truth(folder), 0), start = 0;
  Value stem = slice(name, 0, dot), parts = zx_array();
  // Append literal spans without scanning braces introduced by a substitution.
  for (int i = 0; i + 2 < zx_length(pattern); i++) {
    if (!eq(at(pattern, i), "{"))
      continue;
    Value token = slice(pattern, i, i + 3), replacement;
    if (eq(token, "{n}"))
      replacement = stem;
    else if (eq(token, "{e}"))
      replacement = tail(name, dot);
    else if (eq(token, "{#}"))
      replacement = zx_text(ordinal);
    else if (eq(token, "{N}"))
      replacement = upper(stem);
    else if (eq(token, "{l}"))
      replacement = lower(stem);
    else
      continue;
    zx_method(parts, "push", slice(pattern, start, i));
    zx_method(parts, "push", replacement);
    start = i + 3;
    i += 2;
  }
  zx_method(parts, "push", tail(pattern, start));
  return zx_method(parts, "join", "");
}
Value renameRule(Value kind) {
  if (eq(kind, "Date"))
    return zx_props("mode", kind, "part", "Name", "first", "0", "second",
                    "%Y-%m-%d-", "option", "Modified");
  int number = eq(kind, "Number"), remove = eq(kind, "Remove");
  Value first = zx(number                         ? "1"
                   : remove || eq(kind, "Insert") ? "0"
                   : eq(kind, "Pattern")          ? "{n}-{#}{e}"
                                                  : "");
  return zx_props("mode", kind, "part", "Name", "first", first, "separator",
                  "-", "second", number || remove ? "1" : "", "option",
                  eq(kind, "Case") ? "Uppercase" : "Suffix");
}
#define alphabet zx("abcdefghijklmnopqrstuvwxyz")
Value letterStart(Value value) {
  return zx_bool(zx_length(value) == 1 && indexOf(alphabet, lower(value)) >= 0);
}
// Keep the nine-digit limit explicit and reject signs, whitespace and
// fractions.
static int natural(Value text) {
  int length = zx_length(text), value = 0;
  if (!length || length > 9)
    return -1;
  for (int i = 0; i < length; i++) {
    int d = indexOf(zx("0123456789"), at(text, i));
    if (d < 0)
      return -1;
    value = value * 10 + d;
  }
  return value;
}
static Value sequence(Value rule, int index) {
  Value first = field("first");
  if (zx_truth(letterStart(first))) {
    int n = indexOf(alphabet, lower(first)) + index + 1;
    Value result = zx("");
    while (n > 0) {
      n--;
      result = zx_join(at(alphabet, n % 26), result);
      n /= 26;
    }
    return eq(first, upper(first)) ? upper(result) : result;
  }
  Value number = zx_text(zx(natural(first) + (double)index));
  int width = natural(field("second"));
  while (zx_length(number) < width && zx_length(number) < 12)
    number = zx_join("0", number);
  return number;
}
#define regexp(name) zx_import("ziran/javascript/regexp.c", name)

// A C entry links the RegExp protocol explicitly, without a TS constructor.
static Value compilePattern;
static void initExpressions(void) {
  zx_call(regexp("installRegExp"));
  zx_call(regexp("installGroups"));
  zx_call(regexp("installExec"));
  zx_call(regexp("installFlags"));
  zx_call(regexp("installReplace"));
  zx_call(regexp("installTranslator"));
  compilePattern = regexp("newRegExp");
}

// Keep one compiled expression for the preview and the submitted batch.
static Value pattern, patternText;
static int insensitive;
static Value expression(Value rule) {
  Value source = field("first");
  int ignore = flag("ignoreCase");
  if (!zx_truth(pattern) || !zxv_equal(patternText, source) ||
      insensitive != ignore) {
    if (!zx_truth(compilePattern))
      initExpressions();
    Value compiled =
        zx_call(compilePattern, zx_list(source, ignore ? "giu" : "gu"));
    pattern = compiled;
    patternText = source;
    insensitive = ignore;
  }
  return pattern;
}
Value ruleProblem(Value rule) {
  Value first = field("first"), second = field("second");
  if (mode("Date")) {
    if (natural(first) < 0)
      return zx("Enter a nonnegative position.");
    if (!zx_truth(second))
      return zx("Enter a date format.");
    for (int i = 0; i < zx_length(second); i++) {
      if (!eq(at(second, i), "%"))
        continue;
      i++;
      if (i == zx_length(second) ||
          indexOf(zx("aAbBcCdeFgGhHIjklmMpPrRsSTuUVwWXyYzZ%"), at(second, i)) <
              0)
        return zx("Unknown date format. Try %F, %a, %B, %H%M or %% for a "
                  "percent sign.");
    }
  }
  if (mode("Replace")) {
    if (!zx_truth(first))
      return zx("Enter the text to find.");
    if (flag("regex") &&
        !zx_truth(zx_get(zx_protect(zxv_callback(expression), rule), 0)))
      return zx("Invalid regular expression.");
  }
  if (mode("Number") || mode("Remove") || mode("Insert")) {
    if (mode("Number") && zx_truth(letterStart(first)))
      return zx("");
    int a = natural(first), b = natural(second);
    if (a < 0)
      return zx(mode("Number")
                    ? "Start with a single letter A–Z or a number of up to "
                      "nine digits."
                    : "Enter a nonnegative whole number (up to nine digits).");
    if (mode("Remove") && flag("until")) {
      if (b < 0)
        return zx("Enter a nonnegative end position.");
      int backwards = flag("fromEnd");
      if (eq(field("until"), "end") == backwards &&
          (backwards ? a <= b : a >= b))
        return zx("Choose an end position after the start.");
      return zx("");
    }
    if (!mode("Insert") && b < 1)
      return zx("Enter a positive whole number.");
    if (mode("Number") && b > 12)
      return zx("Use at most 12 digits.");
  }
  return zx("");
}

// ZX string indices are UTF-16 offsets. A position in the editor counts a
// complete code point in either direction, including a paired surrogate.
static int code(Value text, int i) {
  return zx_number(zx_method(text, "charCodeAt", i));
}
static int advance(Value text, int i, int count, int back) {
  int n = zx_length(text);
  while (count-- > 0 && (back ? i > 0 : i < n)) {
    i += back ? -1 : 1;
    if (i > 0 && i < n) {
      int left = code(text, i - 1), right = code(text, i);
      if (left >= 0xd800 && left <= 0xdbff && right >= 0xdc00 &&
          right <= 0xdfff)
        i += back ? -1 : 1;
    }
  }
  return i;
}
Value offset(Value text, Value start, Value count, Value backwards) {
  return zx(
      advance(text, zx_number(start), zx_number(count), zx_truth(backwards)));
}
static Value titleCase(Value text) {
  Value out = zx_array();
  int start = 1;
  for (int i = 0; i < zx_length(text);) {
    int next = advance(text, i, 1, 0);
    Value c = slice(text, i, next);
    zx_method(out, "push", start ? upper(c) : lower(c));
    start = indexOf(zx(" -_."), c) >= 0;
    i = next;
  }
  return zx_method(out, "join", "");
}
static Value replaceLiteral(Value text, Value first, Value second,
                            int insensitive) {
  if (!insensitive)
    return zx_method(zx_method(text, "split", first), "join", second);
  Value parts = zx_array(), needle = lower(first);
  int start = 0, width = zx_length(first);
  for (int i = 0; i + width <= zx_length(text);) {
    if (eq(lower(slice(text, i, i + width)), needle)) {
      zx_method(parts, "push", slice(text, start, i));
      zx_method(parts, "push", second);
      i += width;
      start = i;
    } else
      i++;
  }
  zx_method(parts, "push", tail(text, start));
  return zx_method(parts, "join", "");
}
static Value transform(Value text, Value rule, int index) {
  if (mode("Number")) {
    Value number = sequence(rule, index), sep = field("separator");
    if (eq(sep, zxv_undefined()))
      sep = zx("-");
    if (option("Only"))
      return number;
    if (option("Text first"))
      return zx_join(sep, number);
    if (option("Text last"))
      return zx_join(number, sep);
    return option("Prefix") ? zx_join(number, sep, text)
                            : zx_join(text, sep, number);
  }
  if (mode("Case")) {
    if (option("Uppercase"))
      return upper(text);
    if (option("Lowercase"))
      return lower(text);
    if (option("Title case"))
      return titleCase(text);
    int end = advance(text, 0, 1, 0);
    return zx_join(upper(slice(text, 0, end)), lower(tail(text, end)));
  }
  Value first = field("first"), second = field("second");
  if (mode("Replace")) {
    if (!zx_truth(first))
      return text;
    if (flag("regex"))
      return zx_call(regexp("replaceOperand"), text,
                     zx_list(expression(rule), second),
                     zx_get(text, "replace"));
    return replaceLiteral(text, first, second, flag("ignoreCase"));
  }
  int back = flag("fromEnd"), n = zx_length(text),
      start = advance(text, back ? n : 0, natural(first), back), end = start;
  if (mode("Remove")) {
    if (flag("until")) {
      int right = eq(field("until"), "end");
      end = advance(text, right ? n : 0, natural(second), right);
      if (end <= start)
        return text;
    } else {
      end = advance(text, start, natural(second), back);
      if (end < start) {
        int tmp = end;
        end = start;
        start = tmp;
      }
    }
    return zx_join(slice(text, 0, start), tail(text, end));
  }
  if (flag("overwrite"))
    for (int i = 0; i < zx_length(second) && end < n;
         i = advance(second, i, 1, 0))
      end = advance(text, end, 1, 0);
  return zx_join(slice(text, 0, start), second, tail(text, end));
}
Value bulkName(Value name, Value folder, Value rule, Value index) {
  int i = zx_number(index);
  if (mode("Pattern"))
    return expandedName(field("first"), name, folder, zx(i + 1));
  if (eq(field("part"), "Full name"))
    return transform(name, rule, i);
  int dot = boundary(name, zx_truth(folder), 0);
  Value stem = slice(name, 0, dot);
  if (eq(field("part"), "Extension")) {
    if (dot == zx_length(name))
      return name;
    Value ext = transform(tail(name, dot + 1), rule, i);
    return zx_truth(ext) ? zx_join(stem, ".", ext) : stem;
  }
  return zx_join(transform(stem, rule, i), tail(name, dot));
}
