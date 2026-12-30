static Value clipboardPaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, get(item, "uri"));
  }
  return output;
}

static Value deletePaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, get(item, "uri"));
  }
  return output;
}

static Value nonFiles(Value input) {

  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if (!(flag(item, "file")))
      return yes(1);
  }
  return yes(0);
}

static Value foldersOnly(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if ((flag(item, "browse") && !(flag(item, "file"))))
      push(output, item);
  }
  return output;
}

static Value bookmarkPaths(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    push(output, get(item, "uri"));
  }
  return output;
}

static Value folderCandidates(Value input) {
  Value output = zx_array();
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if ((flag(item, "link") ||
         ((flag(item, "browse") && !(flag(item, "file"))))))
      push(output, item);
  }
  return output;
}
Value remoteCommand(Value pane, Value command) {
  Value tab = call(host("currentTab"));
  if (!(truth(at(host("mountedParents"), get(tab, "cwd"))))) {
    return yes(0);
  }
  Value rows = networkRows(pane, tab, networkListing(get(tab, "cwd")));
  if (eq(command, "permissions")) {
    editServerPermissions(selectedLocations(tab, rows));
    return yes(1);
  }

  if (eq(command, "preview")) {
    Value items = selectedLocations(tab, rows);
    if ((!same(num(length(items)), num(1)) ||
         !(flag(at(items, num(0)), "file")))) {
      set(host("error"), "value", str("Select one document to preview"));
    } else {
      Value next = call(host("makeDialog"), str("serverPreview"));
      set(next, "title", get(at(items, num(0)), "name"));
      set(next, "remoteItems", items);
      call(host("openDialog"), next);
    }

    return yes(1);
  }

  if (eq(command, "makeLink")) {
    makeServerLinks(selectedLocations(tab, rows), missing);
    return yes(1);
  }

  if (eq(command, "duplicate")) {
    Value batch = zx_array();
    {
      Value sequence = selectedLocations(tab, rows);
      for (int i = 0; i < length(sequence); i++) {
        Value item = at(sequence, num(i));
        {
          Value destination =
              (truth(optional(
                   optional(optional(get(tab, "search"), str("remote")),
                            str("parents")),
                   get(item, "uri")))
                   ? optional(
                         optional(optional(get(tab, "search"), str("remote")),
                                  str("parents")),
                         get(item, "uri"))
                   : get(tab, "cwd"));
          method(batch, "push",
                 zx_props(
                     "request",
                     zx_props("op", str("copyRemote"), "uri", get(item, "uri"),
                              "expected", get(item, "revision"), "destination",
                              destination, "name",
                              call(host("duplicateName"), get(item, "name"))),
                     "success",
                     join(str("Copied "), zx_text(get(item, "name")))));
        }
      }
    }
    startTransfers(batch);
    return yes(1);
  }

  if ((eq(command, "copy") || eq(command, "cut"))) {
    Value items = selectedLocations(tab, rows);
    Value paths = clipboardPaths(items);
    if (!(length(paths))) {
      return yes(1);
    }
    Value result = call(host("writeLocations"), paths,
                        (eq(command, "cut") ? str("cut") : str("copy")));
    set(host("error"), "value",
        (flag(result, "ok") ? str("") : get(result, "message")));
    if (flag(result, "ok")) {
      save("serverClipboard", zx_props("action", command, "items", items));
      set(host("status"), "value",
          join(zx_text((eq(command, "cut") ? str("Cut ") : str("Copied "))),
               zx_text(num(length(paths))), str(" items")));
    }

    return yes(1);
  }

  if (((eq(command, "delete") || eq(command, "trash")) ||
       eq(command, "moveToTrash"))) {
    Value items = selectedLocations(tab, rows);
    Value canTrash = call(host("canTrashItems"), items);
    if ((eq(command, "moveToTrash") && !(truth(canTrash)))) {
      return yes(1);
    }
    if (!(length(items))) {
      set(host("error"), "value", str("Select items to delete"));
      return yes(1);
    }

    Value next = call(host("makeDialog"), str("delete"));
    set(next, "toTrash", yes((!eq(command, "delete") && truth(canTrash))));
    set(next, "title",
        (flag(next, "toTrash") ? str("Move to server Trash?")
                               : str("Delete from server permanently?")));
    set(next, "names", deletePaths(items));
    set(next, "remoteItems", items);
    call(host("openDialog"), next);
    return yes(1);
  }

  if ((eq(command, "openWith") || eq(command, "defaultApp"))) {
    Value items = selectedLocations(tab, rows);
    if ((eq(command, "defaultApp") && !same(num(length(items)), num(1)))) {
      set(host("error"), "value",
          str("Select one document to change its default application"));
      return yes(1);
    }

    if ((!(length(items)) || truth(nonFiles(items)))) {
      set(host("error"), "value", str("Select documents to open"));
      return yes(1);
    }

    chooseRemoteApplication(items, yes(eq(command, "defaultApp")));
    return yes(1);
  }

  if (eq(command, "download")) {
    downloadFiles(selectedLocations(tab, rows),
                  call(host("userFolder"), str("DOWNLOAD"), str("Downloads")),
                  missing);
    return yes(1);
  }

  if (eq(command, "parent")) {
    Value items = selectedLocations(tab, rows);
    if ((!same(num(length(items)), num(1)) ||
         !(truth(optional(get(tab, "search"), str("remote")))))) {
      return yes(1);
    }
    Value uri = get(at(items, num(0)), "uri");
    Value parent = resultParent(at(items, num(0)), get(tab, "cwd"));
    call(host("navigateTracked"), parent);
    call(host("selectRemote"),
         zx_props("selected", keyed(uri, yes(1)), "focus", uri, "anchor", uri));
    save("reveal", zx_props("tab", get(tab, "id"), "parent", parent, "uri", uri,
                            "pane", pane));
    save("visited", str(""));
    return yes(1);
  }

  if (eq(command, "properties")) {
    // A new request can replace the dialog before the next network tick.
    if (truth(optional(state("measurement"), str("reading")))) {
      stopDiscovery();
    }
    save("measurement", missing);
    Value items = selectedLocations(tab, rows);
    if (!(length(items))) {
      call(host("openInfo"), str("Folder properties"),
           zx_list(
               join(str("Location: "), zx_text(get(tab, "cwd"))),
               join(zx_text((flag(tab, "searching") ? str("Matches: ")
                                                    : str("Visible items: "))),
                    zx_text(num(length(rows))))));
      if (!(flag(tab, "searching"))) {
        measureRemote(zx_list(zx_props("uri", get(tab, "cwd"), "name",
                                       get(tab, "cwd"), "browse", yes(1))));
      }
    } else if (same(num(length(items)), num(1))) {
      Value item = at(items, num(0));
      if (flag(item, "link")) {
        showRemoteLink(item);
        call(host("editPropertyName"), call(host("serverEntry"), item), item);
        return yes(1);
      }

      Value lines = zx_list(
          join(str("Type: "),
               zx_text((flag(item, "file") ? str("File") : str("Folder")))),
          join(str("Location: "), zx_text(get(item, "uri"))));
      if (flag(item, "file")) {
        call(host("appendSizes"), lines, get(item, "size"),
             get(item, "allocatedSize"));
        call(host("addApplicationDetails"), lines,
             zx_props("uri", get(item, "uri")));
      }

      if (!same(get(item, "mode"), missing)) {
        method(lines, "push",
               join(str("Permissions: "),
                    zx_text(call(host("permissions"), get(item, "mode")))));
      }
      if ((!same(get(item, "uid"), missing) &&
           !same(get(item, "gid"), missing))) {
        method(lines, "push",
               join(str("Owner ID: "), zx_text(get(item, "uid")),
                    str(" · Group ID: "), zx_text(get(item, "gid"))));
      }
      if (flag(item, "modified")) {
        method(lines, "push",
               join(str("Modified: "), zx_text(call(host("modifiedLabel"),
                                                    get(item, "modified")))));
      }
      if (flag(item, "created")) {
        method(lines, "push",
               join(str("Created: "), zx_text(call(host("modifiedLabel"),
                                                   get(item, "created")))));
      }
      if (flag(item, "accessed")) {
        method(lines, "push",
               join(str("Accessed: "), zx_text(call(host("modifiedLabel"),
                                                    get(item, "accessed")))));
      }
      if (flag(item, "changed")) {
        method(lines, "push",
               join(str("Changed: "), zx_text(call(host("modifiedLabel"),
                                                   get(item, "changed")))));
      }
      call(host("openInfo"), get(item, "name"), lines);
      call(host("editPropertyName"), call(host("serverEntry"), item), item);
      if (flag(item, "browse")) {
        measureRemote(items);
      }
    } else {
      measureRemote(items);
    }

    return yes(1);
  }

  if (((eq(command, "selectAll") || eq(command, "invert")) ||
       eq(command, "unselect"))) {
    markLocations(rows, (eq(command, "selectAll") ? str("all") : command),
                  missing, missing, missing);
    return yes(1);
  }

  if ((((eq(command, "bookmark") || eq(command, "open")) ||
        eq(command, "openTab")) ||
       eq(command, "openWindow"))) {
    Value items = selectedLocations(tab, rows);
    Value folders = foldersOnly(items);
    if (eq(command, "bookmark")) {
      if ((length(items) && !(length(folders)))) {
        set(host("error"), "value", str("Select a folder to bookmark"));
      } else {
        call(host("addFolderBookmarks"),
             (length(items) ? bookmarkPaths(folders)
                            : zx_list(get(tab, "cwd"))));
      }
    } else if ((eq(command, "open") && same(num(length(items)), num(1)))) {
      openLocation(at(items, num(0)));
    } else if ((eq(command, "open") && length(items))) {
      openServerItems(items, missing, missing, missing);
    } else {
      Value candidates = folderCandidates(items);
      Value windows = yes(eq(command, "openWindow"));
      if (length(candidates)) {
        openServerItems(candidates, yes(0), str(""),
                        (truth(windows) ? str("window") : str("tab")));
      } else {
        set(host("error"), "value",
            (truth(windows) ? str("Select folders to open in windows")
                            : str("Select folders to open in tabs")));
      }
    }

    return yes(1);
  }

  if (eq(command, "into")) {
    Value selection = selectedLocations(tab, rows);
    if (((same(num(length(selection)), num(1)) &&
          flag(at(selection, num(0)), "browse")) &&
         !(flag(at(selection, num(0)), "file")))) {
      pasteHere(get(at(selection, num(0)), "uri"), yes(1));
    } else {
      set(host("error"), "value", str("Select one folder to paste into"));
    }
    return yes(1);
  }

  return yes(0);
}

