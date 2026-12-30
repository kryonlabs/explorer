// Retain the tab's identity and view preferences. A change of folder
// detaches remote selections, and leaving search drops its cursor state.
static Value withFields(Value tab, Value fields) {
  Value next = copyFields(object(), tab), keys = zxv_keys(fields);
  for (int i = 0; i < length(keys); i++) {
    Value key = at(keys, i), value = get(fields, key);
    if (!same(value, missing))
      set(next, key, value);
  }
  if (!same(get(fields, "cwd"), missing)) {
    set(next, "remote", missing);
    set(next, "returnFolder", missing);
  } else if (field(fields, "searching"))
    set(next, "returnFolder", missing);
  if (same(get(fields, "searching"), yes(0)))
    set(next, "search", missing);
  return next;
}
// Listing ------------------------------------------------------------------
void disposeTab(Value tab) {
  call(host("closeBranches"), tab);
  if (!same(get(tab, "search"), missing) &&
      (numberOf(get(get(tab, "search"), "cursor")) > 0)) {
    call(host("filesystem"), props("action", str("close"), "handle",
                                   get(get(tab, "search"), "cursor")));
    set(get(tab, "search"), "cursor", num(0));
  }
  if (!same(get(tab, "directory"), missing)) {
    call(host("closeDirectory"), get(tab, "directory"));
  }
}

static Value selectionKey(Value entry) {
  return (same(get(entry, "id"), missing)
              ? (!same(get(entry, "path"), missing) ? get(entry, "path")
                                                    : get(entry, "name"))
              : get(entry, "id"));
}

static Value applyDirectory(Value tab, Value directory) {
  if (!flag("expandable") || !eq(get(tab, "viewMode"), "list")) {
    call(host("closeBranches"), tab);
  }
  Value roots = call(host("directoryEntries"), directory,
                     yes(same(get(tab, "cwd"), state("trashFolder"))),
                     get(tab, "sortMode"), get(tab, "sortReverse"),
                     get(tab, "showHidden"));
  Value entries = call(host("expandedRows"), tab, roots);
  Value kept = object();
  Value names = object();
  Value relevant = object();
  Value duplicates = object();
  Value seen = object();
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    Value entry = at(get(tab, "entries"), i);
    if ((!truth(at(get(tab, "selected"), i)) &&
         !same(num(i), get(tab, "anchor"))) &&
        !same(num(i), get(tab, "focus"))) {
      continue;
    }
    Value id = selectionKey(entry);
    set(relevant, id, yes(1));
    if (truth(at(get(tab, "selected"), i))) {
      set(kept, id, yes(1));
      set(names, join(zx_text(id), str("/"), zx_text(entryPath(tab, entry))),
          yes(1));
    }
  }
  // Only selected, focused and anchored identities can need disambiguation.
  // Indexing every path here makes large folders expensive to refresh.
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    Value id = selectionKey(at(get(tab, "entries"), i));
    if (truth(get(relevant, id))) {
      if (truth(get(seen, id))) {
        set(duplicates, id, yes(1));
      }
      set(seen, id, yes(1));
    }
  }
  Value present = object();
  for (int i = 0; (i < length(entries)); i++) {
    Value id = selectionKey(at(entries, i));
    if (truth(get(relevant, id))) {
      if (truth(get(present, id))) {
        set(duplicates, id, yes(1));
      }
      set(present, id, yes(1));
    }
  }
  Value selected = array();
  Value focusRow = num(fmax(0, numberOf(num(fmin(numberOf(get(tab, "focus")),
                                                 length(entries) - 1)))));
  Value anchor = num(-1);
  for (int i = 0; (i < length(entries)); i++) {
    Value id = selectionKey(at(entries, i));
    push(selected,
         truth(get(duplicates, id))
             ? yes(same(
                   get(names, join(zx_text(id), str("/"),
                                   zx_text(entryPath(tab, at(entries, i))))),
                   yes(1)))
             : yes(same(get(kept, id), yes(1))));
    if ((((numberOf(get(tab, "focus")) >= 0) &&
          (numberOf(get(tab, "focus")) < length(get(tab, "entries")))) &&
         same(id, selectionKey(get(get(tab, "entries"), get(tab, "focus"))))) &&
        (!truth(get(duplicates, id)) ||
         same(entryPath(tab, get(get(tab, "entries"), get(tab, "focus"))),
              entryPath(tab, at(entries, i))))) {
      focusRow = num(i);
    }
    if ((((numberOf(get(tab, "anchor")) >= 0) &&
          (numberOf(get(tab, "anchor")) < length(get(tab, "entries")))) &&
         same(id,
              selectionKey(get(get(tab, "entries"), get(tab, "anchor"))))) &&
        (!truth(get(duplicates, id)) ||
         same(entryPath(tab, get(get(tab, "entries"), get(tab, "anchor"))),
              entryPath(tab, at(entries, i))))) {
      anchor = num(i);
    }
  }
  return withFields(
      tab, props("directory", directory, "hiddenRows",
                 num(length(get(directory, "entries")) - length(roots)),
                 "entries", entries, "selected", selected, "focus", focusRow,
                 "anchor", anchor, "searching", yes(0)));
}

void visitMounted(Value uri, Value name, Value parent) {
  if (same(parent, missing))
    parent = host("NETWORK");
  set(host("networkNames"), uri, name);
  set(host("mountedParents"), uri, parent);
  navigateTracked(uri);
}

