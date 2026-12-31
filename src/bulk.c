#include <zx.h>
#define G zx_get
#define S zx_set
#define yes(o, k) zx_truth(G(o, k))
#define eq(a, b) zxv_equal(a, zx(b))
#define push(a, b) zx_method(a, "push", b)
#define has(a, b) (zx_number(zx_method(a, "indexOf", b)) >= 0)
#define gtk(n) zx_import("ziran/gtk3/view.c", n)
#define call(n, ...) zx_call(G(host, n), __VA_ARGS__)
#ifndef node
#define node(t, p, c) zx_element(t, p, c)
#define surface(t, p) zx_call(zx_import("ziran/ui/surfaces.c", t), p)
#endif
#define BATCH 5
#define PAGE 6
static Value host;
#define state G(host, "state")
#define get(k) G(state, k)
#define put(k, v) S(state, k, v)
#define rule get("rule")
#define field(k) G(rule, k)
#define mode(m) eq(field("mode"), m)
#define changed() zx_call(G(host, "refresh"))
#define effect(k, v) call("effect", k, v)
static Value modes(void) {
  return zx_list("Number", "Case", "Insert", "Remove", "Replace", "Pattern",
                 "Date");
}
static Value copyObject(Value src) {
  Value dest = zx_object(), keys = zxv_keys(src);
  for (int i = 0; i < zx_length(keys); i++) {
    Value k = G(keys, i);
    S(dest, k, G(src, k));
  }
  return dest;
}
static Value without(Value list, Value path) {
  Value out = zx_array();
  for (int i = 0; i < zx_length(list); i++)
    if (!eq(G(list, i), path))
      push(out, G(list, i));
  return out;
}
static void resetPreview(void) {
  put("problem", "");
  put("focus", zx_bool(0));
}
static void editRows(Value op, int index) {
  Value items = get("items"), paths = get("paths"), marked = get("marked"),
        next = zx_array(), sources = zx_array();
  int delta = eq(op, "up")     ? -1
              : eq(op, "down") ? 1
                               : 0,
      n = zx_length(items), page = zx_number(get("page"));
  if (delta && (index + delta < 0 || index + delta >= n))
    return;
  // Ctrl+A followed by Delete must stay linear even across many pages.
  Value excluded = zx_object();
  if (eq(op, "marked"))
    for (int i = 0; i < zx_length(marked); i++)
      S(excluded, G(marked, i), zx_bool(1));
  for (int i = 0; i < n; i++) {
    int j = i == index ? i + delta : i == index + delta ? index : i;
    Value path = G(paths, j);
    if (eq(op, "clear") || (eq(op, "exclude") && i == index) ||
        yes(excluded, path))
      continue;
    push(next, G(items, j));
    push(sources, path);
  }
  if (eq(op, "exclude"))
    marked = without(marked, G(paths, index));
  if (eq(op, "marked") || eq(op, "clear"))
    marked = zx_array();
  if (delta || eq(op, "exclude"))
    page = (index + delta) / BATCH;
  int last = zx_length(next) ? (zx_length(next) - 1) / BATCH : 0;
  put("page", page < last ? page : last);
  put("items", next);
  put("paths", sources);
  put("marked", marked);
  resetPreview();
}
static Value rowKey(Value index, Value event) {
  if (yes(event, "ctrlKey") &&
      eq(zx_method(G(event, "key"), "toLowerCase"), "a"))
    put("marked", zx_method(get("paths"), "slice"));
  else if (eq(G(event, "key"), "Delete"))
    editRows(zx_length(get("marked")) ? zx("marked") : zx("exclude"),
             zx_number(index));
  else
    return zx_bool(0);
  changed();
  return zx_bool(1);
}
static void dispatch(Value data) {
  Value op = G(data, 0), arg = G(data, 1);
  if (eq(op, "page"))
    put("page", arg);
  else if (eq(op, "mark")) {
    Value marked = get("marked");
    if (has(marked, arg))
      put("marked", without(marked, arg));
    else
      push(marked, arg);
  } else if (eq(op, "mode")) {
    if (mode(arg))
      return;
    Value drafts = get("drafts"), part = field("part");
    S(drafts, field("mode"), rule);
    Value next = G(drafts, arg);
    if (!zx_truth(next))
      next = call("renameRule", arg);
    S(next, "part", part);
    put("rule", next);
    resetPreview();
  } else if (eq(op, "part") || eq(op, "option") || eq(op, "until")) {
    S(rule, op, arg);
    resetPreview();
  } else if (eq(op, "toggle")) {
    S(rule, arg, zx_bool(!yes(rule, arg)));
    resetPreview();
  } else if (has(zx_list("up", "down", "exclude", "clear", "marked"), op))
    editRows(op, zx_number(arg));
  else {
    effect(op, arg);
    return;
  }
  changed();
}
#define action(op, arg) zx_bind(dispatch, zx_list(op, arg))
static void input(Value key, Value text) {
  if (yes(state, "picker"))
    put(key, text);
  else {
    S(rule, key, text);
    resetPreview();
  }
  changed();
}
static Value button(Value label, Value handler, Value props) {
  S(props, "onClick", handler);
  return node("button", props, zx_list(label));
}
#define btn(label, handler) button(zx(label), handler, zx_object())
#define disabled(v) zx_props("disabled", zx_bool(v))
#define row(kids) node("div", zx_props("className", "explorer-batch-row"), kids)
#define actions(kids)                                                          \
  node("div", zx_props("className", "explorer-dialog-actions"), kids)