Value deleteRemoteItems(Value items, Value toTrash) {
  if (same(toTrash, missing))
    toTrash = yes(0);
  Value batch = zx_array();
  {
    Value sequence = items;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      method(
          batch, "push",
          zx_props("request",
                   zx_props("op",
                            (truth(toTrash) ? str("trashRemote")
                                            : str("deleteRemote")),
                            "uri", get(item, "uri"), "expected",
                            get(item, "revision")),
                   "success",
                   join(zx_text((truth(toTrash) ? str("Moved to server Trash: ")
                                                : str("Deleted "))),
                        zx_text(get(item, "name")))));
    }
  }
  startTransfers(batch);
  return missing;
}

static Value nameTaken(Value input, Value name) {

  for (int i = 0; i < length(input); i++) {
    Value entry = at(input, num(i));
    if (same(get(entry, "name"), name))
      return yes(1);
  }
  return yes(0);
}
Value makeServerLinks(Value items, Value folder) {
  if (same(folder, missing))
    folder = str("");
  Value tab = call(host("currentTab"));
  Value batch = zx_array();
  Value reserved = zx_object();
  {
    Value sequence = items;
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      {
        if (!(flag(item, "revision"))) {
          set(host("error"), "value", state("missingRevision"));
          return missing;
        }

        Value destination =
            (truth((truth(folder)
                        ? folder
                        : optional(optional(optional(get(tab, "search"),
                                                     str("remote")),
                                            str("parents")),
                                   get(item, "uri"))))
                 ? (truth(folder)
                        ? folder
                        : optional(optional(optional(get(tab, "search"),
                                                     str("remote")),
                                            str("parents")),
                                   get(item, "uri")))
                 : get(tab, "cwd"));
        Value existing =
            (truth(optional(networkListing(destination), str("locations")))
                 ? optional(networkListing(destination), str("locations"))
                 : zx_array());
        Value index = num(1);
        Value name = join(str("Link to "), zx_text(get(item, "name")));
        while ((truth(at(reserved, join(zx_text(destination), str("/"),
                                        zx_text(name)))) ||
                truth(nameTaken(existing, name)))) {
          index = num(numberOf(index) + 1);
          name = join(str("Link "), zx_text(index), str(" to "),
                      zx_text(get(item, "name")));
        }

        setAt(reserved, join(zx_text(destination), str("/"), zx_text(name)),
              yes(1));
        method(
            batch, "push",
            zx_props("request",
                     zx_props("op", str("linkRemote"), "uri", get(item, "uri"),
                              "expected", get(item, "revision"), "destination",
                              destination, "name", name),
                     "success", str("Created link")));
      }
    }
  }
  if (length(batch)) {
    startTransfers(batch);
  } else {
    set(host("error"), "value", str("Select items to link"));
  }
  return missing;
}
