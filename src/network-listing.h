Value canPauseServer(void) {
  if ((truth(state("stoppingMove")) || !enabled("networkAction")) ||
      !length(state("transfers"))) {
    return yes(0);
  }
  return call(host("pausable"), get(activeTransfer(), "request"));
}

Value toggleServerPause(void) {
  if (!truth(canPauseServer()))
    return missing;
  write("serverPaused", yes(!enabled("serverPaused")));
  save("pauseChanged", yes(1));
  return missing;
}

static Value resetPause(void) {
  write("serverPaused", yes(0));
  save("pauseChanged", yes(0));
  save("betweenItems", yes(0));
  return missing;
}

static Value remember(Value uri, Value listing) {
  Value next = keyed(uri, listing);
  Value index = method(state("recentFolders"), "indexOf", uri);
  if (numberOf(index) >= 0)
    method(state("recentFolders"), "splice", index, num(1));
  if (length(state("recentFolders")) >= 8)
    method(state("recentFolders"), "shift");
  {
    Value sequence = state("recentFolders");
    for (int i = 0; i < length(sequence); i++) {
      Value key = at(sequence, num(i));
      setAt(next, key, at(read("cache"), key));
    }
  }
  method(state("recentFolders"), "push", uri);
  write("cache", next);
  return missing;
}

static Value orderedRows(Value input, Value listing) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value entry = at(input, num(i));
    push(output,
         at(get(listing, "locations"), num(numberOf(get(entry, "id")))));
  }
  return output;
}
Value networkRows(Value pane, Value tab, Value listing) {
  listing = (truth(optional(get(tab, "search"), str("remote")))
                 ? optional(get(tab, "search"), str("remote"))
                 : listing);
  if (!truth(listing))
    return zx_array();
  if (!(truth(at(host("mountedParents"), get(tab, "cwd")))))
    return get(listing, "locations");
  Value key = join(
      zx_text(get(tab, "sortMode")), str(":"), zx_text(get(tab, "sortReverse")),
      str(":"), zx_text(get(tab, "showHidden")), str(":"),
      zx_text(read("foldersFirst")), str(":"), zx_text(read("caseSensitive")),
      str(":"), zx_text(num(length(get(listing, "locations")))));
  Value last = at(state("sorted"), pane);
  if ((truth(last) && same(get(last, "source"), listing)) &&
      same(get(last, "key"), key)) {
    return get(last, "rows");
  }
  Value entries = zx_array();
  for (int i = 0; i < length(get(listing, "locations")); i++) {
    Value item = at(get(listing, "locations"), num(i));
    if (!flag(tab, "showHidden") &&
        truth(call(host("isHidden"), get(item, "name"),
                   yes(flag(item, "file"))))) {
      continue;
    }
    push(entries,
         updated(
             call(host("serverEntry"), item),
             zx_props("path",
                      truth(method(get(item, "uri"), "endsWith", str("/")))
                          ? method(get(item, "uri"), "slice", num(0), num(-1))
                          : get(item, "uri"),
                      "id", join(str(""), zx_text(num(i))))));
  }

  Value rows = orderedRows(call(host("sortedEntries"), entries,
                                get(tab, "sortMode"), get(tab, "sortReverse")),
                           listing);
  setAt(state("sorted"), pane,
        zx_props("source", listing, "key", key, "rows", rows));
  return rows;
}

Value networkListing(Value uri) { return at(read("cache"), uri); }

// Total and free space of the mounted server holding an open folder.
Value serverSpace(Value uri) {
  return (truth(at(host("mountedParents"), uri))
              ? optional(networkListing(uri), str("space"))
              : missing);
}

Value currentListing(Value uri) {
  Value listing = networkListing(uri);
  if ((same(state("visited"), uri) && !same(read("discovery"), uri)) &&
      same(optional(listing, str("revision")), read("networkRevision"))) {
    return listing;
  }
  return missing;
}

static Value withoutBatch(Value input, Value index) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value ordinal = num(i);
    if (!same(ordinal, index))
      push(output, at(input, num(i)));
  }
  return output;
}
Value removeServerBatch(Value index) {
  write("serverQueue", withoutBatch(read("serverQueue"), index));
  return missing;
}
