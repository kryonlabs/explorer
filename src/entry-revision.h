static Value entryRevision(Value entry) {
  Value revision = zx_get(entry, "revision");
  return zxv_equal(revision, zxv_undefined())
             ? zx_text(zx_get(entry, "modified"))
             : revision;
}
