#include "state-access.h"
#include "view-controls.h"
#define preview(key) zx_import("./preview-pane.c", key)
#define art(key) zx_import("./artwork.c", key)
#define model(key) zx_import("./model.c", key)
#define present(v) (!zxv_equal(v, zxv_undefined()))

static Value previousPath, previousRevision, excerpt;

static Value line(Value text) {
  return zx_element("span", zx_object(), zx_list(text));
}
static Value controls(void) {
  int move = flag("sidebarVisible") && number(zxv_viewport(), "width") > 586;
  Value placement = zx_element(
      "button",
      zx_props("when", zx_bool(move), "onClick", preview("togglePlacement")),
      zx_list(enabled(zx_call(preview("embeddedPreview"))) ? "Move to right"
                                                  : "Move to sidebar"));
  Value close =
      zx_element("button", zx_props("onClick", preview("togglePreview")),
                 zx_list("Close preview"));
  return zx_element("div", zx_props("className", "inspector-controls"),
                    zx_list(placement, close));
}
static Value empty(int count) {
  return zx_list(line(count ? zx_join(zx_text(count), " items selected")
                            : zx("No selection")),
                 controls());
}
static Value content(Value entry, Value name, Value path, Value image,
                     int photo, Value dimensions, Value action, Value text) {
  Value nodes = zx_array();
  if (present(image))
    push(nodes,
         zx_element("img",
                    zx_props("className",
                             photo ? "inspector-photo" : "inspector-icon",
                             "src", image, "alt", name),
                    zx_array()));
  push(nodes, zx_element("span",
                         zx_props("className", "inspector-name", "title", path),
                         zx_list(name)));
  Value label = zx_call(zx_import("./file-type.c", "entryType"), entry),
        size = zx_get(entry, "size");
  if (eq(zx_get(entry, "kind"), "file") && present(size))
    label = zx_join(label, " · ", zx_call(model("formatSize"), size));
  push(nodes, line(label));
  if (field(entry, "linkTarget"))
    push(nodes, line(zx_join("Target: ", zx_get(entry, "linkTarget"))));
  if (zx_truth(dimensions))
    push(nodes, line(dimensions));
  if (present(zx_get(entry, "mode")))
    push(nodes, line(zx_call(model("permissions"), zx_get(entry, "mode"))));
  if (zx_truth(action))
    push(nodes, zx_element("button", zx_props("onClick", action),
                           zx_list("Enlarge preview")));
  push(nodes, controls());
  if (zx_truth(text))
    push(nodes, zx_element("p", zx_props("className", "inspector-excerpt"),
                           zx_list(zx_method(text, "slice", 0, 2048))));
  return nodes;
}
static void enlarge(Value pane) {
  zx_call(network("remoteCommand"), pane, "preview");
}
static Value mounted(Value tab) {
  Value pane = read(navField("activePane"));
  Value listing = zx_call(network("networkListing"), zx_get(tab, "cwd"));
  Value rows = zx_call(network("networkRows"), pane, tab, listing);
  Value selected = zx_call(zx_import("./network-rules.c", "selectedLocations"), tab, rows);
  if (zx_length(selected) != 1)
    return empty(zx_length(selected));
  Value item = zx_get(selected, 0), uri = zx_get(item, "uri");
  Value result = read(zx_call(zx_import("./server-preview.c", "previewSignal")));
  if (!zxv_equal(zx_get(result, "uri"), uri))
    result = zx_object();
  Value entry = zx_call(zx_import("./network-entry.c", "serverEntry"), item);
  zx_set(entry, "linkTarget", zx_get(item, "linkTarget"));
  zx_set(entry, "size", zx_get(item, "size"));
  zx_set(entry, "mode", zxv_undefined());
  Value action = field(item, "file") ? zx_bind(enlarge, pane) : zx_null();
  Value nodes =
      content(entry, zx_get(item, "name"), uri, zx_get(result, "image"), 1,
              zx_get(result, "dimensions"), action, zx_get(result, "text"));
  if (field(result, "error"))
    push(nodes, zx_element("p", zx_object(), zx_list(zx_get(result, "error"))));
  return nodes;
}
static Value local(Value tab) {
  int count =
      zx_number(zx_call(store("selectionCount"), zx_get(tab, "selected")));
  Value entry = zx_get(zx_get(tab, "entries"), zx_call(store("targetIndex")));
  if (count > 1 || !zx_truth(entry))
    return empty(count > 1 ? count : 0);
  Value path = zx_call(store("entryPath"), tab, entry),
        revision = zx_get(entry, "revision");
  if (!present(revision))
    revision = zx_text(zx_get(entry, "modified"));
  int regular = eq(zx_get(entry, "kind"), "file") && !field(entry, "link");
  int photo =
      regular &&
      eq(zx_call(zx_import("./file-type.c", "entryType"), entry), "Image");
  int text =
      regular &&
      zx_truth(zx_call(zx_import("./file-type.c", "isTextEntry"), entry)) &&
      number(entry, "size") <= 65536;
  // Never follow a link or read a large or special file on focus.
  if (!zxv_equal(previousPath, path) ||
      !zxv_equal(previousRevision, revision)) {
    previousPath = path;
    previousRevision = revision;
    excerpt = zx("");
    if (text) {
      Value request = zx_props("action", "text", "path", path, "expected",
                               zx_get(entry, "revision"));
      Value result = zx_call(
          zx_import("ziran/namespace/filesystem.c", "filesystem_request"),
          request);
      if (field(result, "ok") && field(result, "text"))
        excerpt = zx_method(zx_get(result, "text"), "slice", 0, 2048);
    }
  }
  Value size = photo ? zx_call(art("artworkValue"), "previewSize") : zx(96);
  zx_call(art("requestArtwork"), path, revision, size, zx_bool(photo));
  Value item = zx_call(art("artwork"), path, revision, size, zx_bool(photo));
  if (!zx_truth(item))
    item = zx_object();
  Value dimensions = field(item, "dimensions")
                         ? zx_join(zx_get(item, "dimensions"), " px")
                         : zx_null();
  return content(entry, zx_get(entry, "name"), path, zx_get(item, "image"),
                 photo, dimensions,
                 photo || text ? art("previewSelection") : zx_null(),
                 text ? excerpt : zx_null());
}
Value PreviewPane(void) {
  if (!enabled(zx_call(preview("previewVisible"))))
    return zx_element("div", zx_props("when", zx_bool(0)), zx_array());
  Value tab = current();
  int remote =
      zx_truth(zx_get(storeField("mountedParents"), zx_get(tab, "cwd")));
  return zx_element(
      "div",
      zx_props("className", "explorer-inspector", "aria-label", "Preview"),
      remote ? mounted(tab) : local(tab));
}
