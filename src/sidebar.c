#include "state-access.h"
#include "view-controls.h"
#define labelFor(key)                                                          \
  zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), key)
#define marks(name) zx_import("./marks-controller.c", name)
#define deviceVisible(path) zx_truth(zx_call(device("deviceVisible"), path))
#define releasePlace(button, path)                                             \
  zx_call(zx_import("./toolbar-view.c", "releasePlace"), button, path)
static Value availability, pressed, destination;
static int initialized;
static double lastRefresh = -10000;
static Value refreshPlaces(double time) {
  Value list = placeField("places");
  Value badges =
      zx_call(marks("refreshBadges"), time, list, state("bookmarks"));
  if (time - lastRefresh < 5000)
    return badges;
  lastRefresh = time;
  Value next = zx_list(zx_bool(1)), old = read(availability);
  int changed = 0;
  for (int i = 1; i < zx_length(list); i++) {
    Value path = zx_get(zx_get(list, i), "path");
    int exists = 0;
    if (zx_truth(path)) {
      Value result = zx_call(
          zx_import("ziran/namespace/filesystem.c", "filesystem_request"),
          zx_props("action", "stat", "path", path));
      Value entry = zx_get(result, "entry");
      exists = field(result, "ok") && zx_truth(entry) &&
               eq(zx_get(entry, "kind"), "directory");
    }
    push(next, zx_bool(exists));
    if (!zxv_equal(zx_get(old, i), zx_bool(exists)))
      changed = 1;
  }
  if (changed)
    setValue(availability, next);
  return zx_bool(changed || zx_truth(badges));
}
static Value picture(Value icon, int shortcut) {
  return zx_call(zx_import("./sidebar-icon.c", "sidebarPicture"), icon,
                 !shortcut && enabled(navField("treeVisible"))
                     ? read(pref("treeSize"))
                     : read(pref("placeSize")),
                 read(pref("symbolicSidebar")));
}
// Large artwork can exceed the pane width. Let the sidebar scroll to the label.
static Value minimum(double size) {
  return size > 48 ? zx_join("min-width:", zx_text(size + 132), "px") : zx("");
}
static Value menu(Value ctx, Value event) {
  return contextMenu(event, number(ctx, "index"), zx_get(ctx, "kind"));
}
#define context(kind, index)                                                   \
  zx_bind(menu, zx_props("kind", kind, "index", index))
