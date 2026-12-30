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

Value describeItems(Value totals, Value selected, Value scope, Value hidden,
                    Value single) {
  Value fields = read("statusFields");
  Value summary = totals;
  Value count = get(summary, "count");
  Value folders = get(summary, "folders");
  Value files = get(summary, "files");
  Value bytes = get(summary, "bytes");
  Value details = array();
  if (truth(selected)) {
    push(details, join(zx_text(count), str(" selected"), zx_text(scope)));
  }
  if ((truth(selected) && same(count, num(1))) && truth(single)) {
    if (truth(at(fields, 0))) {
      push(details, get(single, "name"));
    }
    if (truth(at(fields, 1))) {
      push(details, call(host("entryType"), single));
    }
  } else {
    if (truth(folders)) {
      push(details, join(zx_text(folders),
                         zx_text(same(folders, num(1)) ? str(" folder")
                                                       : str(" folders"))));
    }
    if (truth(files)) {
      push(details,
           join(zx_text(files),
                zx_text(same(files, num(1)) ? str(" file") : str(" files"))));
    }
    Value other = num((numberOf(count) - numberOf(folders)) - numberOf(files));
    if (truth(other) || !truth(count)) {
      push(details,
           join(zx_text(other),
                zx_text(same(other, num(1)) ? str(" item") : str(" items"))));
    }
    if (!truth(selected)) {
      set(details, num(length(details) - 1),
          join(get(details, num(length(details) - 1)), scope));
    }
  }
  if (truth(hidden) && truth(at(fields, 5))) {
    push(details, join(zx_text(hidden), str(" hidden")));
  }
  if (truth(files) && !field(totals, "unknown")) {
    Value size = call(host("formatSize"), bytes);
    if (truth(at(fields, 2))) {
      push(details, size);
    }
    if (truth(at(fields, 3)) && (!truth(at(fields, 2)) ||
                                 !same(size, call(host("byteCount"), bytes)))) {
      push(details, call(host("byteCount"), bytes));
    }
  }
  if ((same(count, num(1)) && truth(optional(single, str("modified")))) &&
      truth(at(fields, 4))) {
    push(details, call(host("modifiedLabel"), get(single, "modified")));
  }
  return method(details, "join", str(" · "));
}
