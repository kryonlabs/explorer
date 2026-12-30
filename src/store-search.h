// Search ---------------------------------------------------------------------
static Value beginSearch(Value tab, Value query) {
  disposeTab(tab);
  Value pending = listOf(get(tab, "cwd"));
  Value failure = str("");
  if (same(get(tab, "cwd"), host("RECENT"))) {
    Value result = call(host("recentFiles"), props("op", str("recent")));
    pending = (field(result, "ok") ? get(result, "paths") : array());
    if (!field(result, "ok")) {
      failure = get(result, "message");
    }
  }
  return withFields(
      tab,
      props("entries", array(), "selected", array(), "focus", num(0), "anchor",
            num(-1), "searching", yes(1), "searchQuery", query, "search",
            props("accents", read("matchAccents"), "sensitive",
                  read("matchCase"), "query",
                  call(host("searchKey"), query, read("matchAccents"),
                       read("matchCase")),
                  "remote",
                  truth(get(host("mountedParents"), get(tab, "cwd")))
                      ? props("locations", array(), "message", str(""),
                              "parents", object(), "names", object(),
                              "revision", read("networkRevision"))
                      : missing,
                  "pending", pending, "head", num(0), "cursor", num(0),
                  "skipped", truth(failure) ? num(1) : num(0), "failure",
                  failure)));
}

// Recursive results may have identical basenames. Keep focus and selection by
// path.
Value orderResults(Value tab) {
  if (field(tab, "directory") &&
      truth(optional(get(tab, "branches"), str("length")))) {
    return applyDirectory(tab, get(tab, "directory"));
  }
  Value entries = call(host("sortedEntries"), get(tab, "entries"),
                       get(tab, "sortMode"), get(tab, "sortReverse"));
  Value selected = array();
  Value marked = object();
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (truth(at(get(tab, "selected"), i))) {
      set(marked, entryPath(tab, at(get(tab, "entries"), i)), yes(1));
    }
  }
  Value row = num(0);
  Value anchor = num(-1);
  for (int i = 0; (i < length(entries)); i++) {
    push(selected,
         yes(same(get(marked, entryPath(tab, at(entries, i))), yes(1))));
    if (same(at(entries, i), get(get(tab, "entries"), get(tab, "focus")))) {
      row = num(i);
    }
    if (same(at(entries, i), get(get(tab, "entries"), get(tab, "anchor")))) {
      anchor = num(i);
    }
  }
  return withFields(tab, props("entries", entries, "selected", selected,
                               "focus", row, "anchor", anchor));
}

// A frame consumes at most one provider page. Navigation owns cursor disposal.
static Value tickSearch(Value tab) {
  Value search = get(tab, "search");
  if (same(search, missing) ||
      (numberOf(get(search, "head")) >= length(get(search, "pending")))) {
    return tab;
  }
  if (same(get(tab, "cwd"), host("RECENT"))) {
    Value entries = get(tab, "entries");
    Value selected = get(tab, "selected");
    Value limit = num(fmin(numberOf(get(search, "head")) + 12,
                           length(get(search, "pending"))));
    while (numberOf(get(search, "head")) < numberOf(limit)) {
      Value path = get(get(search, "pending"), get(search, "head"));
      set(search, "head", num(numberOf(get(search, "head")) + 1));
      Value name = call(host("baseName"), path);
      if (field(search, "query") &&
          !truth(call(host("searchMatches"), get(search, "query"), name,
                      get(search, "accents"), get(search, "sensitive")))) {
        continue;
      }
      Value result =
          call(host("filesystem"), props("action", str("stat"), "path", path));
      if (!field(result, "ok") || !field(result, "entry")) {
        continue;
      }
      if (!field(tab, "showHidden") &&
          truth(call(
              host("isHidden"), name,
              yes(eq(get(get(result, "entry"), "kind"), "file")),
              call(host("hiddenNames"), call(host("parentPath"), path))))) {
        continue;
      }
      Value entry = call(host("fileEntry"), get(result, "entry"), path);
      set(entry, "path", path);
      set(entry, "name", name);
      push(entries, entry);
      push(selected, yes(0));
    }
    return withFields(tab, props("entries", entries, "selected", selected));
  }
  Value at = get(get(search, "pending"), get(search, "head"));
  Value page =
      ((numberOf(get(search, "cursor")) > 0)
           ? call(host("filesystem"),
                  props("action", str("next"), "handle", get(search, "cursor")))
           : call(host("filesystem"),
                  props("action", str("list"), "path", at)));
  if (!field(page, "ok")) {
    disposeTab(tab);
    set(search, "skipped", num(numberOf(get(search, "skipped")) + 1));
    set(search, "failure", get(page, "message"));
    set(get(search, "pending"), get(search, "head"), str(""));
    set(search, "head", num(numberOf(get(search, "head")) + 1));
    return ((numberOf(get(search, "head")) >= length(get(search, "pending")))
                ? orderResults(tab)
                : withFields(tab, object()));
  }
  set(search, "cursor",
      same(get(page, "cursor"), missing) ? num(0) : get(page, "cursor"));
  Value items =
      (same(get(page, "entries"), missing) ? array() : get(page, "entries"));
  // These arrays belong to this search. Append in place and publish a fresh tab
  // so scanning another page doesn't copy every previous result.
  Value names =
      (field(tab, "showHidden") ? missing : call(host("hiddenNames"), at));
  Value results = get(tab, "entries");
  Value selected = get(tab, "selected");
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    if (truth(names) &&
        truth(call(host("isHidden"), get(item, "name"),
                   yes(eq(get(item, "kind"), "file")), names))) {
      continue;
    }
    Value path = call(host("joinPath"), at, get(item, "name"));
    if ((field(tab, "recursive") && eq(get(item, "kind"), "directory")) &&
        !field(item, "link")) {
      push(get(search, "pending"), path);
    }
    if (truth(call(host("searchMatches"), get(search, "query"),
                   get(item, "name"), get(search, "accents"),
                   get(search, "sensitive")))) {
      Value entry = call(host("fileEntry"), item, path);
      set(entry, "path", path);
      push(results, entry);
      push(selected, yes(0));
    }
  }
  if (same(get(search, "cursor"), num(0)) &&
      (numberOf(get(search, "head")) < length(get(search, "pending")))) {
    set(get(search, "pending"), get(search, "head"), str(""));
    set(search, "head", num(numberOf(get(search, "head")) + 1));
  }
  Value next = withFields(tab, props("entries", results, "selected", selected));
  return ((numberOf(get(search, "head")) >= length(get(search, "pending")))
              ? orderResults(next)
              : next);
}

Value runSearch(Value query, Value recursive) {
  if (same(recursive, missing))
    recursive = searchSubfolders();
  Value searched = beginSearch(
      withFields(currentTab(), props("recursive", recursive)), query);
  if (truth(optional(get(searched, "search"), str("remote")))) {
    set(searched, "remote", missing);
  }
  commit(searched, listingMessage(searched), str(""));
  return missing;
}