static Value heading(Value id, Value label, Value title, Value kind) {
  Value props = zx_props("className", "explorer-place-header", "title",
                         labelFor(title), "onContextMenu", context(kind, -1));
  if (zx_truth(id))
    zx_set(props, "id", id);
  return zx_element("div", props, zx_list(labelFor(label)));
}
static Value press(void) { return zx_bool(1); }
static Value release(Value path, Value event) {
  return releasePlace(zx_get(event, "button"), path);
}
static void navigate(Value path) { zx_call(store("navigateTracked"), path); }
static void showTrash(void) { zx_call(store("showTrash")); }
static Value placeProps(Value path, int active) {
  return zx_props(
      "className", active ? "explorer-place active" : "explorer-place",
      "pointerMiddle", zx_bool(1), "onPointerDown", press, "onPointerUp",
      zx_bind(release, path), "onClick", zx_bind(navigate, path));
}
static Value placeButton(Value props, Value icon, Value name, Value badge,
                         int shortcut) {
  return zx_element(
      "button", props,
      zx_list(picture(icon, shortcut),
              zx_element("span", zx_object(), zx_list(badge, name))));
}
static Value place(Value props, Value icon, Value name, Value badge) {
  return placeButton(props, icon, name, badge, 0);
}
static Value bookmarkId(int i) {
  return zx_join("explorer-bookmark-", zx_text(i));
}
static Value bookmarkAt(Value event) {
  Value pixel = pointerPixel(event), list = state("bookmarks");
  for (int i = 0; i < zx_length(list); i++)
    if (hits(pixel, bookmarkId(i)))
      return zx_get(list, i);
  return zx("");
}
static Value startBookmark(Value path, Value event) {
  if (number(event, "button") == 0)
    pressed = path;
  return zx_bool(1);
}
static Value moveBookmark(Value path, Value event) {
  if (!zxv_equal(pressed, path))
    return zx_bool(0);
  Value target = bookmarkAt(event);
  setValue(destination, zxv_equal(target, path) ? zx("") : target);
  return zx_bool(1);
}
static void endBookmark(void) {
  pressed = zx("");
  setValue(destination, "");
}
static Value dropBookmark(Value path, Value event) {
  int button = number(event, "button");
  if (button != 0)
    return releasePlace(button, path);
  if (!zxv_equal(pressed, path))
    return zx_bool(0);
  Value target = bookmarkAt(event);
  endBookmark();
  if (zxv_equal(target, path))
    return releasePlace(0, path);
  if (zx_truth(target)) {
    Value list = state("bookmarks");
    int from = zx_number(zx_method(list, "indexOf", path)),
        to = zx_number(zx_method(list, "indexOf", target));
    if (from >= 0 && to >= 0)
      zx_call(store("moveBookmark"), from, to - from);
  }
  return zx_bool(1);
}
static void enter(Value path) { zx_call(device("enterLocation"), path); }
static void appendBookmarks(Value body, Value cwd, Value style) {
  Value list = state("bookmarks"), hidden = state("hiddenBookmarks");
  if (!zx_length(list))
    return;
  Value target = read(destination);
  Value active = zx_truth(target) ? target : cwd;
  push(body, heading(zx("explorer-bookmarks-heading"), zx("Bookmarks"),
                     zx("Drop folders to bookmark them. Right-click to choose "
                        "visible bookmarks"),
                     zx("bookmarks")));
  for (int i = 0; i < zx_length(list); i++) {
    Value path = zx_get(list, i);
    if (zx_number(zx_method(hidden, "indexOf", path)) >= 0)
      continue;
    Value props = zx_props(
        "className",
        zxv_equal(active, path) ? "explorer-place active" : "explorer-place",
        "id", bookmarkId(i), "style", style, "title", path, "onContextMenu",
        context("bookmark", i), "pointerMiddle", zx_bool(1), "onPointerDown",
        zx_bind(startBookmark, path), "onPointerMove",
        zx_bind(moveBookmark, path), "onPointerCancel", endBookmark,
        "onPointerUp", zx_bind(dropBookmark, path), "onClick",
        zx_bind(enter, path));
    Value icon =
        zx_call(zx_import("./interaction-state.c", "sidebarPlaceIcon"), path);
    if (!zx_truth(icon))
      icon = zx(zx_truth(zx_method(path, "includes", "://")) ? "folder-remote"
                                                             : "folder");
    push(body,
         place(props, icon, zx_call(store("bookmarkLabel"), path, zx_bool(1)),
               zx_call(marks("shortcutBadge"), path)));
  }
}
static void appendPlaces(Value body, Value cwd, Value style, Value caps) {
  Value list = placeField("places"), visible = read(placeField("visible")),
        availableNow = read(availability);
  int count = zx_length(list);
  Value computer = storeField("COMPUTER"),
        props = placeProps(computer, zxv_equal(cwd, computer));
  zx_set(props, "style", style);
  zx_set(props, "when", zx_bool(deviceVisible(computer)));
  push(body, place(props, zx("computer"), labelFor("Computer"), zx("")));
  if (enabled(navField("treeVisible")) &&
      !eq(storeField("homeDirectory"), "/")) {
    if (field(visible, 0))
      push(body,
           zx_element("div", zx_props("style", style),
                      zx_list(zx_call(zx_import("./tree.c", "HomeTree")))));
  } else {
    for (int i = 0; i < count; i++) {
      if (!field(visible, i) || !field(availableNow, i))
        continue;
      Value item = zx_get(list, i), path = zx_get(item, "path");
      props = placeProps(path, zxv_equal(cwd, path));
      zx_set(props, "style",
             i ? minimum(zx_number(read(pref("placeSize")))) : style);
      zx_set(props, "id", zx_join("explorer-place-", zx_text(i)));
      zx_set(props, "onContextMenu", context("place", i));
      push(body, placeButton(props,
                             i ? zx_call(zx_import("./interaction-state.c",
                                                   "sidebarPlaceIcon"),
                                         path)
                               : zx("go-home"),
                             labelFor(zx_get(item, "name")),
                             zx_call(marks("shortcutBadge"), path), i != 0));
    }
  }
  if (field(caps, "recent") && field(visible, count + 1)) {
    props =
        placeProps(storeField("RECENT"), zx_truth(zx_call(store("isRecent"))));
    zx_set(props, "onContextMenu", context("place", count + 1));
    zx_set(props, "style", style);
    push(body,
         place(props, zx("document-open-recent"), labelFor("Recent"), zx("")));
  }
  props = placeProps(zx("trash:///"), zx_truth(zx_call(store("isTrash"))));
  zx_set(props, "id", "explorer-trash");
  zx_set(props, "style", style);
  zx_set(props, "onContextMenu", context("place", count));
  zx_set(props, "onClick", showTrash);
  zx_set(props, "when",
         zx_bool(available("hasTrash") && field(visible, count)));
  push(body, place(props, zx("user-trash"), labelFor("Trash"), zx("")));
}
static void openDevice(Value item) {
  zx_call(device("openDevice"), item, "current");
}
static Value releaseDevice(Value item, Value event) {
  int button = number(event, "button");
  if (button == 0)
    openDevice(item);
  else if (button == 1)
    zx_call(device("openDevice"), item,
            enabled(navField("middleWindow")) ? "window" : "tab");
  return zx_bool(1);
}
static Value deviceMenu(Value id) {
  setValue(deviceField("deviceMenu"), id);
  return zx_bool(1);
}
static void toggleMenu(Value id) {
  deviceMenu(zxv_equal(read(deviceField("deviceMenu")), id) ? zx(0) : id);
}
static void act(Value ctx) {
  Value item = zx_get(ctx, "item"), action = zx_get(ctx, "action"),
        path = zx_get(item, "path");
  if (eq(action, "tab") || eq(action, "window"))
    zx_call(device("openDevice"), item, action);
  else if (eq(action, "hide"))
    zx_call(device("toggleDevice"), zx_call(device("deviceKey"), item));
  else if (eq(action, "copy")) {
    deviceMenu(zx(0));
    zx_call(store("transferSelection"), path, zx_bool(0));
  } else if (eq(action, "folder") || eq(action, "properties")) {
    deviceMenu(zx(0));
    Value branch = zx_call(store("inspectFolder"), path);
    if (zx_truth(branch))
      zx_call(store("sidebarFolderAction"), action, branch);
  } else
    zx_call(device("deviceAction"), item, action);
}
#define actionFor(item, action)                                                \
  zx_bind(act, zx_props("item", item, "action", action))
