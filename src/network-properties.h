Value mountedListingMessage(Value pane) {
  Value tab = call(host("currentTab"));
  Value listing = (truth(optional(get(tab, "search"), str("remote")))
                       ? optional(get(tab, "search"), str("remote"))
                       : networkListing(get(tab, "cwd")));
  if ((!(truth(listing)) ||
       !(truth(at(host("mountedParents"), get(tab, "cwd")))))) {
    return str("");
  }
  Value rows = networkRows(pane, tab, listing);
  if (((!(truth(state("summary"))) ||
        !same(get(state("summary"), "rows"), rows)) ||
       !same(get(state("summary"), "selection"), get(tab, "remote")))) {
    Value selected = selectedLocations(tab, rows);
    Value totals = call(host("listingTotals"));
    {
      Value sequence = (length(selected) ? selected : rows);
      for (int i = 0; i < length(sequence); i++) {
        Value item = at(sequence, num(i));
        call(host("countItem"), totals, get(item, "browse"),
             yes((!(flag(item, "link")) && !(!(flag(item, "file"))))),
             get(item, "size"));
      }
    }
    save("summary",
         zx_props("rows", rows, "selection", get(tab, "remote"), "totals",
                  totals, "single", at(selected, num(0)), "hidden",
                  (length(selected) ? num(0)
                                    : num(length(get(listing, "locations")) -
                                          length(rows)))));
  }

  Value single = get(state("summary"), "single");
  Value totals = get(state("summary"), "totals");
  Value hidden = get(state("summary"), "hidden");
  Value one = (same(get(totals, "count"), num(1)) ? single : missing);
  Value message =
      call(host("describeItems"), totals, yes(!(!(truth(single)))),
           (truth(optional(get(tab, "search"), str("remote")))
                ? str(" in search results")
                : str("")),
           hidden, (truth(one) ? call(host("serverEntry"), one) : missing));
  Value dimensions =
      ((truth(one) && truth(at(get(host("statusFields"), "value"), num(8))))
           ? call(host("serverDimensions"), one)
           : str(""));
  return (truth(dimensions)
              ? join(zx_text(message), str(" · "), zx_text(dimensions))
              : message);
}

Value markLocations(Value rows, Value mode, Value index, Value ctrl,
                    Value shift) {
  if (same(index, missing))
    index = num(-1);
  if (same(ctrl, missing))
    ctrl = yes(0);
  if (same(shift, missing))
    shift = yes(0);
  Value tab = call(host("currentTab"));
  call(host("selectRemote"),
       call(host("remoteSelection"), rows, get(tab, "remote"),
            yes(eq(get(tab, "viewMode"), "list")), mode, index, ctrl, shift));
  return missing;
}

static Value countRemote(Value job, Value item) {
  Value key = (truth(method(get(item, "uri"), "endsWith", str("/")))
                   ? method(get(item, "uri"), "slice", num(0), num(-1))
                   : get(item, "uri"));
  if (truth(at(get(job, "seen"), key))) {
    return missing;
  }
  setAt(get(job, "seen"), key, yes(1));
  if ((flag(item, "link") || flag(item, "file"))) {
    if (flag(item, "link")) {
      set(job, "links", num(numberOf(get(job, "links")) + 1));
    } else {
      set(job, "files", num(numberOf(get(job, "files")) + 1));
    }
    if (same(get(item, "size"), missing)) {
      set(job, "missed", num(numberOf(get(job, "missed")) + 1));
    } else {
      set(job, "bytes",
          num(numberOf(get(job, "bytes")) + numberOf(get(item, "size"))));
    }
    set(job, "allocated",
        call(host("addAllocation"), get(job, "allocated"),
             get(item, "allocatedSize")));
  } else if (flag(item, "browse")) {
    method(get(job, "folders"), "push", get(item, "uri"));
  }

  return missing;
}

static Value propertyEntries(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, updated(call(host("serverEntry"), item),
                         zx_props("path", get(item, "uri"))));
  }
  return output;
}
static Value measureRemote(Value items) {
  Value job = zx_props("owner", get(host("dialog"), "value"), "details",
                       get(get(host("dialog"), "value"), "lines"), "folders",
                       zx_array(), "head", num(0), "seen", zx_object(), "bytes",
                       num(0), "allocated", num(0), "files", num(0), "links",
                       num(0), "missed", num(0), "reading", yes(0));
  {
    Value sequence = items;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      countRemote(job, item);
    }
  }
  if (length(items) > 1) {
    Value selection = propertyEntries(items);
    call(host("showSelectionProperties"), selection,
         zx_list(join(str("Selected folders: "),
                      zx_text(num(length(get(job, "folders")))))),
         items);
    set(job, "owner", get(host("dialog"), "value"));
    set(job, "details", get(get(job, "owner"), "lines"));
  }

  if (length(get(job, "folders"))) {
    save("measurement", job);
  } else {
    publishMeasurement(job);
  }
  return missing;
}

