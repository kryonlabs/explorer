Value selectionCount(Value selected) {
  Value count = num(0);
  for (int i = 0; (i < length(selected)); i++) {
    if (truth(at(selected, i))) {
      count = num(numberOf(count) + 1);
    }
  }
  return count;
}

static Value toggledFields(Value rows, Value index) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value v = at(rows, row);
    Value i = num(row);
    push(out, same(i, index) ? yes(!truth(v)) : v);
  }
  return out;
}
void toggleStatusField(Value index) {
  if ((numberOf(index) < 0) ||
      (numberOf(index) >= length(host("statusOptions")))) {
    return;
  }
  write("statusFields", toggledFields(read("statusFields"), index));
  write("status", listingMessage(currentTab()));
}

Value listingMessage(Value tab) {
  // Mounted listings arrive separately and provide their own live summary.
  if (truth(get(host("mountedParents"), get(tab, "cwd")))) {
    return str("");
  }
  if (same(get(tab, "cwd"), host("COMPUTER")) ||
      truth(isNetwork(get(tab, "cwd")))) {
    return virtualName(get(tab, "cwd"));
  }
  if ((same(num(length(get(tab, "entries"))), num(0)) &&
       !same(get(tab, "directory"), missing)) &&
      field(get(tab, "directory"), "loading")) {
    return str("");
  }
  Value scope = str("");
  Value search = get(tab, "search");
  if (!same(search, missing)) {
    scope =
        (same(get(tab, "cwd"), host("RECENT"))
             ? str(" in Recent")
             : ((numberOf(get(search, "head")) < length(get(search, "pending")))
                    ? str(" · Searching…")
                    : str(" in search results")));
    if (numberOf(get(search, "skipped")) > 0) {
      scope = join(scope,
                   join(str(" · "), zx_text(get(search, "skipped")),
                        str(" skipped · "), zx_text(get(search, "failure"))));
    }
  } else if (!same(get(tab, "directory"), missing) &&
             !eq(get(get(tab, "directory"), "error"), "")) {
    scope = join(str(" · "), zx_text(get(get(tab, "directory"), "error")));
  } else if (!same(get(tab, "directory"), missing) &&
             !eq(get(get(tab, "directory"), "watchError"), "")) {
    scope = join(str(" · Watch failed · "),
                 zx_text(get(get(tab, "directory"), "watchError")));
  }
  Value totals = listingTotals();
  Value single = missing;
  for (int i = 0; (i < length(get(tab, "selected"))); i++) {
    if (!truth(at(get(tab, "selected"), i))) {
      continue;
    }
    single = at(get(tab, "entries"), i);
    countEntry(totals, single);
  }
  if (truth(single)) {
    return describeItems(totals, yes(1), scope, num(0), single);
  }
  Value directory = get(tab, "directory");
  // Expanded descendants belong to a different folder unless selected.
  {
    Value sequence = get(tab, "entries");
    for (int row = 0; row < length(sequence); row++) {
      Value item = at(sequence, row);
      if (!field(item, "depth")) {
        countEntry(totals, item);
      }
    }
  }
  Value hidden =
      ((((!truth(search) && !field(tab, "showHidden")) && truth(directory)) &&
        !truth(isTrashPath(get(tab, "cwd"))))
           ? (field(tab, "hiddenRows") ? get(tab, "hiddenRows") : num(0))
           : num(0));
  return describeItems(totals, yes(0), scope, hidden, missing);
}

Value listingTotals(void) {
  return props("count", num(0), "folders", num(0), "files", num(0), "bytes",
               num(0), "unknown", yes(0));
}

static void countEntry(Value totals, Value entry) {
  Value folder =
      yes(eq(get(entry, "kind"), "dir") || field(entry, "targetFolder"));
  countItem(totals, folder,
            yes(!truth(folder) && eq(get(entry, "kind"), "file")),
            get(entry, "size"));
}

