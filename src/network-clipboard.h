static Value transferOnServer(Value items, Value destination, Value move) {
  Value batch = zx_array();
  {
    Value sequence = items;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      method(batch, "push",
             zx_props(
                 "request",
                 zx_props("op",
                          (truth(move) ? str("moveRemote") : str("copyRemote")),
                          "uri", get(item, "uri"), "expected",
                          get(item, "revision"), "destination", destination),
                 "success",
                 join(zx_text((truth(move) ? str("Moved ") : str("Copied "))),
                      zx_text(get(item, "name")))));
    }
  }
  startTransfers(batch);
  return missing;
}

static Value invalidUpload(Value input) {

  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if ((flag(item, "link") ||
         ((!eq(get(item, "kind"), "file") && !eq(get(item, "kind"), "dir")))))
      return yes(1);
  }
  return yes(0);
}

static Value uploadPaths(Value input, Value tab) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, call(host("entryPath"), tab, item));
  }
  return output;
}
Value transferRemote(Value pane, Value destination, Value move) {
  Value tab = call(host("currentTab"));
  Value sourceRemote =
      yes(!(!(truth(at(host("mountedParents"), get(tab, "cwd"))))));
  Value targetRemote =
      yes(!(!(truth(at(host("mountedParents"), destination)))));
  if ((!(truth(sourceRemote)) && !(truth(targetRemote)))) {
    return yes(0);
  }
  if ((truth(targetRemote) && truth(sourceRemote))) {
    transferOnServer(
        selectedLocations(
            tab, networkRows(pane, tab, networkListing(get(tab, "cwd")))),
        destination, move);
    return yes(1);
  }

  if (truth(sourceRemote)) {
    downloadFiles(
        selectedLocations(
            tab, networkRows(pane, tab, networkListing(get(tab, "cwd")))),
        destination, move);
  } else {
    Value items = call(host("targets"));
    if (truth(invalidUpload(items))) {
      set(host("error"), "value",
          str("Select files or folders without links to upload"));
      return yes(1);
    }

    uploadFiles(destination, uploadPaths(items, tab), move);
  }

  return yes(1);
}

static Value clipboardChanged(Value input, Value data) {

  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    Value index = num(i);
    if (!same(get(item, "uri"), at(get(data, "paths"), index)))
      return yes(1);
  }
  return yes(0);
}
Value pasteHere(Value destination, Value server) {
  if (same(destination, missing))
    destination = get(call(host("currentTab")), "cwd");
  if (same(server, missing))
    server = yes(!(!(truth(at(host("mountedParents"), destination)))));
  Value data = call(host("readLocations"));
  if (!(flag(data, "ok"))) {
    set(host("error"), "value", get(data, "message"));
    return missing;
  }

  if ((truth(state("serverClipboard")) &&
       (((!same(get(data, "action"), get(state("serverClipboard"), "action")) ||
          !same(num(length(get(data, "paths"))),
                num(length(get(state("serverClipboard"), "items"))))) ||
         truth(clipboardChanged(get(state("serverClipboard"), "items"),
                                data)))))) {
    save("serverClipboard", missing);
  }
  pasteLocations(get(data, "paths"), destination,
                 yes(eq(get(data, "action"), "cut")), server,
                 optional(state("serverClipboard"), str("items")));
  return missing;
}

static Value localPaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value path = at(input, num(i));
    if (eq(method(path, "charAt", num(0)), "/"))
      push(output, path);
  }
  return output;
}
Value pasteLocations(Value paths, Value destination, Value cut, Value server,
                     Value selection) {
  Value local = localPaths(paths);
  if ((!(truth(server)) && same(num(length(local)), num(length(paths))))) {
    call(host("pastePaths"), local, cut, destination);
    return missing;
  }

  if ((!(truth(server)) && ((!eq(method(destination, "charAt", num(0)), "/") ||
                             truth(call(host("isTrashPath"), destination)))))) {
    set(host("error"), "value",
        str("Choose a local folder or a mounted server"));
    return missing;
  }

  if ((!(truth(server)) && length(local))) {
    set(host("error"), "value",
        str("Paste local and remote selections separately"));
    return missing;
  }

  Value batch = zx_array();
  for (int i = 0; i < length(paths); i++) {
    Value path = at(paths, num(i));
    if ((truth(selection) &&
         !same(optional(at(selection, num(i)), str("uri")), path))) {
      set(host("error"), "value", state("missingRevision"));
      return missing;
    }

    Value source =
        (truth(selection) ? zx_props("uri", path, "expected",
                                     get(at(selection, num(i)), "revision"))
                          : zx_props("uri", path));
    if (eq(method(path, "charAt", num(0)), "/")) {
      method(
          batch, "push",
          zx_props(
              "request",
              zx_props("op", (truth(cut) ? str("moveToServer") : str("upload")),
                       "uri", destination, "source", path),
              "success",
              join(zx_text((truth(cut) ? str("Moved ") : str("Uploaded "))),
                   zx_text(path))));
    } else if (truth(server)) {
      method(
          batch, "push",
          zx_props("request",
                   updated(source, zx_props("op",
                                            (truth(cut) ? str("moveRemote")
                                                        : str("copyRemote")),
                                            "destination", destination)),
                   "success",
                   join(zx_text((truth(cut) ? str("Moved ") : str("Copied "))),
                        zx_text(path))));
    } else {
      method(batch, "push",
             zx_props("request",
                      updated(source, zx_props("op",
                                               (truth(cut) ? str("moveToLocal")
                                                           : str("download")),
                                               "directory", destination)),
                      "success",
                      join(zx_text((truth(cut) ? str("Moved to ")
                                               : str("Saved to "))),
                           zx_text(destination))));
    }
  }

  startTransfers(batch);
  return missing;
}

