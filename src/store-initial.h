// Only the desktop's full namespace can use host paths and XDG place names.
static int absolutePath(Value path) {
  return truth(path) && eq(method(path, "charAt", num(0)), "/");
}
static Value configDirectory(void) {
  Value path = call(host("env"), str("XDG_CONFIG_HOME"));
  return absolutePath(path)
             ? path
             : call(host("joinPath"), state("home"), str(".config"));
}
Value initializeFolders(void) {
  Value guest = call(host("env"), str("ZX_NAMESPACE_HOME"));
  int desktop = eq(call(host("env"), str("ZX_NAMESPACE_ROOT")), "/");
  Value path = absolutePath(guest) ? guest
               : desktop           ? call(host("env"), str("HOME"))
                                   : missing;
  Value home = absolutePath(path) ? call(host("normalize"), path) : str("/");
  save("home", home);
  Value configured = object();
  if (desktop && !truth(guest)) {
    Value file =
        call(host("joinPath"), configDirectory(), str("user-dirs.dirs"));
    Value result =
        call(host("filesystem"), props("action", str("text"), "path", file));
    if (field(result, "ok"))
      configured =
          call(host("userFolders"),
               field(result, "text") ? get(result, "text") : str(""), home);
  }
  save("configured", configured);
  return home;
}
Value userFolder(Value key, Value name) {
  Value path = get(state("configured"), join(str("XDG_"), key, str("_DIR"))),
        home = state("home");
  if (!truth(path))
    return call(host("joinPath"), home, name);
  Value folder = call(host("normalize"), path);
  return same(folder, home) ? str("") : folder;
}
Value makeTab(Value cwd) {
  int id = numberOf(state("nextTabId")) + 1;
  save("nextTabId", num(id));
  Value levels = host("DEFAULT_ZOOM");
  Value tab = props("id", join(str("tab-"), zx_text(num(id))), "seenChanges",
                    state("fileChanges"), "cwd", cwd, "back", array(),
                    "forward", array(), "entries", array(), "selected", array(),
                    "focus", num(0), "anchor", num(-1));
  set(tab, "showHidden", yes(0));
  set(tab, "sortMode", str("name"));
  set(tab, "sortReverse", yes(0));
  set(tab, "viewMode", str("icons"));
  set(tab, "zoom", at(levels, 0));
  set(tab, "zoomLevels", method(levels, "slice", num(0)));
  set(tab, "searching", yes(0));
  set(tab, "recursive", yes(1));
  set(tab, "searchQuery", str(""));
  return tab;
}
Value loadBookmarks(void) {
  Value text = call(host("readData"), str("explorer"), str("bookmarks"),
                    str(" {\"items\": []}"));
  Value parsed = call(host("parseJson"), text), out = array();
  if (!field(parsed, "ok"))
    return out;
  Value saved = get(parsed, "value");
  if (!truth(call(host("isRecord"), saved)))
    return out;
  Value labels = object(), names = get(saved, "labels"),
        hidden = get(saved, "hidden");
  Value values =
      truth(call(host("isList"), saved)) ? saved : get(saved, "items");
  int named = truth(call(host("isRecord"), names));
  if (truth(call(host("isList"), values))) {
    for (int i = 0; i < length(values); i++) {
      Value item = at(values, i);
      if (!zxv_is_string(item) || !truth(call(host("bookmarkAddress"), item)))
        continue;
      push(out, item);
      if (named && zxv_is_string(get(names, item)))
        set(labels, item, get(names, item));
    }
  }
  if (truth(call(host("isList"), hidden))) {
    Value kept = array();
    for (int i = 0; i < length(out); i++)
      if (numberOf(method(hidden, "indexOf", at(out, i))) >= 0)
        push(kept, at(out, i));
    write("hiddenBookmarks", kept);
  }
  write("bookmarkLabels", labels);
  return out;
}
