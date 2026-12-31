#include "controller.h"
#include "desktop-client.h"
#include "state-access.h"
#define store(key) zx_import("./store-core.c", key)
#define shared(key) call(store("storeValue"), str(key))
#define nav(key) zx_import("./navigation.c", key)
#define paneSignal(key) navField(key)
#define paneValue(key) get(paneSignal(key), "value")
#define at(list, i) get(list, num(i))
#define equal zxv_equal
#define trash str("trash:///")

static Value session;
static double last = -500;
Value reopenSignal(void) {
  if (!zx_truth(session)) {
    Value root = call(zx_import("ziran/process/command.c", "zx_command_env"),
                      str("ZX_NAMESPACE_ROOT"));
    session = props("root", zx_truth(root) ? root : str(""), "reopen",
                    zx_signal(zx_bool(0)), "previous", str(""));
  }
  return get(session, "reopen");
}
static int enabled(void) { return zx_truth(get(reopenSignal(), "value")); }
static void writeSession(Value text) {
  zxv_write_data(str("explorer"), str("session"), text);
}
static int absolute(Value path) {
  return equal(method(path, "charAt", num(0)), str("/"));
}
// Only local paths and stable virtual roots survive a restart. Rebase the
// selection as transient mounts are omitted from the saved list.
static Value savePane(int index) {
  Value list = call(nav("paneTabs"), num(index)), paths = array();
  int selected = 0, active = zx_number(call(nav("paneActive"), num(index)));
  for (int i = 0; i < zx_length(list); i++) {
    Value path = get(at(list, i), "cwd");
    if (zx_truth(call(store("isTrashPath"), path)))
      path = trash;
    if (!absolute(path) && !equal(path, trash) &&
        !equal(path, shared("COMPUTER")) && !equal(path, shared("NETWORK")) &&
        !equal(path, shared("RECENT")))
      continue;
    if (i <= active)
      selected = zx_length(paths);
    method(paths, "push", path);
  }
  return props("paths", paths, "active", num(selected));
}
void saveSession(Value time) {
  if (!enabled() || zx_number(time) - last < 500)
    return;
  last = zx_number(time);
  Value panes = listOf(savePane(0));
  if (zx_truth(paneValue("split")))
    method(panes, "push", savePane(1));
  Value text = zxv_json_stringify(
      props("root", get(session, "root"), "panes", panes, "active",
            paneValue("activePane"), "ratio", paneValue("splitRatio")));
  if (equal(text, get(session, "previous")))
    return;
  writeSession(text);
  set(session, "previous", text);
}
void toggleSession(void) {
  int next = !enabled();
  set(reopenSignal(), "value", zx_bool(next));
  set(session, "previous", str(""));
  last = -500;
  if (next)
    saveSession(num(0));
  else
    writeSession(str("{}"));
}
static int available(Value path) {
  Value caps = call(desktopCapabilitiesFn());
  return (equal(path, shared("NETWORK")) && zx_truth(get(caps, "network"))) ||
         (equal(path, shared("COMPUTER")) && zx_truth(get(caps, "devices"))) ||
         (equal(path, shared("RECENT")) && zx_truth(get(caps, "recent")));
}
static int openPane(Value pane) {
  if (!zx_truth(pane) || !zxv_is_array(get(pane, "paths")))
    return 0;
  Value paths = get(pane, "paths"), error = shared("error");
  int count = 0, selected = 0;
  for (int i = 0; i < zx_length(paths); i++) {
    Value path = at(paths, i);
    if (!zxv_is_string(path))
      continue;
    if (equal(path, trash)) {
      path = call(store("resolveTrash"));
      if (!zx_truth(path)) {
        set(error, "value", str(""));
        continue;
      }
    } else if (!absolute(path) && !available(path))
      continue;
    if (count == 0)
      call(store("navigate"), path, zx_bool(0));
    else
      call(store("newTab"), path, zx_bool(1));
    if (zx_truth(get(error, "value"))) {
      set(error, "value", str(""));
      continue;
    }
    if (i <= zx_number(get(pane, "active")))
      selected = count;
    count++;
  }
  if (count)
    call(store("selectTab"), num(selected));
  return count > 0;
}
Value restoreSession(void) {
  if (!enabled() || zx_length(get(shared("tabs"), "value")) != 1)
    return zx_bool(0);
  Value parsed = zxv_json_parse_safe(
      zxv_read_data(str("explorer"), str("session"), str("{}")));
  Value saved = get(parsed, "value");
  if (!zx_truth(get(parsed, "ok")) || !zx_truth(saved) ||
      !equal(get(saved, "root"), get(session, "root")))
    return zx_bool(0);
  Value panes = get(saved, "panes");
  if (!zxv_is_array(panes))
    return zx_bool(0);
  Value ratio = get(saved, "ratio");
  if (zxv_is_number(ratio) && zx_number(ratio) >= 25 && zx_number(ratio) <= 75)
    set(paneSignal("splitRatio"), "value", ratio);
  if (!openPane(at(panes, 0)))
    return zx_bool(openPane(at(panes, 1)));
  if (zx_length(panes) > 1) {
    call(nav("toggleSplit"));
    if (zx_truth(paneValue("split"))) {
      call(nav("activatePane"), num(1));
      if (!openPane(at(panes, 1))) {
        call(nav("activatePane"), num(0));
        call(nav("toggleSplit"));
      } else if (!equal(get(saved, "active"), num(1)))
        call(nav("activatePane"), num(0));
    }
  }
  return zx_bool(1);
}
