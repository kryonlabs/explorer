#include "controller.h"

Value navigationState(void) {
  return props("split", zx_signal(zx_bool(0)), "activePane", zx_signal(num(0)),
               "middleWindow", zx_signal(zx_bool(0)), "splitRatio",
               zx_signal(num(50)), "treeVisible", zx_signal(zx_bool(0)));
}

Value deviceState(Value devices, Value volumes) {
  // Copy policy and the device view must observe the same mount updates.
  return props("devices", devices, "volumes", volumes, "deviceBusy",
               zx_signal(zx_bool(0)), "deviceError", zx_signal(str("")),
               "deviceMenu", zx_signal(num(0)), "hiddenDevices",
               zx_signal(array()), "automount", zx_signal(zx_bool(0)),
               "volumeManager", zx_signal(zx_bool(0)));
}

static Value place(Value name, Value path) {
  return props("name", name, "path", path);
}
static void folder(Value places, Value icons, Value resolve, Value key,
                   Value name, Value icon) {
  method(places, "push", place(name, call(resolve, key, name)));
  method(icons, "push", icon);
}
Value placeState(Value home, Value resolve, Value recent) {
  Value places = listOf(place(str("Home"), home)),
        icons = listOf(str("user-home"));
  folder(places, icons, resolve, str("DESKTOP"), str("Desktop"),
         str("user-desktop"));
  folder(places, icons, resolve, str("DOCUMENTS"), str("Documents"),
         str("folder-documents"));
  folder(places, icons, resolve, str("DOWNLOAD"), str("Downloads"),
         str("folder-download"));
  folder(places, icons, resolve, str("MUSIC"), str("Music"),
         str("folder-music"));
  folder(places, icons, resolve, str("PICTURES"), str("Pictures"),
         str("folder-pictures"));
  folder(places, icons, resolve, str("VIDEOS"), str("Videos"),
         str("folder-videos"));
  Value sidebar = method(places, "slice", num(0)), shown = array();
  method(sidebar, "push", place(str("Trash"), str("trash:///")));
  method(sidebar, "push", place(str("Recent"), recent));
  for (int i = 0; i < zx_length(sidebar); i++)
    method(shown, "push", zx_bool(1));
  return props("places", places, "icons", icons, "sidebar", sidebar, "visible",
               zx_signal(shown));
}
void togglePlace(Value state, Value index) {
  Value visible = get(state, "visible"), old = get(visible, "value");
  Value next = method(old, "slice", num(0));
  for (int i = 0; i < zx_length(old); i++)
    if (zxv_equal(index, num(i)))
      set(next, index, zx_bool(!zx_truth(get(old, index))));
  set(visible, "value", next);
}
Value placeIcon(Value state, Value path) {
  Value places = get(state, "places");
  for (int i = 0; i < zx_length(places); i++)
    if (zxv_equal(get(get(places, num(i)), "path"), path))
      return get(get(state, "icons"), num(i));
  return str("");
}

#define input(name) zx_import("./list-input.c", name)
Value clickState(void) { return props("last", zxv_null()); }
void resetClick(Value state) { set(state, "last", zxv_null()); }
Value repeatedClick(Value state, Value tab, Value pane, Value path, Value event,
                    Value now) {
  Value target = props("tab", tab, "pane", pane, "path", path);
  Value result =
      call(input("listClick"), get(state, "last"), target, event, now);
  set(state, "last", get(result, "next"));
  return get(result, "repeat");
}

Value prefixState(Value currentTab, Value dialog, Value editing, Value menu,
                  Value context, Value search) {
  return props("currentTab", currentTab, "dialog", dialog, "editing", editing,
               "menu", menu, "context", context, "search", search, "prefix",
               zxv_null(), "hint", zx_signal(str("")));
}
static void updatePrefix(Value state, Value prefix) {
  set(state, "prefix", prefix);
  set(get(state, "hint"), "value",
      zx_truth(prefix) ? get(prefix, "hint") : str(""));
}
void resetPrefix(Value state) {
  if (zx_truth(get(state, "prefix")))
    updatePrefix(state, zxv_null());
}
#define read(key) get(get(state, key), "value")
Value expirePrefix(Value state, Value now) {
  Value prefix = get(state, "prefix");
  if (!zx_truth(prefix))
    return zx_bool(0);
  int blocked = zx_truth(get(read("dialog"), "kind")) ||
                zx_truth(read("editing")) || zx_truth(read("menu")) ||
                zx_truth(read("context"));
  Value expired = call(input("prefixExpired"), prefix,
                       call(get(state, "currentTab")), zx_bool(blocked), now);
  if (zx_truth(expired))
    resetPrefix(state);
  return expired;
}
Value typeahead(Value state, Value event, Value rows, Value focused,
                Value select, Value now) {
  expirePrefix(state, now);
  Value result = call(input("prefixKey"), get(state, "prefix"),
                      call(get(state, "currentTab")), event, rows, focused, now,
                      get(state, "search"));
  updatePrefix(state, get(result, "state"));
  Value index = get(result, "index");
  if (!zxv_equal(index, zxv_undefined()))
    call(select, index);
  return get(result, "consumed");
}
