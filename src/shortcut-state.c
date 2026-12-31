#include "controller.h"
#define keys(name) zx_import("./shortcuts.c", name)
#define codec(name) zx_import("./bindings.c", name)
#define store(name) call(zx_import("./store-core.c", "storeValue"), name)

static Value commands;
static Value bindingSignal(void) {
  return call(zx_import("./binding-state.c", "bindingSignal"));
}
static Value current(void) { return get(bindingSignal(), "value"); }
Value baseCommands(void) {
  if (!zx_truth(commands))
    commands =
        call(keys("commandList"), store("sortOptions"), store("statusOptions"));
  return commands;
}
Value shortcutCommands(void) {
  Value paths = get(store("bookmarks"), "value"), labels = array();
  Value label = zx_import("./store-core.c", "bookmarkLabel");
  for (int i = 0; i < zx_length(paths); ++i)
    method(labels, "push", call(label, get(paths, num(i)), zx_bool(0)));
  return call(keys("appendBookmarks"), baseCommands(), paths, labels);
}
Value shortcut(Value id) { return call(keys("assigned"), current(), id); }
Value shortcutLabel(Value label, Value id) {
  return call(keys("bindingLabel"), label, shortcut(id));
}
Value shortcutOwner(Value map, Value value) {
  return call(keys("ownerOf"), shortcutCommands(), map, value);
}
Value activeOwner(Value value) { return shortcutOwner(current(), value); }
Value allowed(Value value) {
  return call(keys("allowedKey"), baseCommands(), value);
}
Value withoutConflicts(Value map, Value actions) {
  return call(keys("removeConflicts"), shortcutCommands(), map, actions);
}
void loadShortcuts(Value actions) {
  Value text = zxv_read_data(str("explorer"), str("shortcuts"), str("{}"));
  set(bindingSignal(), "value",
      call(codec("decodeBindings"), shortcutCommands(), text, actions));
}
Value draftBindings(void) { return call(keys("copyBindings"), current(), ""); }
Value resolveShortcut(Value value) {
  return call(keys("resolveKey"), baseCommands(),
              get(store("bookmarks"), "value"), current(), value);
}
