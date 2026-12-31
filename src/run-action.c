#include "state-access.h"
#include <zx.h>
#define store(name) zx_import("./store-core.c", name)
#define desktop(name) zx_import("ziran/desktop/desktop", name)

// Toolbar actions apply to the current folder, even with a selection.
Value actionSelection(int index) {
  Value tab = zx_call(store("currentTab")), items = zx_array();
  if (zx_truth(zx_call(store("isTrash"))) ||
      !zx_truth(zx_get(zx_call(desktop("desktopCapabilities")), "actions")))
    return items;
  if (index < 0) {
    Value path = zx_get(tab, "cwd");
    if (!zx_truth(zx_method(path, "startsWith", "/")))
      return items;
    Value name = zx_call(zx_import("./model", "baseName"), path);
    return zx_list(zx_props("name", name, "path", path, "type", "Folder"));
  }
  Value entries = zx_get(tab, "entries"), selected = zx_get(tab, "selected");
  if (!zx_truth(zx_get(entries, index)))
    return items;
  int onSelection = zx_truth(zx_get(selected, index));
  for (int i = 0; i < zx_length(entries); i++) {
    if (onSelection ? !zx_truth(zx_get(selected, i)) : i != index)
      continue;
    Value entry = zx_get(entries, i);
    Value path = zx_call(store("entryPath"), tab, entry);
    zxv_append(items,
               zx_call(zx_import("./actions.c", "customActionTarget"), entry, path));
  }
  return items;
}

void runAction(Value action, int index) {
  Value items = actionSelection(index);
  if (!zx_truth(action) ||
      !zx_truth(zx_call(zx_import("./action-command.c", "actionMatches"),
                        action, items)))
    return;
  Value argv = zx_call(zx_import("./action-command.c", "actionArgs"),
                       zx_get(action, "command"), items);
  if (!zx_length(argv)) {
    zx_set(storeField("error"), "value",
           "Too many arguments. Select fewer files.");
    return;
  }
  Value path = zx_get(zx_call(store("currentTab")), "cwd");
  Value request = zx_props("op", "action", "path", path, "argv", argv);
  if (zx_truth(zx_get(action, "startup")))
    zx_set(request, "startupName", zx_get(action, "name"));
  Value result = zx_call(desktop("desktopRequest"), request);
  if (!zx_truth(zx_get(result, "ok")))
    zx_set(storeField("error"), "value", zx_get(result, "message"));
}