Value openRemoteTab(Value item, Value parent) {
  if ((!(truth(at(host("mountedParents"), parent))) ||
       ((!(flag(item, "link")) &&
         ((!(flag(item, "browse")) || flag(item, "file"))))))) {
    return missing;
  }
  openServerItems(zx_list(item), yes(0), str(""), str("tab"));
  return missing;
}

static Value plainFolders(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if (((flag(item, "browse") && !(flag(item, "file"))) &&
         !(flag(item, "link"))))
      push(output, item);
  }
  return output;
}

static Value plainDocuments(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if ((flag(item, "file") && !(flag(item, "link"))))
      push(output, item);
  }
  return output;
}

static Value versionedLinks(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if ((flag(item, "link") && flag(item, "revision")))
      push(output, item);
  }
  return output;
}

static Value folderPaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, get(item, "uri"));
  }
  return output;
}
Value openServerItems(Value items, Value confirmed, Value handler,
                      Value folderTarget) {
  if (same(confirmed, missing))
    confirmed = yes(0);
  if (same(handler, missing))
    handler = str("");
  Value folders = plainFolders(items);
  Value documents = plainDocuments(items);
  Value links = versionedLinks(items);
  if ((((!(length(items)) ||
         !same(num(numberOf(num(length(folders) + length(documents))) +
                   length(links)),
               num(length(items)))) ||
        ((truth(handler) && ((length(folders) || length(links)))))) ||
       ((truth(folderTarget) && length(documents))))) {
    set(host("error"), "value",
        str("Select server items again before opening them"));
    return missing;
  }

  if ((!(truth(confirmed)) && length(items) > 5)) {
    Value request = call(host("makeDialog"), str("openMany"));
    set(request, "remoteItems", items);
    set(request, "value", handler);
    set(request, "folderTarget", folderTarget);
    set(request, "title",
        join(str("Open "), zx_text(num(length(items))),
             zx_text(((length(folders) || length(links))
                          ? str(" items?")
                          : str(" documents?")))));
    set(request, "text",
        str("This may open several application windows or tabs."));
    call(host("openDialog"), request);
    return missing;
  }

  Value batch = zx_array();
  {
    Value sequence = links;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      {
        Value tab = call(host("currentTab"));
        method(
            batch, "push",
            zx_props(
                "request",
                zx_props("op", str("resolveRemote"), "uri", get(item, "uri"),
                         "expected",
                         (truth(get(item, "revision")) ? get(item, "revision")
                                                       : str(""))),
                "follow",
                zx_props("tab", get(tab, "id"), "parent", get(tab, "cwd"),
                         "single", yes(same(num(length(items)), num(1))),
                         "folderTarget", folderTarget),
                "success", join(str("Resolved "), zx_text(get(item, "name")))));
      }
    }
  }
  {
    Value sequence = documents;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      method(batch, "push",
             zx_props("request",
                      (truth(handler)
                           ? zx_props("op", str("openRemote"), "uri",
                                      get(item, "uri"), "handler", handler)
                           : zx_props("op", str("openRemote"), "uri",
                                      get(item, "uri"))),
                      "success",
                      join(str("Opened "), zx_text(get(item, "name")))));
    }
  }
  if (length(batch)) {
    startTransfers(batch);
    if ((!(flag(host("networkAction"), "value")) ||
         !same(state("transfers"), batch))) {
      return missing;
    }
  }

  if (length(folders)) {
    Value parent = get(call(host("currentTab")), "cwd");
    {
      Value sequence = folders;
      for (int i = 0; i < length(sequence); i++) {
        Value item = at(sequence, num(i));
        {
          setAt(host("networkNames"), get(item, "uri"), get(item, "name"));
          setAt(host("mountedParents"), get(item, "uri"),
                resultParent(item, parent));
        }
      }
    }
    call(host("openFolderBatch"), folderPaths(folders),
         yes(eq(folderTarget, "window")), yes(1));
  }

  return missing;
}

static Value showRemoteLink(Value item) {
  Value lines = zx_list(str("Type: Symbolic link"),
                        join(str("Location: "), zx_text(get(item, "uri"))));
  call(host("appendSizes"), lines, get(item, "size"),
       get(item, "allocatedSize"));
  if (flag(item, "linkTarget")) {
    method(lines, "push",
           join(str("Target: "), zx_text(get(item, "linkTarget"))));
  }
  if (flag(item, "modified")) {
    method(lines, "push",
           join(str("Modified: "),
                zx_text(call(host("modifiedLabel"), get(item, "modified")))));
  }
  call(host("openInfo"), get(item, "name"), lines);
  return missing;
}

Value openLocation(Value item) {
  if ((flag(item, "link") || flag(item, "file"))) {
    openServerItems(zx_list(item), missing, missing, missing);
  } else if ((flag(item, "browse") &&
              truth(at(host("mountedParents"),
                       get(call(host("currentTab")), "cwd"))))) {
    call(host("visitMounted"), get(item, "uri"), get(item, "name"),
         resultParent(item, get(call(host("currentTab")), "cwd")));
  } else if (flag(item, "browse")) {
    setAt(host("networkNames"), get(item, "uri"), get(item, "name"));
    call(host("navigateTracked"), get(item, "uri"));
  } else {
    call(host("enterLocation"), get(item, "uri"));
  }

  return missing;
}
