#include <zx.h>

Value serverEntry(Value item) {
  Value link = zx_get(item, "link"), size = zx_get(item, "size");
  Value kind = zx_truth(link)                   ? zx("other")
               : zx_truth(zx_get(item, "file")) ? zx("file")
                                                : zx("dir");
  Value entry = zx_props("kind", kind, "link", link, "size",
                         zx_truth(size) ? size : zx(0));
  if (zx_truth(link) && zx_truth(zx_get(item, "browse")))
    zx_set(entry, "targetFolder", zx_bool(1));
  Value fields =
      zx_list("name", "revision", "mode", "uid", "gid", "allocatedSize",
              "accessed", "created", "changed", "modified");
  for (int i = 0; i < zx_length(fields); ++i) {
    Value key = zx_get(fields, i);
    zx_set(entry, key, zx_get(item, key));
  }
  return entry;
}

Value networkIcon(Value item, Value mounted) {
  /* GIO marks both discovered servers and mounted directories as browsable. */
  if (!zx_truth(mounted) && zx_truth(zx_get(item, "browse")))
    return zx("network-server");
  if (zx_truth(zx_get(item, "link")) && !zx_truth(zx_get(item, "browse")) &&
      !zx_truth(zx_get(item, "file")))
    return zx("emblem-symbolic-link");
  if (!zx_truth(zx_get(item, "file")))
    return zx("folder");
  // Classify the target only for drawing. File operations still see a link.
  Value entry = serverEntry(item);
  if (zx_truth(zx_get(item, "link"))) {
    zx_set(entry, "kind", "file");
    if (zx_truth(zx_get(item, "linkTarget")))
      zx_set(entry, "name", zx_get(item, "linkTarget"));
  }
  Value type = zx_call(zx_import("./file-type.c", "entryType"), entry);
  if (zx_equal(type, "Image"))
    return zx("image-x-generic");
  if (zx_equal(type, "Audio"))
    return zx("audio-x-generic");
  if (zx_equal(type, "Video"))
    return zx("video-x-generic");
  if (zx_equal(type, "Archive"))
    return zx("package-x-generic");
  if (zx_equal(type, "PDF document"))
    return zx("application-pdf");
  if (zx_equal(type, "Text document"))
    return zx("text-x-generic");
  return zx("application-octet-stream");
}
