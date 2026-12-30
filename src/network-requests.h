static Value beginRemote(Value request, Value success) {
  if ((flag(host("discovery"), "value") ||
       flag(host("networkAction"), "value"))) {
    set(host("error"), "value",
        str("Finish the current network operation first"));
    return yes(0);
  }

  if (truth(call(host("previewPending")))) {
    call(host("cancelPreview"));
  }
  set(host("serverBytes"), "value", num(0));
  Value result = call(host("desktopNetwork"), request);
  if (!(flag(result, "ok"))) {
    if (length(state("transfers"))) {
      transferFailed(get(result, "message"),
                     yes(eq(get(result, "error"), "exists")),
                     get(result, "mergeable"), get(result, "replaceable"),
                     yes((((eq(get(request, "op"), "restoreMove") ||
                            eq(get(request, "op"), "restoreReplacement"))) &&
                          eq(get(result, "error"), "invalid"))));
    } else {
      set(host("error"), "value", get(result, "message"));
    }
    return yes(0);
  }

  set(host("serverBytes"), "value",
      (truth(get(result, "transferred")) ? get(result, "transferred")
                                         : num(0)));
  save("completedImmediately", (flag(result, "pending") ? missing : result));
  save("currentRequest", request);
  set(host("error"), "value", str(""));
  Value localReplacement =
      yes((eq(get(request, "op"), "restoreReplacement") &&
           !(!(truth(optional(
               at(state("transfers"), num(numberOf(state("position")) - 1)),
               str("localReplacement")))))));
  save("changesLocal", yes((((((eq(get(request, "op"), "restoreMove") ||
                                truth(localReplacement)) ||
                               eq(get(request, "op"), "removeDownload")) ||
                              eq(get(request, "op"), "download")) ||
                             eq(get(request, "op"), "moveToLocal")) ||
                            eq(get(request, "op"), "moveToServer"))));
  save("changesServer", yes(((((!(truth(localReplacement)) &&
                                !eq(get(request, "op"), "removeDownload")) &&
                               !eq(get(request, "op"), "download")) &&
                              !eq(get(request, "op"), "openRemote")) &&
                             !eq(get(request, "op"), "resolveRemote"))));
  if ((truth(state("changesServer")) || truth(state("changesLocal")))) {
    set(host("serverHistoryPending"), "value", yes(1));
  }
  set(host("networkAction"), "value", success);
  return yes(1);
}

Value newFolderHere(void) {
  if (truth(at(host("mountedParents"), get(call(host("currentTab")), "cwd")))) {
    remoteName(missing, missing, missing);
  } else {
    call(host("openPrompt"), str("folder"), str("New Folder"));
  }
  return missing;
}

Value newFileHere(void) {
  if (truth(at(host("mountedParents"), get(call(host("currentTab")), "cwd")))) {
    remoteName(missing, yes(1), missing);
  } else {
    call(host("openPrompt"), str("file"), str("New file"));
  }
  return missing;
}

Value remoteName(Value item, Value file, Value parent) {
  if (same(file, missing))
    file = yes(0);
  if (same(parent, missing))
    parent = get(call(host("currentTab")), "cwd");
  Value next = call(host("makeDialog"), str("remoteName"));
  if (truth(item)) {
    set(next, "textSelection",
        call(host("renameSelection"), get(item, "name"), get(item, "browse")));
    set(next, "remoteItems", zx_list(item));
  }

  set(next, "title",
      (truth(item) ? str("Rename")
                   : (truth(file) ? str("New file") : str("New folder"))));
  if ((!(truth(item)) && !same(parent, get(call(host("currentTab")), "cwd")))) {
    set(next, "title",
        join(get(next, "title"), join(str(" in "), zx_text(parent))));
  }
  set(next, "text", (truth(item) ? get(item, "uri") : parent));
  set(next, "value",
      (truth(item) ? str("renameRemote")
                   : (truth(file) ? str("createRemoteFile")
                                  : str("createRemoteFolder"))));
  set(host("promptValue"), "value",
      (truth(item) ? get(item, "name")
                   : (truth(file) ? str("New file") : str("New Folder"))));
  call(host("openDialog"), next);
  return missing;
}

Value renameRemote(Value item, Value name) {
  if (!(truth(call(host("validName"), name)))) {
    return yes(0);
  }
  if (!(truth(optional(item, str("revision"))))) {
    set(host("error"), "value", state("missingRevision"));
    return yes(0);
  }

  return beginRemote(zx_props("op", str("renameRemote"), "uri",
                              get(item, "uri"), "expected",
                              get(item, "revision"), "name", name),
                     join(str("Renamed to "), zx_text(name)));
}

// GIO returns escaped URIs and may include a trailing slash for folders.
// Only decode for comparison. The host always receives the original URI.
Value serverRenamePath(Value uri) {
  return call(host("decodeURIComponent"),
              (truth(method(uri, "endsWith", str("/")))
                   ? method(uri, "slice", num(0), num(-1))
                   : uri));
}

static Value renamePaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value element = at(input, num(i));
    push(output, serverRenamePath(element));
  }
  return output;
}

static Value staleSelection(Value input, Value uris) {

  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    Value index = num(i);
    if ((!same(get(item, "path"), at(uris, index)) ||
         !(flag(item, "revision"))))
      return yes(1);
  }
  return yes(0);
}