Value isNetwork(Value path) {
  return call(host("isNetworkPath"), path, host("networkNames"));
}

Value virtualName(Value path) {
  return call(host("virtualLabel"), path, host("networkNames"));
}

Value breadcrumbPaths(Value cwd) {
  return call(host("breadcrumbTrail"), cwd, host("mountedParents"),
              host("networkNames"));
}

static Value requireFolder(Value path) {
  if (!truth(virtualName(path))) {
    return yes(1);
  }
  write("error", str("Open a folder before performing this action"));
  return yes(0);
}

Value isRecent(void) {
  return yes(same(get(currentTab(), "cwd"), host("RECENT")));
}

Value refreshTab(Value tab) {
  if (same(get(tab, "cwd"), host("COMPUTER")) ||
      truth(isNetwork(get(tab, "cwd")))) {
    disposeTab(tab);
    save("refreshFailure", str(""));
    return copyFields(copyFields(object(), tab),
                      props("directory", missing, "search", missing,
                            "searching", yes(0), "entries", array(), "selected",
                            array(), "anchor", num(-1), "focus", num(0)));
  }
  if (same(get(tab, "cwd"), host("RECENT"))) {
    save("refreshFailure", str(""));
    return beginSearch(tab, str(""));
  }
  Value directory =
      call(host("openDirectory"), get(tab, "cwd"),
           props("hidden", yes(1), "sort",
                 ((eq(get(tab, "sortMode"), "type") ||
                   eq(get(tab, "sortMode"), "modified")) ||
                  eq(get(tab, "sortMode"), "size"))
                     ? get(tab, "sortMode")
                     : str("name"),
                 "reverse", get(tab, "sortReverse"), "watch",
                 yes(field(host("fileSupport"), "ok") &&
                     same(get(host("fileSupport"), "watch"), yes(1)))));
  save("refreshFailure", get(directory, "error"));
  if (!eq(get(directory, "error"), "")) {
    call(host("closeDirectory"), directory);
    return tab;
  }
  if (((field(tab, "directory") && !field(tab, "searching")) &&
       same(get(get(tab, "directory"), "path"), get(tab, "cwd"))) &&
      truth(optional(get(tab, "branches"), str("length")))) {
    call(host("closeDirectory"), get(tab, "directory"));
    call(host("refreshBranches"), tab,
         yes(field(host("fileSupport"), "ok") &&
             same(get(host("fileSupport"), "watch"), yes(1))));
  } else {
    disposeTab(tab);
  }
  // Keep a complete snapshot until the last page arrives. Otherwise a
  // selection outside the first page disappears on Reload or a sort change.
  if ((field(directory, "loading") && !field(tab, "searching")) &&
      (length(get(tab, "entries")) > 0)) {
    return withFields(tab, props("directory", directory));
  }
  return applyDirectory(tab, directory);
}

static Value refreshAfterJob(Value tab) {
  Value next = withFields(tab, object());
  set(next, "seenChanges", state("fileChanges"));
  if (field(next, "searching") &&
      !truth(optional(get(next, "search"), str("remote")))) {
    return beginSearch(next, get(next, "searchQuery"));
  }
  Value directory = get(next, "directory");
  if (!same(directory, missing) && !field(directory, "closed")) {
    call(host("refreshBranches"), next,
         yes(field(host("fileSupport"), "ok") &&
             same(get(host("fileSupport"), "watch"), yes(1))));
    call(host("refreshDirectory"), directory);
    if (eq(get(directory, "error"), "") && !field(directory, "loading")) {
      return applyDirectory(next, directory);
    }
  }
  return next;
}

Value tickTab(Value tab, Value time) {
  if (!same(get(tab, "seenChanges"), state("fileChanges"))) {
    return refreshAfterJob(tab);
  }
  Value directory = get(tab, "directory");
  if (field(tab, "searching")) {
    return (truth(optional(get(tab, "search"), str("remote")))
                ? tab
                : tickSearch(tab));
  }
  Value changed = call(host("tickBranches"), tab, time);
  if (same(directory, missing) ||
      (!truth(call(host("tickDirectory"), directory, time)) &&
       !truth(changed))) {
    return tab;
  }
  if (!eq(get(directory, "error"), "")) {
    if (same(tab, currentTab())) {
      write("error", get(directory, "error"));
    }
    return tab;
  }
  return applyDirectory(tab, directory);
}

Value tickFilesystem(Value time) {
  Value changed = tickProperties();
  Value failed = call(host("pollGuestApps"));
  if (truth(failed)) {
    write("error", failed);
    changed = yes(1);
  }
  if (truth(tickOperations())) {
    changed = yes(1);
  }
  Value list = read("tabs");
  Value next = array();
  for (int i = 0; (i < length(list)); i++) {
    Value tab = tickTab(at(list, i), time);
    if (!same(tab, at(list, i))) {
      if (same(num(length(next)), num(0))) {
        next = method(list, "slice");
      }
      set(next, num(i), tab);
      if (same(num(i), read("active")) && !flag("busy")) {
        write("status", listingMessage(tab));
      }
    }
  }
  if (length(next) > 0) {
    write("tabs", next);
    changed = yes(1);
  }
  return changed;
}