void countItem(Value totals, Value folder, Value file, Value size) {
  set(totals, "count", num(numberOf(get(totals, "count")) + 1));
  if (truth(folder)) {
    set(totals, "folders", num(numberOf(get(totals, "folders")) + 1));
  }
  if (truth(file)) {
    set(totals, "files", num(numberOf(get(totals, "files")) + 1));
    if (same(size, missing)) {
      set(totals, "unknown", yes(1));
    } else {
      set(totals, "bytes",
          num(numberOf(get(totals, "bytes")) + numberOf(size)));
    }
  }
}

static Value statusLabel(Value key) {
  return call(zx_import("./sidebar-labels.c", "sidebarLabel"), key);
}
static Value statusCount(Value count, Value singular, Value plural) {
  return join(zx_text(count), str(" "),
              statusLabel(same(count, num(1)) ? singular : plural));
}

Value describeItems(Value totals, Value selected, Value scope, Value hidden,
                    Value single) {
  Value fields = read("statusFields");
  Value summary = totals;
  Value count = get(summary, "count");
  Value folders = get(summary, "folders");
  Value files = get(summary, "files");
  Value bytes = get(summary, "bytes");
  int es = truth(call(zx_import("./sidebar-labels.c", "spanishLocale")));
  int one = truth(selected) && same(count, num(1)) && truth(single);
  Value details = array();
  int fileIndex = -1;
  if (truth(selected) && !es)
    push(details, join(zx_text(count), str(" selected"), scope));
  if (one) {
    if (truth(at(fields, 0))) {
      Value name = get(single, "name");
      push(details, es ? join(str("«"), name, str("»")) : name);
    }
    if (!es && truth(at(fields, 1)))
      push(details, call(host("entryType"), single));
  } else {
    if (truth(folders))
      push(details, statusCount(folders, str("folder"), str("folders")));
    if (truth(files)) {
      fileIndex = length(details);
      push(details, statusCount(files, str("file"), str("files")));
    }
    Value other = num(numberOf(count) - numberOf(folders) - numberOf(files));
    if (truth(other) || !truth(count))
      push(details, statusCount(other, str(es ? "other item" : "item"),
                                str(es ? "other items" : "items")));
    if (!truth(selected) && !es)
      set(details, num(length(details) - 1),
          join(at(details, length(details) - 1), scope));
  }
  if (!es && truth(hidden) && truth(at(fields, 5)))
    push(details, join(zx_text(hidden), str(" hidden")));
  if (truth(files) && !field(totals, "unknown")) {
    Value size = call(host("formatSize"), bytes);
    if (truth(at(fields, 2))) {
      if (es)
        size = method(size, "replace", str("."), statusLabel(str(".")));
      if (es && !one) {
        set(details, num(fileIndex),
            join(at(details, fileIndex), str(": "), size));
      } else {
        push(details, size);
      }
    }
    if (truth(at(fields, 3)) &&
        (!truth(at(fields, 2)) || !same(size, call(host("byteCount"), bytes))))
      push(details, call(host("byteCount"), bytes));
  }
  if (es && one && truth(at(fields, 1))) {
    Value type = call(host("entryType"), single);
    if (truth(method(type, "endsWith", str(" file"))))
      type = join(str("archivo "), method(type, "slice", num(0), num(-5)));
    else
      type = statusLabel(type);
    push(details, type);
  }
  if (es && truth(hidden) && truth(at(fields, 5)))
    push(details, statusCount(hidden, str("hidden item"), str("hidden")));
  if (same(count, num(1)) && truth(optional(single, str("modified"))) &&
      truth(at(fields, 4)))
    push(details, call(host("modifiedLabel"), get(single, "modified")));
  Value message = method(details, "join", str(es ? " | " : " · "));
  if (!es)
    return message;
  if (truth(selected) && (!one || !length(details))) {
    if (!length(details))
      message = statusCount(count, str("other item"), str("other items"));
    message = join(statusLabel(str("Selection")), str(": "), message);
  }
  if (eq(scope, " in search results") || eq(scope, " in Recent"))
    scope = join(str(" "), statusLabel(method(scope, "slice", num(1))));
  else if (eq(scope, " · Searching…"))
    scope = join(str(" | "), statusLabel(str("Searching…")));
  return join(message, scope);
}