static Value renameBatch(Value input, Value uris, Value selection,
                         Value names) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value element = at(input, num(i));
    Value index = get(element, "index");
    push(output,
         zx_props("request",
                  zx_props("op", str("renameRemote"), "uri", at(uris, index),
                           "expected", get(at(selection, index), "revision"),
                           "name", at(names, index)),
                  "success", str("Renamed")));
  }
  return output;
}
Value submitServerRenames(Value selection, Value uris, Value names,
                          Value revision) {
  if (!same(revision, get(host("networkRevision"), "value"))) {
    return str("Server listing changed. Select the items again.");
  }
  if (((flag(host("discovery"), "value") ||
        flag(host("networkAction"), "value")) ||
       length(get(host("serverQueue"), "value")))) {
    return str("Finish the current network operation first");
  }
  Value tab = call(host("currentTab"));
  Value listing = (truth(optional(get(tab, "search"), str("remote")))
                       ? optional(get(tab, "search"), str("remote"))
                       : networkListing(get(tab, "cwd")));
  if ((!(truth(listing)) ||
       !(truth(at(host("mountedParents"), get(tab, "cwd")))))) {
    return str("Open a mounted folder to rename items");
  }
  Value occupied = zx_object();
  {
    Value sequence = get(listing, "locations");
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      setAt(occupied, serverRenamePath(get(item, "uri")), yes(1));
    }
  }
  Value paths = renamePaths(uris);
  {
    Value sequence = paths;
    for (int i = 0; i < length(sequence); i++) {
      Value path = at(sequence, num(i));
      if (!(truth(at(occupied, path)))) {
        return join(str("Item no longer listed: "), zx_text(path));
      }
    }
  }
  if ((!same(num(length(selection)), num(length(uris))) ||
       truth(staleSelection(selection, uris)))) {
    return state("missingRevision");
  }
  Value plan = call(host("renamePlan"), paths, names, occupied);
  if (flag(plan, "problem")) {
    return get(plan, "problem");
  }
  if (!(length(get(plan, "steps")))) {
    return str("No names will change");
  }
  Value batch = renameBatch(get(plan, "steps"), uris, selection, names);
  startTransfers(batch);
  return str("");
}

static Value permissionBatch(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value task = at(input, num(i));
    push(
        output,
        zx_props(
            "request",
            zx_props("op", str("chmodRemote"), "uri", get(task, "path"),
                     "expected", get(task, "expected"), "mode",
                     get(task, "mode"), "fileMode", get(task, "fileMode")),
            "success",
            join(str("Changed permissions for "), zx_text(get(task, "path")))));
  }
  return output;
}

static Value matchingRows(Value input, Value current) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if (truth(call(host("matchSelectionPattern"),
                   get(host("promptValue"), "value"), get(item, "name"),
                   yes(!(!(flag(current, "patternAccents")))),
                   yes(!(!(flag(current, "patternCase")))))))
      push(output, item);
  }
  return output;
}
Value submitRemotePrompt(Value pane) {
  Value current = get(host("dialog"), "value");
  Value tab = call(host("currentTab"));
  if ((eq(get(current, "kind"), "permissions") &&
       flag(current, "remoteItems"))) {
    if (((flag(host("discovery"), "value") ||
          flag(host("networkAction"), "value")) ||
         length(get(host("serverQueue"), "value")))) {
      set(host("dialog"), "value",
          updated(current,
                  zx_props("note",
                           str("Finish the current network operation first"))));
      return yes(1);
    }

    Value tasks = call(host("permissionChanges"), current,
                       get(host("promptValue"), "value"));
    if (truth(tasks)) {
      call(host("closeDialog"));
      if (length(tasks)) {
        startTransfers(permissionBatch(tasks));
      }
    }

    return yes(1);
  }

  if ((eq(get(current, "kind"), "pattern") &&
       truth(at(host("mountedParents"), get(tab, "cwd"))))) {
    Value matches = matchingRows(
        networkRows(pane, tab, networkListing(get(tab, "cwd"))), current);
    Value selected = zx_object();
    {
      Value sequence = matches;
      for (int i = 0; i < length(sequence); i++) {
        Value item = at(sequence, num(i));
        setAt(selected, get(item, "uri"), yes(1));
      }
    }
    Value focus = (length(matches) ? get(at(matches, num(0)), "uri") : str(""));
    call(host("closeDialog"));
    call(host("selectRemote"),
         zx_props("selected", selected, "focus", focus, "anchor", focus));
    return yes(1);
  }

  if ((eq(get(current, "kind"), "document") &&
       truth(at(host("mountedParents"), get(tab, "cwd"))))) {
    Value name = get(host("promptValue"), "value");
    if (!(truth(call(host("validName"), name)))) {
      set(host("dialog"), "value",
          updated(current, zx_props("note", get(host("error"), "value"))));
      return yes(1);
    }

    Value source = get(current, "value");
    call(host("closeDialog"));
    startTransfers(
        zx_list(zx_props("request",
                         zx_props("op", str("upload"), "uri", get(tab, "cwd"),
                                  "source", source, "name", name),
                         "templateRevision", get(current, "text"), "success",
                         str("Created document"))));
    return yes(1);
  }

  if (!eq(get(current, "kind"), "remoteName")) {
    return yes(0);
  }
  Value name = get(host("promptValue"), "value");
  Value accepted =
      (eq(get(current, "value"), "renameRemote")
           ? renameRemote(optional(get(current, "remoteItems"), num(0)), name)
           : beginRemote(zx_props("op",
                                  (eq(get(current, "value"), "createRemoteFile")
                                       ? str("createRemoteFile")
                                       : str("createRemoteFolder")),
                                  "uri", get(current, "text"), "name", name),
                         join(str("Created "), zx_text(name))));
  if (truth(accepted)) {
    call(host("closeDialog"));
  } else {
    set(host("dialog"), "value",
        updated(current, zx_props("note", get(host("error"), "value"))));
  }
  return yes(1);
}
