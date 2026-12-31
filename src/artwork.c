#include "controller.h"
#include "desktop-client.h"
#include "entry-revision.h"
#include "state-access.h"
#define store(name) zx_import("./store-core.c", name)
#define model(name) zx_import("./model.c", name)
#define read(key) get(get(state, key), "value")
#define write(key, v) set(get(state, key), "value", v)
#define flag(o, k) zx_truth(get(o, k))
#define eq(a, b) zxv_equal(a, str(b))
#define PREVIEW 512
#define RETAIN 96
#define CAPACITY 4096
static Value state;
static double frame;
Value initializeArtwork(void) {
  if (zx_truth(state))
    return state;
  state = props("imagePreview", zx_signal(str("")), "imageRevision",
                zx_signal(str("")), "previewScale", zx_signal(num(100)),
                "previewFit", zx_signal(zx_bool(1)), "changeWindowIcon",
                zx_signal(zx_bool(1)), "previewSize", num(PREVIEW));
  set(state, "cache", zx_signal(object()));
  set(state, "items", array());
  frame = 0;
  return state;
}
Value artworkValue(Value key) { return get(initializeArtwork(), key); }
Value artworkKey(Value path, Value revision, Value size, Value thumbnail) {
  return join(zx_text(num(zx_length(path))), ":", path, ":", revision, ":",
              zx_text(size), ":", zx_text(thumbnail));
}
Value artwork(Value path, Value revision, Value size, Value thumbnail) {
  return get(read("cache"), artworkKey(path, revision, size, thumbnail));
}
static Value request(Value path, Value revision, Value size, Value thumbnail) {
  Value key = artworkKey(path, revision, size, thumbnail),
        cache = read("cache"), item = get(cache, key),
        items = get(state, "items");
  if (zx_truth(item)) {
    set(item, "seen", num(frame));
    return item;
  }
  // Reserve a handle for the open preview even in a wide grid.
  if (zx_length(items) >= CAPACITY - (zx_number(size) != PREVIEW))
    return zxv_undefined();
  item = props("key", key, "path", path, "size",
               num(fmin(zx_number(size), PREVIEW)), "thumbnail", thumbnail,
               "error", str(""), "ready", zx_bool(0), "seen", num(frame));
  method(items, "push", item);
  set(cache, key, item);
  return item;
}
void requestArtwork(Value path, Value revision, Value size, Value thumbnail) {
  request(path, revision, size, thumbnail);
}
static void releaseImage(Value image) {
  call(desktopOperation("desktopRequest"),
       props("op", str("release"), "image", image));
}
static Value visibleItems(void) {
  Value items = get(state, "items"), kept = zxv_undefined(),
        index = zxv_undefined();
  int excess = zx_length(items) - RETAIN;
  for (int i = 0; i < zx_length(items); i++) {
    Value item = get(items, num(i));
    if ((excess > 0 || zx_number(get(item, "size")) > 128) &&
        zx_number(get(item, "seen")) < frame - 1) {
      if (!zx_truth(kept)) {
        kept = method(items, "slice", num(0), num(i));
        index = object();
        for (int j = 0; j < i; j++) {
          Value prev = get(items, num(j));
          set(index, get(prev, "key"), prev);
        }
      }
      Value image = get(item, "image");
      if (!zxv_equal(image, zxv_undefined()))
        releaseImage(image);
      excess--;
    } else if (zx_truth(kept)) {
      method(kept, "push", item);
      set(index, get(item, "key"), item);
    }
  }
  if (!zx_truth(kept))
    return items;
  set(state, "items", kept);
  write("cache", index);
  return kept;
}
static Value placeIcon(Value path) {
  return call(zx_import("./interaction-state.c", "sidebarPlaceIcon"), path);
}
static void decode(Value item, Value caps) {
  int photo = flag(item, "thumbnail");
  Value path = get(item, "path"), size = get(item, "size"), theme = str("");
  set(item, "ready", zx_bool(1));
  if (!flag(caps, photo ? "thumbnails" : "icons")) {
    set(item, "error", str("Artwork unavailable on this host"));
    return;
  }
  if (!photo) {
    theme = zx_truth(method(path, "startsWith", str("theme:")))
                ? method(path, "slice", num(6))
                : placeIcon(path);
    if (!zx_truth(theme) && flag(caps, "launchers") &&
        zx_truth(method(path, "endsWith", str(".desktop")))) {
      Value launcher = call(desktopOperation("inspectLauncher"),
                            props("op", str("inspectLauncher"), "path", path));
      if (flag(launcher, "ok") && flag(launcher, "name")) {
        set(item, "launcherName", get(launcher, "name"));
        theme = get(launcher, "icon");
      }
    }
  }
  Value query = zx_truth(theme)
                    ? props("op", str("themeIcon"), "name", theme, "size", size)
                    : props("op", photo ? str("thumbnail") : str("icon"),
                            "path", path, "size", size);
  Value reply = call(desktopOperation("desktopArtwork"), query);
  if (!flag(reply, "ok") && flag(item, "launcherName") && zx_truth(theme))
    reply = call(desktopOperation("desktopArtwork"),
                 props("op", str("icon"), "path", path, "size", size));
  if (!flag(reply, "ok")) {
    set(item, "error", get(reply, "message"));
    return;
  }
  // A one-pixel thumbnail requests source dimensions only.
  if (photo && zx_number(size) == 1)
    releaseImage(get(reply, "image"));
  else
    set(item, "image", get(reply, "image"));
  if (flag(reply, "sourceWidth") && flag(reply, "sourceHeight"))
    set(item, "dimensions",
        join(zx_text(get(reply, "sourceWidth")), " × ",
             zx_text(get(reply, "sourceHeight"))));
}
Value tickArtwork(void) {
  if (zx_truth(read("imagePreview")))
    request(read("imagePreview"), read("imageRevision"), num(PREVIEW),
            zx_bool(1));
  Value items = visibleItems(), caps = zxv_undefined();
  double visible = frame++, start = 0;
  int count = 0;
  for (int i = 0; i < zx_length(items) && count < 64; i++) {
    Value item = get(items, num(i));
    if (flag(item, "ready") || zx_number(get(item, "seen")) != visible)
      continue;
    if (!count) {
      caps = call(desktopCapabilitiesFn());
      start = zxv_now();
    } else if (zxv_now() - start >= (flag(item, "thumbnail") ? 5 : 10))
      break;
    decode(item, caps);
    count++;
  }
  return zx_bool(count > 0);
}
static int imageEntry(Value entry) {
  return zx_truth(entry) &&
         eq(call(zx_import("./file-type.c", "entryType"), entry), "Image");
}
void previewSelection(void) {
  Value entry = call(store("selectedEntry"));
  if (!imageEntry(entry)) {
    call(store("previewFocused"));
    return;
  }
  Value path = call(store("entryPath"), call(store("currentTab")), entry),
        rev = entryRevision(entry);
  write("imagePreview", path);
  write("imageRevision", rev);
  write("previewFit", zx_bool(1));
  write("previewScale", num(100));
  request(path, rev, num(PREVIEW), zx_bool(1));
}
void stepPreview(Value delta) {
  Value tab = call(store("currentTab")), entries = get(tab, "entries");
  int step = zx_number(delta);
  for (int i = zx_number(get(tab, "focus")) + step;
       step && i >= 0 && i < zx_length(entries); i += step) {
    if (imageEntry(get(entries, num(i)))) {
      call(store("clickRow"), num(i), zx_bool(0), zx_bool(0));
      previewSelection();
      return;
    }
  }
}
Value imageDimensions(void) {
  Value tab = call(store("currentTab")), selected = get(tab, "selected");
  if (!zxv_equal(get(state, "selected"), selected)) {
    set(state, "selected", selected);
    set(state, "single",
        zx_bool(zx_number(call(store("selectionCount"), selected)) == 1));
  }
  if (!flag(state, "single"))
    return str("");
  Value entry = call(store("selectedEntry"));
  if (!zx_truth(entry) || flag(entry, "link") ||
      !zx_truth(call(model("canReadImage"), entry)))
    return str("");
  Value path = call(store("entryPath"), tab, entry), rev = entryRevision(entry),
        item = artwork(path, rev, num(PREVIEW), zx_bool(1));
  if (!zx_truth(item) || !flag(item, "dimensions"))
    item = request(path, rev,
                   zx_truth(call(model("showThumbnail"), entry))
                       ? call(store("iconSize"), tab)
                       : num(1),
                   zx_bool(1));
  return zx_truth(item) && flag(item, "dimensions")
             ? join(" · ", get(item, "dimensions"))
             : str("");
}
Value locationIcon(void) {
  Value path = get(call(store("currentTab")), "cwd");
  if (zx_truth(call(store("isTrash"))))
    return str("user-trash");
  if (zxv_equal(path, storeField("COMPUTER")))
    return str("computer");
  if (zxv_equal(path, storeField("RECENT")))
    return str("document-open-recent");
  if (zxv_equal(path, storeField("NETWORK")))
    return str("network-workgroup");
  if (flag(storeField("mountedParents"), path))
    return str("folder-remote");
  Value place = placeIcon(path);
  return zx_truth(place) ? place
         : eq(path, "/") ? str("drive-harddisk")
                         : str("folder");
}
Value sidebarImage(Value name, Value size) {
  if (zxv_equal(size, zxv_undefined()))
    size = num(20);
  Value item = request(join("theme:", name), str(""), size, zx_bool(0));
  return zx_truth(item) ? get(item, "image") : zxv_undefined();
}
Value windowIcon(void) {
  return zx_truth(read("changeWindowIcon"))
             ? sidebarImage(locationIcon(), num(64))
             : zxv_undefined();
}
