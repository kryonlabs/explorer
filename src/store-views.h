Value iconSize(Value tab) { return get(host("ZOOM_LEVELS"), get(tab, "zoom")); }

Value canExpand(Value tab, Value entry) {
  return yes(((((((flag("expandable") && eq(get(tab, "viewMode"), "list")) &&
                  !field(tab, "searching")) &&
                 !same(get(tab, "directory"), missing)) &&
                !truth(virtualName(get(tab, "cwd")))) &&
               !same(get(tab, "cwd"), state("trashFolder"))) &&
              eq(get(entry, "kind"), "dir")) &&
             !field(entry, "link"));
}

void toggleExpanded(Value index) {
  Value tab = currentTab();
  Value entry = get(get(tab, "entries"), index);
  if ((!truth(entry) || !field(tab, "directory")) ||
      !truth(canExpand(tab, entry))) {
    return;
  }
  Value path = entryPath(tab, entry);
  Value branches =
      (!same(get(tab, "branches"), missing) ? get(tab, "branches") : array());
  Value next = array();
  for (int i = 0; (i < length(branches)); i++) {
    Value branch = at(branches, i);
    if (same(get(get(branch, "directory"), "path"), path)) {
      call(host("closeDirectory"), get(branch, "directory"));
    } else {
      push(next, branch);
    }
  }
  if (!field(entry, "expanded")) {
    Value directory =
        call(host("openDirectory"), path,
             props("hidden", get(tab, "showHidden"), "watch",
                   yes(field(host("fileSupport"), "ok") &&
                       same(get(host("fileSupport"), "watch"), yes(1)))));
    if (field(directory, "error")) {
      write("error", get(directory, "error"));
      call(host("closeDirectory"), directory);
      return;
    }
    push(next, props("directory", directory, "id", get(entry, "id"), "hidden",
                     get(tab, "showHidden")));
  }
  Value changed = applyDirectory(
      copyFields(copyFields(object(), tab), props("branches", next)),
      get(tab, "directory"));
  commit(changed, listingMessage(changed), str(""));
}

Value modeIndex(Value mode) {
  return (eq(mode, "icons") ? num(0) : (eq(mode, "list") ? num(1) : num(2)));
}

void setViewMode(Value mode) {
  Value tab = currentTab();
  Value next =
      withFields(tab, props("viewMode", mode, "zoom",
                            get(get(tab, "zoomLevels"), modeIndex(mode))));
  if ((!eq(mode, "list") && field(next, "directory")) &&
      truth(optional(get(next, "branches"), str("length")))) {
    call(host("closeBranches"), next);
    next = applyDirectory(next, get(next, "directory"));
  }
  commit(next, join(str("View: "), zx_text(mode)), str(""));
}

Value canSortBy(Value mode) {
  Value tab = currentTab();
  if (eq(mode, "location")) {
    return (field(tab, "searching") ? get(tab, "searching") : isRecent());
  }
  if (eq(mode, "deleted") || eq(mode, "original")) {
    return isTrash();
  }
  if (eq(mode, "links")) {
    return yes(!truth(get(host("mountedParents"), get(tab, "cwd"))));
  }
  return yes(1);
}

static Value sortOption(Value rows, Value id) {
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    if (same(get(item, "mode"), id))
      return at(rows, row);
  }
  return missing;
}
void sortCommand(Value id) {
  Value tab = currentTab();
  if ((eq(id, "ascending") || eq(id, "descending")) || eq(id, "reverse")) {
    setSortMode(get(tab, "sortMode"), eq(id, "reverse")
                                          ? yes(!field(tab, "sortReverse"))
                                          : yes(eq(id, "descending")));
    return;
  }
  Value option = sortOption(host("sortOptions"), id);
  if (truth(option) && truth(canSortBy(get(option, "mode")))) {
    setSortMode(get(option, "mode"), get(tab, "sortReverse"));
  }
}

void setSortMode(Value mode, Value descending) {
  Value tab = currentTab();
  Value reversed =
      (same(descending, missing)
           ? yes(same(get(tab, "sortMode"), mode) && !field(tab, "sortReverse"))
           : descending);
  Value changed =
      withFields(tab, props("sortMode", mode, "sortReverse", reversed));
  Value next =
      (field(tab, "searching") ? orderResults(changed) : refreshTab(changed));
  commit(next,
         join(str("Sort: "), zx_text(mode),
              zx_text(truth(reversed) ? str(" (reversed)") : str(""))),
         str(""));
}

void toggleHidden(void) {
  Value tab = currentTab();
  Value changed =
      withFields(tab, props("showHidden", yes(!field(tab, "showHidden"))));
  Value next =
      (field(tab, "searching") ? beginSearch(changed, get(tab, "searchQuery"))
                               : refreshTab(changed));
  commit(
      next,
      join(zx_text(field(next, "showHidden") ? str("Showing") : str("Hiding")),
           str(" hidden files")),
      str(""));
}

static Value zoomLevelsFor(Value rows, Value tab, Value level) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value value = at(rows, row);
    Value index = num(row);
    push(out, same(index, modeIndex(get(tab, "viewMode"))) ? level : value);
  }
  return out;
}
void changeZoom(Value direction) {
  Value tab = currentTab();
  Value level =
      (same(direction, num(0))
           ? get(host("DEFAULT_ZOOM"), modeIndex(get(tab, "viewMode")))
           : num(numberOf(get(tab, "zoom")) + numberOf(direction)));
  if (numberOf(level) < 0) {
    level = num(0);
  }
  if (numberOf(level) >= length(host("ZOOM_LEVELS"))) {
    level = num(length(host("ZOOM_LEVELS")) - 1);
  }
  Value next = withFields(tab, props("zoom", level));
  set(next, "zoomLevels", zoomLevelsFor(get(tab, "zoomLevels"), tab, level));
  commit(next, join(str("Icon size: "), zx_text(iconSize(next))), str(""));
}