#define deviceButton(action, label, show, disabled)                            \
  zx_element("button",                                                         \
             zx_props("className", "explorer-place", "when", zx_bool(show),    \
                      "disabled", zx_bool(disabled), "onClick",                \
                      actionFor(item, action)),                                \
             zx_list(labelFor(label)))
static void appendDevice(Value body, Value item, int index, Value caps,
                         Value cwd) {
  Value id = zx_get(item, "id"), path = zx_get(item, "path"),
        name = zx_get(item, "name"),
        eject = zx_call(device("ejectLabel"), item);
  int local = zx_truth(path), remote = field(item, "uri"),
      mount = field(item, "canMount"), canOpen = local || remote || mount,
      busy = enabled(deviceField("deviceBusy")), blocked = busy || flag("busy");
  Value root = local ? path : zx_get(item, "uri");
  int active =
      zx_truth(root) &&
      (zxv_equal(cwd, root) || (remote && zxv_equal(zx_join(cwd, "/"), root)));
  Value props = zx_props(
      "className", active ? "explorer-place active" : "explorer-place", "id",
      zx_join("explorer-device-", zx_text(index)), "title", local ? path : name,
      "disabled", zx_bool(!canOpen), "onContextMenu", zx_bind(deviceMenu, id),
      "pointerMiddle", zx_bool(1), "onPointerDown", press, "onPointerUp",
      zx_bind(releaseDevice, item), "onClick", zx_bind(openDevice, item));
  Value button =
      place(props, zx(remote ? "folder-remote" : "drive-removable-media"), name,
            zx(""));
  Value options =
      zx_element("button",
                 zx_props("className", "explorer-tool", "aria-label",
                          zx_join(labelFor("Options for"), " ", name),
                          "onClick", zx_bind(toggleMenu, id)),
                 zx_list("…"));
  int canEject = field(item, "canEject");
  if (!canEject)
    eject = zx("Unmount");
  Value ejectButton = zx_element(
      "button",
      zx_props("className", "explorer-tool", "title", labelFor(eject),
               "aria-label", zx_join(labelFor(eject), " ", name), "when",
               zx_bool(canEject || field(item, "canUnmount")), "disabled",
               zx_bool(blocked), "onClick",
               actionFor(item, canEject ? "eject" : "unmount")),
      zx_list("⏏"));
  push(body, zx_element("div", zx_props("className", "explorer-device"),
                        zx_list(button, options, ejectButton)));
  if (!zxv_equal(read(deviceField("deviceMenu")), id))
    return;
  Value actions = zx_list(
      deviceButton("mount", "Mount", mount, busy),
      deviceButton("unmount", "Unmount", field(item, "canUnmount"), blocked),
      deviceButton("eject", eject, field(item, "canEject"), blocked),
      deviceButton("tab", "Open in New Tab", canOpen, 0),
      deviceButton("window", "Open in New Window",
                   canOpen && field(caps, "newWindow"), 0),
      deviceButton("copy", "Copy Here", local, flag("busy")),
      deviceButton("folder", "Create Folder…", local, 0),
      deviceButton("properties", "Properties", local, 0),
      deviceButton("hide", "Hide from Devices", 1, 0));
  push(body, zx_element("div", zx_object(), actions));
}
static Value volumes(Value cwd, Value style, Value caps, int tree) {
  Value body = zx_array();
  if (!tree) {
    push(body,
         heading(zx(""), zx("Devices"),
                 zx("Right-click to choose visible devices"), zx("devices")));
    Value root = placeProps(zx("/"), eq(cwd, "/") &&
                                         !eq(storeField("homeDirectory"), "/"));
    zx_set(root, "id", "explorer-root");
    zx_set(root, "when", zx_bool(deviceVisible("/")));
    push(body,
         place(root, zx("drive-harddisk"), labelFor("File System"), zx("")));
  }
  Value devices = read(deviceField("devices")),
        mounts = read(deviceField("volumes")), known = zx_list("/"),
        servers = zx_array();
  for (int i = 0; i < zx_length(devices); i++) {
    Value item = zx_get(devices, i);
    push(known, zx_get(item, "path"));
    if (deviceVisible(zx_call(device("deviceKey"), item)))
      appendDevice(field(item, "uri") && !field(item, "path") ? servers : body,
                   item, i, caps, cwd);
  }
  // A hidden device also hides its corresponding mounted volume.
  for (int i = 0; i < zx_length(mounts); i++) {
    Value volume = zx_get(mounts, i), path = zx_get(volume, "path");
    if (zx_number(zx_method(known, "indexOf", path)) >= 0 ||
        !deviceVisible(path))
      continue;
    Value props = placeProps(path, zxv_equal(path, cwd));
    zx_set(props, "id", zx_join("explorer-volume-", zx_text(i)));
    zx_set(props, "title", path);
    push(body,
         place(props, zx("drive-harddisk"), zx_get(volume, "name"), zx("")));
  }
  Value networkPath = storeField("NETWORK");
  int browse = field(caps, "network") && deviceVisible(networkPath),
      connect = field(caps, "devices");
  if (!tree && (browse || connect || zx_length(servers)))
    push(body,
         heading(zx("explorer-network-heading"), zx("Network"),
                 zx("Right-click to choose visible devices"), zx("devices")));
  Value props = placeProps(networkPath, zxv_equal(cwd, networkPath));
  zx_set(props, "when", zx_bool(browse));
  push(body, place(props, zx("network-workgroup"),
                   labelFor(tree ? "Network" : "Browse Network"), zx("")));
  for (int i = 0; i < zx_length(servers); i++)
    push(body, zx_get(servers, i));
  push(body, zx_element("button",
                        zx_props("className", "explorer-place", "when",
                                 zx_bool(connect), "disabled",
                                 read(deviceField("deviceBusy")), "onClick",
                                 device("connectServer")),
                        zx_list(labelFor("Connect to Server…"))));
  Value error = read(deviceField("deviceError"));
  push(body,
       zx_element("p",
                  zx_props("role", "status", "when", zx_bool(zx_truth(error))),
                  zx_list(error)));
  return zx_element(
      "div", zx_props("className", "explorer-volumes", "style", style), body);
}
Value SideBar(void) {
  if (!initialized) {
    availability = zx_signal(zx_list(zx_bool(1)));
    pressed = zx("");
    destination = zx_signal("");
    initialized = 1;
  }
  Value cwd = zx_get(current(), "cwd"), caps = capabilities();
  int tree = enabled(navField("treeVisible"));
  double size =
      zx_number(tree ? read(pref("treeSize")) : read(pref("placeSize")));
  Value style = minimum(size);
  Value body = zx_array();
  if (!tree)
    push(body, heading(zx("explorer-places-heading"), zx("Places"),
                       zx("Drop folders to bookmark them. Right-click to "
                          "choose visible places"),
                       zx("places")));
  appendPlaces(body, cwd, style, caps);
  if (tree)
    push(body,
         zx_element(
             "div",
             zx_props("style", minimum(zx_number(read(pref("treeSize"))))),
             zx_list(zx_call(zx_import("./tree.c", "DirectoryTree")))));
  else
    appendBookmarks(body, cwd, style);
  push(body, volumes(cwd, style, caps, tree));
  Value width = number(zxv_viewport(), "width") > 586
                    ? zx_join("width:",
                              zx_text(zx_number(zx_call(zx_import(
                                          "./geometry.c", "displayedWidth"))) -
                                      6),
                              "px;")
                    : zx("");
  return zx_element("div",
                    zx_props("id", "explorer-sidebar", "style", width,
                             "onFrame", refreshPlaces, "className",
                             tree        ? "explorer-sidebar expanded tree-mode"
                             : size > 48 ? "explorer-sidebar expanded"
                                         : "explorer-sidebar",
                             "aria-label", labelFor("Places and folders"),
                             "when", state("sidebarVisible")),
                    body);
}
