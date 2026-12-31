#include "state-access.h"
#include <zx.h>
#ifndef treeImport
#define treeImport(module, name) zx_import(module, name)
#define treeNode(tag, props, children) zx_element(tag, props, children)
#endif
#define labelFor(key)                                                          \
  zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), key)
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define store(name) treeImport("./store-core.c", name)
#define nav(name) treeImport("./navigation.c", name)
#define model(name) treeImport("./model.c", name)
#define directory(name) treeImport("ziran/namespace/directory.c", name)
#define pref(name)                                                             \
  zx_get(                                                                      \
      zx_call(treeImport("./preferences-state.c", "preferenceValue"), name),   \
      "value")
#define marks(name) treeImport("./marks-controller.c", name)
#define eq(a, b) zxv_equal(a, zx(b))
#define flag(obj, key) zx_truth(zx_get(obj, key))
#define num(obj, key) zx_number(zx_get(obj, key))
#define push(list, item) zx_method(list, "push", item)
static Value branches, visible, previous, following;
static int initialized, hidden;
static Value rows(void) {
  if (!initialized) {
    branches = zx_signal(zx_array());
    visible = zx_array();
    previous = zx("");
    following = zx("");
    initialized = 1;
  }
  return zx_get(branches, "value");
}
static int ancestor(Value path, Value cwd) {
  return !zxv_equal(path, cwd) &&
         zx_truth(zx_method(cwd, "startsWith",
                            eq(path, "/") ? path : zx_join(path, "/")));
}
// Reuse watches for open paths. A failed directory can be retried by toggling
// it.
static void appendBranch(Value path, int depth, Value list, Value old,
                         Value toggle, Value id) {
  Value cached = zx_get(old, path);
  int toggled = zxv_equal(path, toggle);
  int open = toggled ? !zx_truth(cached) || flag(cached, "error")
                     : zx_truth(cached) || ancestor(path, following);
  Value row = zx_props("path", path, "id", id, "depth", depth, "expanded",
                       zx_bool(0), "last", zx_bool(1));
  zx_set(row, "error", "");
  push(list, row);
  if (!open)
    return;
  Value dir =
      zx_truth(cached) && !toggled
          ? cached
          : zx_call(directory("directory_open"), path,
                    zx_props("hidden", zx_bool(1), "watch", zx_bool(1)));
  if (!toggled)
    zx_set(old, path, zxv_undefined());
  push(visible, dir);
  zx_set(row, "error", zx_get(dir, "error"));
  if (flag(dir, "error"))
    return;
  zx_set(row, "expanded", zx_bool(1));
  Value children = zx_call(model("directoryEntries"), dir, zx_bool(0), "name");
  Value excluded =
      hidden ? zxv_undefined() : zx_call(model("hiddenNames"), path);
  int sibling = -1;
  for (int i = 0; i < zx_length(children); i++) {
    Value item = zx_get(children, i);
    if (!eq(zx_get(item, "kind"), "dir") || flag(item, "link"))
      continue;
    Value name = zx_get(item, "name"),
          child = zx_call(model("joinPath"), path, name);
    if (!hidden &&
        zx_truth(zx_call(model("isHidden"), name, zx_bool(0), excluded)) &&
        !zxv_equal(child, previous) && !ancestor(child, previous))
      continue;
    if (sibling >= 0)
      zx_set(zx_get(list, sibling), "last", zx_bool(0));
    sibling = zx_length(list);
    appendBranch(child, depth + 1, list, old, toggle, zx_get(item, "id"));
  }
}
static void rebuild(Value toggle) {
  Value before = visible, old = zx_object(), list = zx_array();
  for (int i = 0; i < zx_length(before); i++) {
    Value dir = zx_get(before, i);
    zx_set(old, zx_get(dir, "path"), dir);
  }
  visible = zx_array();
  appendBranch(zx("/"), 0, list, old, toggle, zxv_undefined());
  for (int i = 0; i < zx_length(before); i++) {
    Value dir = zx_get(before, i);
    if (flag(old, zx_get(dir, "path")))
      zx_call(directory("directory_close"), dir);
  }
  zx_set(branches, "value", list);
  // Keep following the active path until all ancestors have finished loading.
  for (int i = 0; i < zx_length(visible); i++)
    if (flag(zx_get(visible, i), "loading"))
      return;
  following = zx("");
}
static void expand(Value path) {
  following = zx("");
  rebuild(path);
}
Value tickTree(Value time) {
  int empty = !zx_length(rows());
  if (!flag(navField("treeVisible"), "value") ||
      !flag(storeField("sidebarVisible"), "value")) {
    if (empty)
      return zx_bool(0);
    for (int i = 0; i < zx_length(visible); i++)
      zx_call(directory("directory_close"), zx_get(visible, i));
    visible = zx_array();
    zx_set(branches, "value", zx_array());
    previous = zx("");
    following = zx("");
    return zx_bool(1);
  }
  Value tab = zx_call(store("currentTab")), cwd = zx_get(tab, "cwd");
  int changed =
      empty || !zxv_equal(previous, cwd) || hidden != flag(tab, "showHidden");
  if (changed) {
    previous = cwd;
    following = cwd;
    hidden = flag(tab, "showHidden");
  }
  for (int i = 0; i < zx_length(visible); i++)
    if (zx_truth(
            zx_call(directory("directory_tick"), zx_get(visible, i), time)))
      changed = 1;
  if (changed)
    rebuild(zx(""));
  return zx_bool(changed);
}
static Value rowId(Value path) { return zx_join("explorer-tree-", path); }
Value treeTarget(double x, double y) {
  Value list = rows(), pixel = zx_call(gtk("gtk3_rectangle"), x, y, 1, 1);
  for (int i = 0; i < zx_length(list); i++) {
    Value path = zx_get(zx_get(list, i), "path"), box = zxv_bounds(rowId(path));
    if (zx_truth(box) &&
        zx_truth(zx_call(gtk("gdk_rectangle_intersect"), box, pixel)))
      return path;
  }
  return zx("");
}
static Value menu(Value path, Value event) {
  zx_call(store("openTreeMenu"), zx_get(event, "clientX"),
          zx_get(event, "clientY"), path);
  return zx_bool(1);
}
static Value press(Value path, Value event) {
  if (eq(zx_get(event, "button"), 1))
    zx_call(nav("middleOpen"), path);
  return zx_bool(1);
}
static Value release(Value path, Value event) {
  if (eq(zx_get(event, "button"), 0))
    zx_call(store("navigateTracked"), path);
  return zx_bool(1);
}
static Value activate(Value path, Value event) {
  if (eq(zx_get(event, "detail"), 0))
    zx_call(store("navigateTracked"), path);
  return zx_bool(1);
}
static Value keyDown(Value path, Value event) {
  Value key = zx_get(event, "key");
  if (eq(key, "ContextMenu") ||
      (eq(key, "F10") && flag(event, "shiftKey") && !flag(event, "ctrlKey") &&
       !flag(event, "altKey"))) {
    Value box = zxv_bounds(rowId(path));
    if (zx_truth(box))
      zx_call(store("openTreeMenu"), num(box, "x") + 24,
              num(box, "y") + num(box, "height"), path);
    return zx_bool(1);
  }
  if (eq(key, "Enter") || eq(key, " ")) {
    zx_call(store("navigateTracked"), path);
    return zx_bool(1);
  }
  Value list = rows();
  for (int i = 0; i < zx_length(list); i++) {
    Value row = zx_get(list, i);
    if (!zxv_equal(path, zx_get(row, "path")))
      continue;
    if (eq(key, "ArrowRight")) {
      if (!flag(row, "expanded"))
        expand(path);
      else if (i + 1 < zx_length(list) &&
               num(zx_get(list, i + 1), "depth") > num(row, "depth"))
        zxv_focus(rowId(zx_get(zx_get(list, i + 1), "path")));
    } else if (eq(key, "ArrowLeft")) {
      if (flag(row, "expanded"))
        expand(path);
      else
        zxv_focus(rowId(zx_call(model("parentPath"), path)));
    } else if (eq(key, "ArrowDown") || eq(key, "ArrowUp")) {
      int to = i + (eq(key, "ArrowDown") ? 1 : -1);
      if (to >= 0 && to < zx_length(list))
        zxv_focus(rowId(zx_get(zx_get(list, to), "path")));
    } else
      return zx_bool(0);
    return zx_bool(1);
  }
  return zx_bool(0);
}
static Value connector(int width, int end, Value text) {
  Value style =
      zx_join("width:", zx_text(width),
              "px;flex-shrink:0;text-align:", end ? "right" : "center");
  return treeNode("span", zx_props("style", style, "aria-hidden", "true"),
                  zx_list(text));
}
static Value treeItem(Value row, Value cwd) {
  Value path = zx_get(row, "path");
  int root = eq(path, "/"), active = zxv_equal(cwd, path);
  Value icon =
      root ? zx("drive-harddisk")
           : zx_call(treeImport("./interaction-state.c", "sidebarPlaceIcon"),
                     path);
  Value label =
      root ? labelFor("File System") : zx_call(model("baseName"), path);
  Value bits = zx_truth(pref("treeEmblems"))
                   ? zx_call(marks("treeMark"), path, zx_get(row, "id"))
                   : zx(0);
  Value props =
      zx_props("id", rowId(path), "className",
               active ? "explorer-place active" : "explorer-place", "role",
               "treeitem", "aria-label",
               zx_join(label, zx_call(treeImport("./marks.c", "emblemText"),
                                      bits, zx_bool(1))));
  zx_set(props, "aria-level", num(row, "depth") + 1);
  zx_set(props, "aria-expanded", zx_get(row, "expanded"));
  zx_set(props, "aria-selected", zx_bool(active));
  zx_set(props, "pointerMiddle", zx_bool(1));
  zx_set(props, "onPointerDown", zx_bind(press, path));
  zx_set(props, "onPointerUp", zx_bind(release, path));
  zx_set(props, "onClick", zx_bind(activate, path));
  zx_set(props, "onContextMenu", zx_bind(menu, path));
  zx_set(props, "onKeyDown", zx_bind(keyDown, path));
  Value image = zx_call(treeImport("./sidebar-icon.c", "sidebarPicture"),
                        zx_truth(icon) ? icon : zx("folder"), pref("treeSize"),
                        pref("symbolicSidebar"));
  Value caption = treeNode(
      "span", zx_object(),
      zx_list(zx_call(treeImport("./marks.c", "emblemText"), bits, zx_bool(0)),
              label));
  return treeNode("button", props, zx_list(image, caption));
}
Value DirectoryTree(void) {
  Value view = zx_call(gtk("gtk_tree_view_new"));
  zx_call(gtk("gtk_tree_view_set_enable_tree_lines"), view, pref("treeLines"));
  zx_call(gtk("gtk_tree_view_set_level_indentation"), view, 18);
  int lines =
          zx_truth(zx_call(gtk("gtk_tree_view_get_enable_tree_lines"), view)),
      width =
          zx_number(zx_call(gtk("gtk_tree_view_get_level_indentation"), view));
  Value list = rows(), items = zx_array(), continuing = zx_array(),
        cwd = zx_get(zx_call(store("currentTab")), "cwd");
  for (int i = 0; i < zx_length(list); i++) {
    Value row = zx_get(list, i), path = zx_get(row, "path"),
          children = zx_array();
    int depth = num(row, "depth"), open = flag(row, "expanded"),
        last = flag(row, "last");
    if (lines) {
      for (int level = 1; level < depth; level++)
        push(children,
             connector(width, 0, zx(flag(continuing, level) ? "│" : "")));
      zx_set(continuing, depth, zx_bool(!last));
      if (depth)
        push(children, connector(width, 1, zx(last ? "└─" : "├─")));
    }
    Value toggle = zx_props(
        "className", "explorer-tree-toggle", "aria-label",
        zx_join(labelFor(open ? "Collapse" : "Expand"), " ", path), "style",
        zx_join("margin-left:", zx_text(lines ? 0 : depth * width), "px"),
        "onClick", zx_bind(expand, path));
    if (!depth && eq(path, "/"))
      zx_set(toggle, "className", "explorer-tree-toggle filesystem-toggle");
    push(children, treeNode("button", toggle, zx_list(open ? "⌄" : "›")));
    push(children, treeItem(row, cwd));
    Value status = zx_props("className", "explorer-tree-error", "role",
                            "status", "when", zx_bool(flag(row, "error")));
    push(children, treeNode("span", status, zx_list(zx_get(row, "error"))));
    push(items, treeNode("div",
                         zx_props("className",
                                  depth ? "explorer-tree-row branch"
                                        : "explorer-tree-row",
                                  "key", path),
                         children));
  }
  return treeNode("div",
                  zx_props("role", "tree", "aria-label", labelFor("Folders"),
                           "className", "explorer-tree"),
                  items);
}