static Value tickMeasurement(Value job) {
  Value folder = at(get(job, "folders"), get(job, "head"));
  Value reply =
      (flag(job, "reading")
           ? call(host("desktopNetwork"), zx_props("op", str("pollNetwork")))
           : call(host("desktopNetwork"),
                  zx_props("op", str("browseMounted"), "uri", folder,
                           "pageSize", state("pageSize"))));
  set(job, "reading", yes((flag(reply, "ok") && flag(reply, "pending"))));
  set(host("discovery"), "value", (flag(job, "reading") ? folder : str("")));
  if (!(flag(job, "reading"))) {
    set(job, "head", num(numberOf(get(job, "head")) + 1));
  }
  if (!(flag(reply, "ok"))) {
    set(job, "missed", num(numberOf(get(job, "missed")) + 1));
  } else if (truth(optional(get(reply, "locations"), str("length")))) {
    {
      Value sequence = get(reply, "locations");
      for (int i = 0; i < length(sequence); i++) {
        Value item = at(sequence, num(i));
        countRemote(job, item);
      }
    }
  } else if (flag(job, "reading")) {
    return yes(0);
  }

  publishMeasurement(job);
  return yes(1);
}

static Value detailLines(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value line = at(input, num(i));
    push(output, line);
  }
  return output;
}
static Value publishMeasurement(Value job) {
  Value done = yes(numberOf(get(job, "head")) >= length(get(job, "folders")));
  Value lines = detailLines(get(job, "details"));
  method(lines, "push", join(str("Files: "), zx_text(get(job, "files"))));
  if (flag(job, "links")) {
    method(lines, "push",
           join(str("Symbolic links: "), zx_text(get(job, "links"))));
  }
  call(host("appendSizes"), lines, get(job, "bytes"), get(job, "allocated"),
       yes((!(truth(done)) || numberOf(get(job, "missed")) > 0)));
  if (flag(job, "missed")) {
    method(lines, "push",
           join(str("Unavailable folders or file sizes: "),
                zx_text(get(job, "missed"))));
  }
  set(job, "owner", updated(get(job, "owner"), zx_props("lines", lines)));
  set(host("dialog"), "value", get(job, "owner"));
  if (truth(done)) {
    save("measurement", missing);
  }
  return missing;
}

Value remoteMenu(Value pane, Value x, Value y, Value index) {
  Value tab = call(host("currentTab"));
  Value items = selectedLocations(
      tab, networkRows(pane, tab, networkListing(get(tab, "cwd"))));
  call(host("openContextMenu"), x, y, index, str("remote"),
       ((same(num(length(items)), num(1)) && flag(at(items, num(0)), "file"))
            ? at(items, num(0))
            : missing));
  return missing;
}

Value remoteTrashAvailable(Value pane) {
  Value tab = call(host("currentTab"));
  Value items = selectedLocations(
      tab, networkRows(pane, tab, networkListing(get(tab, "cwd"))));
  return call(host("canTrashItems"), items);
}

Value chooseRemoteApplication(Value items, Value changeDefault) {
  Value choice =
      call(host("chooseHandler"),
           zx_props("op", str("choose"), "uri", get(at(items, num(0)), "uri"),
                    "offerDefault", yes(!(truth(changeDefault)))));
  if ((flag(choice, "ok") && truth(changeDefault))) {
    Value next = call(host("makeDialog"), str("defaultApp"));
    set(next, "title",
        join(str("Always open local and server files of this type with "),
             zx_text(get(get(choice, "handler"), "name")), str("?")));
    set(next, "remoteItems", items);
    set(next, "text", get(at(items, num(0)), "uri"));
    set(next, "value", get(get(choice, "handler"), "id"));
    call(host("openDialog"), next);
  } else if (flag(choice, "ok")) {
    openServerItems(items, yes(0), get(get(choice, "handler"), "id"), missing);
  } else if (!eq(get(choice, "error"), "cancelled")) {
    set(host("error"), "value", get(choice, "message"));
  }

  return missing;
}

static Value permissionEntries(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, updated(call(host("serverEntry"), item),
                         zx_props("path", get(item, "uri"))));
  }
  return output;
}
Value editServerPermissions(Value items) {
  if (!(truth(call(host("canEditServerPermissions"), items)))) {
    set(host("error"), "value",
        str("Select server files or folders with editable Unix permissions"));
    return missing;
  }

  if (truth(optional(state("measurement"), str("reading")))) {
    stopDiscovery();
  }
  save("measurement", missing);
  call(host("editPermissions"), permissionEntries(items), items);
  return missing;
}