#define line(text)                                                             \
  node("p", zx_props("className", "explorer-modal-line"), zx_list(text))
static Value toggle(Value label, int active, Value handler, Value props) {
  Value widget = zx_call(gtk("gtk_toggle_button_new_with_label"), label);
  zx_call(gtk("gtk_toggle_button_set_active"), widget, zx_bool(active));
  S(props, "aria-pressed",
    zx_call(gtk("gtk_toggle_button_get_active"), widget));
  return button(zx_call(gtk("gtk_button_get_label"), widget), handler, props);
}
static Value choices(Value labels, Value key) {
  Value children = zx_array();
  for (int i = 0; i < zx_length(labels); i++) {
    Value label = G(labels, i);
    int active = eq(label, field(key));
    push(children, toggle(active ? zx_join("✓ ", label) : label, active,
                          action(key, label), zx_object()));
  }
  return node("div",
              zx_props("className", "explorer-dialog-actions", "style",
                       "flex-wrap:wrap"),
              children);
}
static Value flagButton(Value label, Value key) {
  int active = yes(rule, key);
  return toggle(active ? zx_join("✓ ", label) : label, active,
                action("toggle", key), zx_object());
}
static Value editor(Value key, Value label) {
  return node("input",
              zx_props("id", zx_join("explorer-bulk-", key), "aria-label",
                       label, "value", yes(rule, key) ? field(key) : zx(""),
                       "onInput", zx_bind(input, key)),
              zx_array());
}
static Value controls(void) {
  if (mode("Case"))
    return choices(
        zx_list("Uppercase", "Lowercase", "Capitalize", "Title case"),
        zx("option"));
  int number = mode("Number"), regex = yes(rule, "regex");
  Value until = field("until");
  Value first =
      zx(number            ? "Start at · number or letter (a–z, A–Z)"
         : mode("Pattern") ? "Pattern · {n} name · {N} upper · {l} lower · {#} "
                             "number · {e} extension"
         : mode("Replace") ? (regex ? "Find regular expression" : "Find text")
         : yes(rule, "fromEnd") ? "Position from end (0 is the end)"
                                : "Position (0 is the start)");
  Value second =
      zx(mode("Date") ? "Format · %F date · %a weekday · %B month · %H%M%S time"
         : number     ? "Minimum digits"
         : mode("Replace")
             ? (regex ? "Replace all with · $1, $2 for captured groups"
                      : "Replace all with")
         : mode("Remove")
             ? (eq(until, "end")     ? "End position from end (0 is the end)"
                : eq(until, "start") ? "End position from start (exclusive)"
                                     : "Characters to remove")
             : "Text to insert");
  Value kids = zx_list(line(first), editor(zx("first"), first));
  push(kids,
       node("div",
            zx_props("when",
                     zx_bool(!mode("Pattern") &&
                             !(number &&
                               zx_truth(call("letterStart", field("first")))))),
            zx_list(line(second), editor(zx("second"), second))));
  if (mode("Date"))
    push(kids, choices(zx_list("Modified", "Created", "Accessed", "Current"),
                       zx("option")));
  if (mode("Date") || mode("Insert") || mode("Remove")) {
    Value tools = zx_list(
        flagButton(zx(zx_truth(until) ? "Start from end" : "Count from end"),
                   zx("fromEnd")));
    if (mode("Remove"))
      push(tools,
           button(
               zx(eq(until, "start") ? "To position from start"
                  : eq(until, "end") ? "To position from end"
                                     : "By character count"),
               action("until", !zx_truth(until)     ? zx("start")
                               : eq(until, "start") ? zx("end")
                                                    : zxv_undefined()),
               zx_props("title",
                        "Choose a count or an end position for the removal")));
    if (mode("Insert"))
      push(tools, flagButton(zx("Overwrite"), zx("overwrite")));
    push(kids, actions(tools));
  }
  if (mode("Replace"))
    push(kids,
         actions(zx_list(flagButton(zx("Regular expression"), zx("regex")),
                         flagButton(zx("Ignore case"), zx("ignoreCase")))));
  if (number) {
    Value label =
        zx(eq(field("option"), "Text first") || eq(field("option"), "Text last")
               ? "Text"
               : "Separator");
    push(kids,
         node("div", zx_props("when", zx_bool(!eq(field("option"), "Only"))),
              zx_list(line(label), editor(zx("separator"), label))));
    push(kids,
         choices(zx_list("Prefix", "Suffix", "Only", "Text first", "Text last"),
                 zx("option")));
  }
  return node("div", zx_object(), kids);
}
static Value title(void) {
  return yes(state, "picker") ? zx("Select files to rename")
                              : zx("Bulk rename");
}
static Value width(void) { return zx(yes(state, "picker") ? 600 : 660); }
static Value dialog(Value body, Value buttons) {
  Value content = surface("ui_dialog_body", zx_props("children", body));
  Value footer = surface("ui_dialog_actions", zx_props("children", buttons));
  return surface("ui_dialog",
                 zx_props("id",
                          yes(state, "picker") ? zx("explorer-batch-picker")
                                               : zx("explorer-bulk"),
                          "open", G(host, "open"), "onCancel",
                          action("close", 0), "width", zx(width), "label",
                          zx(title), "scrollable", zx_bool(1), "children",
                          zx_list(content, footer)));
}
static Value heading(void) {
  return node("h2", zx_props("className", "explorer-modal-title"),
              zx_list(title()));
}
static void pages(Value body, int count, int size) {
  int page = zx_number(get("page"));
  if (count > size)
    push(body, actions(zx_list(button(zx("Previous"), action("page", page - 1),
                                      disabled(!page)),
                               button(zx("Next"), action("page", page + 1),
                                      disabled((page + 1) * size >= count)))));
}
static Value preview(Value names, int *count) {
  Value issue = call("ruleProblem", rule), seen = zx_object();
  if (zx_truth(issue))
    return issue;
  for (int i = 0; i < zx_length(get("items")); i++) {
    Value item = G(get("items"), i), original = G(item, "name"), applied = rule;
    if (mode("Date")) {
      Value option = field("option"),
            seconds = eq(option, "Current")
                          ? get("openedAt")
                          : G(item, eq(option, "Created")    ? "created"
                                    : eq(option, "Accessed") ? "accessed"
                                                             : "modified");
      if (eq(seconds, zxv_undefined()))
        return zx_join(option, " date unavailable for ", original);
      // Prefix a space so a literal ! cannot switch Lua into UTC mode.
      Value formatted =
          call("zoneDate", zx_join(" ", field("second")), seconds);
      if (!zx_truth(formatted))
        return zx_join("Cannot format the date for ", original);
      applied = copyObject(rule);
      S(applied, "mode", "Insert");
      S(applied, "second", zx_method(formatted, "slice", 1));
    }
    Value name = call("bulkName", original, zx_bool(eq(G(item, "kind"), "dir")),
                      applied, i);
    push(names, name);
    if (!eq(name, original))
      (*count)++;
    Value source = G(get("paths"), i);
    if (yes(state, "server"))
      source = call("serverRenamePath", source);
    Value dest = call("joinPath", call("parentPath", source), name);
    if (!zx_truth(issue) &&
        (!zx_truth(name) || eq(name, ".") || eq(name, "..") || has(name, "/")))
      issue = zx_join("Invalid name for ", original);
    if (!zx_truth(issue) && yes(seen, dest))
      issue = zx_join("Duplicate destination: ", name);
    S(seen, dest, zx_bool(1));
  }
  return issue;
}
static Value batchRow(int i, Value names, int n) {
  Value path = G(get("paths"), i), name = G(G(get("items"), i), "name");
  int checked = has(get("marked"), path);
  Value label = i < zx_length(names) ? zx_join(name, " → ", G(names, i)) : name;
  return row(zx_list(
      toggle(zx(checked ? "✓" : "○"), checked, action("mark", path),
             zx_props("aria-label", zx_join("Select ", name), "title",
                      "Select for exclusion · Delete removes selected rows "
                      "from this batch",
                      "onKeyDown", zx_bind(rowKey, zx(i)))),
      node("p", zx_props("className", "explorer-modal-line", "title", path),
           zx_list(label)),
      button(zx("↑"), action("up", i),
             zx_props("disabled", zx_bool(!i), "aria-label", "Move up")),
      button(
          zx("↓"), action("down", i),
          zx_props("disabled", zx_bool(i == n - 1), "aria-label", "Move down")),
      btn("Exclude", action("exclude", i))));
}
Value batchView(Value bindings) {
  host = bindings;
  int n = zx_length(get("items")), count = 0, marked = zx_length(get("marked")),
      start = zx_number(get("page")) * BATCH;
  Value names = zx_array(), issue = preview(names, &count);
  Value body =
      zx_list(heading(), choices(modes(), zx("mode")),
              node("div", zx_props("when", zx_bool(!mode("Pattern"))),
                   zx_list(choices(zx_list("Name", "Extension", "Full name"),
                                   zx("part")))),
              controls());
  Value tools =
      zx_list(node("p", zx_object(),
                   zx_list(zx_join("Preview · ", zx_text(zx(count)), " of ",
                                   zx_text(zx(n)), " will change"))));
  if (n > 1) {
    push(tools, button(zx("A–Z"), action("sort", zx_bool(0)),
                       zx_props("title", "Sort by name, ascending")));
    push(tools, button(zx("Z–A"), action("sort", zx_bool(1)),
                       zx_props("title", "Sort by name, descending")));
  }
  if (n)
    push(tools, button(zx("Clear list"), action("clear", 0),
                       zx_props("title", "Remove all rows from the batch")));
  if (marked)
    push(tools, btn(zx_join("Exclude selected (", zx_text(zx(marked)), ")"),
                    action("marked", 0)));
  push(body, row(tools));
  for (int i = start; i < n && i < start + BATCH; i++)
    push(body, batchRow(i, names, n));
  pages(body, n, BATCH);
  Value buttons = zx_array();
  if (yes(state, "server"))
    push(body,
         node("p", zx_object(),
              zx_list("If a rename fails, completed renames stay in place. "
                      "Press Ctrl+Z after the batch finishes to undo them.")));
  else {
    push(buttons, button(zx("Add files…"), action("add", 0),
                         zx_props("title", "Add files · Ctrl+O")));
    push(buttons, btn("Add copied files", action("paste", 0)));
  }
  if (zx_truth(issue) || yes(state, "problem"))
    push(body, node("p", zx_object(),
                    zx_list(zx_truth(issue) ? issue : get("problem"))));
  push(buttons, btn("Cancel", action("close", 0)));
  push(buttons, button(zx("Rename"), action("submit", names),
                       zx_props("autoFocus", get("focus"), "disabled",
                                zx_bool(zx_truth(issue) || !count))));
  return dialog(body, buttons);
}
#include "bulk-picker.h"
#include "bulk-controller.h"
