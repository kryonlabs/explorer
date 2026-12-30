static Value mountedServer(Value rows, Value path) {
  for (int row = 0; row < length(rows); row++) {
    Value device = at(rows, row);
    if ((field(device, "uri") && field(device, "path")) &&
        (same(path, get(device, "path")) ||
         truth(method(path, "startsWith",
                      join(zx_text(get(device, "path")), str("/"))))))
      return yes(1);
  }
  return yes(0);
}
Value serverPath(Value path) {
  return yes(truth(get(host("mountedParents"), path)) ||
             truth(mountedServer(read("mountedDevices"), path)));
}

Value searchSubfolders(void) {
  return (truth(serverPath(get(currentTab(), "cwd")))
              ? read("includeServerSubfolders")
              : read("includeSubfolders"));
}

void toggleSearchSubfolders(void) {
  Value pref = (truth(serverPath(get(currentTab(), "cwd")))
                    ? host("includeServerSubfolders")
                    : host("includeSubfolders"));
  set(pref, "value", yes(!field(pref, "value")));
}

void localFilesChanged(void) {
  save("fileChanges", num(numberOf(state("fileChanges")) + 1));
}

void editLocation(void) {
  write("locationText", get(currentTab(), "cwd"));
  write("editingLocation", yes(1));
  call(host("focus"), str("explorer-address"));
}

Value currentTab(void) { return get(read("tabs"), read("active")); }

static void commit(Value next, Value message, Value failure) {
  Value list = method(read("tabs"), "slice");
  set(list, read("active"), next);
  write("tabs", list);
  write("status", message);
  write("error", (length(failure) > 0) ? failure : state("refreshFailure"));
  save("refreshFailure", str(""));
}

Value bookmarkLabel(Value path, Value compact) {
  Value label = get(read("bookmarkLabels"), path);
  if (zxv_is_string(label) && (length(label) > 0)) {
    return label;
  }
  if (!truth(compact)) {
    return path;
  }
  if (eq(path, "/")) {
    return str("File System");
  }
  if ((same(path, host("NETWORK")) || same(path, host("COMPUTER"))) ||
      same(path, host("RECENT"))) {
    return virtualName(path);
  }
  Value name =
      call(host("baseName"), truth(method(path, "endsWith", str("/")))
                                 ? method(path, "slice", num(0), num(-1))
                                 : path);
  return (eq(method(path, "charAt", num(0)), "/")
              ? name
              : call(host("decodeURIComponent"), name));
}

static Value withoutBookmark(Value rows, Value path) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    if (!same(item, path))
      push(out, at(rows, row));
  }
  return out;
}
void toggleBookmark(Value path) {
  if (numberOf(method(read("bookmarks"), "indexOf", path)) < 0) {
    return;
  }
  Value hidden = read("hiddenBookmarks");
  write("hiddenBookmarks",
        (numberOf(method(hidden, "indexOf", path)) < 0)
            ? method(method(hidden, "slice"), "concat", listOf(path))
            : withoutBookmark(hidden, path));
  saveBookmarks();
}

static Value visibleBookmarks(Value rows) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value path = at(rows, row);
    if (numberOf(method(read("bookmarks"), "indexOf", path)) >= 0)
      push(out, at(rows, row));
  }
  return out;
}
static void saveBookmarks(void) {
  Value labels = object();
  for (int i = 0; (i < length(read("bookmarks"))); i++) {
    Value path = at(read("bookmarks"), i);
    Value label = get(read("bookmarkLabels"), path);
    if (zxv_is_string(label) && (length(label) > 0)) {
      set(labels, path, label);
    }
  }
  write("bookmarkLabels", labels);
  Value hidden = visibleBookmarks(read("hiddenBookmarks"));
  write("hiddenBookmarks", hidden);
  Value items =
      props("items", read("bookmarks"), "labels", labels, "hidden", hidden);
  call(host("writeData"), str("explorer"), str("bookmarks"),
       call(host("stringify"), items));
}
