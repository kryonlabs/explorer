// Bookmarks -------------------------------------------------------------------
Value canImportBookmarks(void) {
  return yes(eq(call(host("env"), str("ZX_NAMESPACE_ROOT")), "/"));
}

void importBookmarks(void) {
  if (!truth(canImportBookmarks())) {
    return;
  }
  Value path = call(host("joinPath"), call(host("configDirectory")),
                    str("gtk-3.0/bookmarks"));
  Value result =
      call(host("filesystem"), props("action", str("text"), "path", path));
  if (!field(result, "ok")) {
    write("error",
          join(zx_text(path), str(": "), zx_text(get(result, "message"))));
    return;
  }
  Value items = call(host("gtkBookmarks"),
                     field(result, "text") ? get(result, "text") : str(""));
  Value folders = array();
  for (int i = 0; (i < length(items)); i++) {
    Value address = get(at(items, i), "path");
    Value folder = (eq(method(address, "charAt", num(0)), "/")
                        ? call(host("normalize"), address)
                        : address);
    if ((numberOf(method(read("bookmarks"), "indexOf", folder)) >= 0) ||
        (numberOf(method(folders, "indexOf", folder)) >= 0)) {
      continue;
    }
    push(folders, folder);
    if (field(at(items, i), "label")) {
      set(read("bookmarkLabels"), folder, get(at(items, i), "label"));
    }
  }
  write("error", str(""));
  addFolderBookmarks(folders);
}

void addBookmarks(void) {
  Value tab = currentTab();
  Value folders = array();
  if (same(selectionCount(get(tab, "selected")), num(0))) {
    push(folders, get(tab, "cwd"));
  }
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    Value entry = at(get(tab, "entries"), i);
    if (truth(at(get(tab, "selected"), i)) && eq(get(entry, "kind"), "dir")) {
      push(folders, entryPath(tab, entry));
    }
  }
  addFolderBookmarks(folders);
}

void addFolderBookmarks(Value folders) {
  Value marks = method(read("bookmarks"), "slice");
  Value added = num(0);
  for (int i = 0; (i < length(folders)); i++) {
    if (!truth(call(host("bookmarkAddress"), at(folders, i)))) {
      write("error", str("This address cannot be saved as a bookmark"));
      continue;
    }
    if (numberOf(method(marks, "indexOf", at(folders, i))) < 0) {
      push(marks, at(folders, i));
      added = num(numberOf(added) + 1);
    }
  }
  write("bookmarks", marks);
  saveBookmarks();
  write("status", join(str("Added "), zx_text(added), str(" bookmarks")));
}

void removeBookmark(Value index) {
  if ((numberOf(index) < 0) || (numberOf(index) >= length(read("bookmarks")))) {
    return;
  }
  call(host("forgetBookmarkShortcut"), get(read("bookmarks"), index));
  Value marks = array();
  for (int i = 0; (i < length(read("bookmarks"))); i++) {
    if (!same(num(i), index)) {
      push(marks, at(read("bookmarks"), i));
    }
  }
  write("bookmarks", marks);
  saveBookmarks();
  write("status", str("Removed bookmark"));
}

void moveBookmark(Value index, Value delta) {
  Value target = num(numberOf(index) + numberOf(delta));
  if ((numberOf(index) < 0) || (numberOf(index) >= length(read("bookmarks")))) {
    return;
  }
  if ((numberOf(target) < 0) ||
      (numberOf(target) >= length(read("bookmarks")))) {
    return;
  }
  Value marks = method(read("bookmarks"), "slice");
  Value mark = get(marks, index);
  method(marks, "splice", index, num(1));
  method(marks, "splice", target, num(0), mark);
  write("bookmarks", marks);
  saveBookmarks();
}

void renameBookmark(Value index, Value value) {
  if ((numberOf(index) < 0) || (numberOf(index) >= length(read("bookmarks")))) {
    return;
  }
  set(read("bookmarkLabels"), get(read("bookmarks"), index), value);
  saveBookmarks();
  write("status", str("Renamed bookmark"));
}
