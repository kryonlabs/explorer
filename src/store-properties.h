static void stopProperties(void) {
  if (!same(state("measurement"), missing) &&
      (numberOf(get(state("measurement"), "cursor")) > 0)) {
    call(host("filesystem"), props("action", str("close"), "handle",
                                   get(state("measurement"), "cursor")));
  }
  save("measurement", missing);
}

// The traversal queue retains one slot per discovered folder, including the
// selected roots. Its length remains valid after consumed paths are released.
static void appendContent(Value lines, Value files, int folders, int partial) {
  int count = numberOf(files) + folders;
  push(lines, join(str("Files and other items: "), zx_text(files)));
  push(lines,
       join(partial ? str("Partial content: ") : str("Content: "),
            zx_text(num(count)), count == 1 ? str(" item (") : str(" items ("),
            zx_text(files),
            numberOf(files) == 1 ? str(" file, ") : str(" files, "),
            zx_text(num(folders)),
            folders == 1 ? str(" folder)") : str(" folders)")));
}

// Read one directory page per frame. Closing the dialog releases its cursor.
static Value tickProperties(void) {
  Value scan = state("measurement");
  if (same(scan, missing)) {
    return yes(0);
  }
  if (!same(get(scan, "owner"), read("dialog"))) {
    stopProperties();
    return yes(0);
  }
  Value path = get(get(scan, "folders"), get(scan, "head"));
  Value page =
      ((numberOf(get(scan, "cursor")) > 0)
           ? call(host("filesystem"),
                  props("action", str("next"), "handle", get(scan, "cursor")))
           : call(host("filesystem"),
                  props("action", str("list"), "path", path)));
  if (!field(page, "ok")) {
    if (numberOf(get(scan, "cursor")) > 0) {
      call(host("filesystem"),
           props("action", str("close"), "handle", get(scan, "cursor")));
    }
    set(scan, "cursor", num(0));
    set(scan, "skipped", num(numberOf(get(scan, "skipped")) + 1));
  } else {
    set(scan, "cursor",
        same(get(page, "cursor"), missing) ? num(0) : get(page, "cursor"));
    Value items =
        (same(get(page, "entries"), missing) ? array() : get(page, "entries"));
    for (int i = 0; (i < length(items)); i++) {
      Value item = at(items, i);
      if (eq(get(item, "kind"), "directory") && !field(item, "link")) {
        push(get(scan, "folders"),
             call(host("joinPath"), path, get(item, "name")));
      } else {
        set(scan, "files", num(numberOf(get(scan, "files")) + 1));
        set(scan, "bytes",
            num(numberOf(get(scan, "bytes")) + numberOf(get(item, "size"))));
        set(scan, "allocated",
            call(host("addAllocation"), get(scan, "allocated"),
                 get(item, "allocatedSize")));
      }
    }
  }
  if (same(get(scan, "cursor"), num(0))) {
    set(get(scan, "folders"), get(scan, "head"), str(""));
    set(scan, "head", num(numberOf(get(scan, "head")) + 1));
  }
  if (numberOf(get(scan, "head")) < length(get(scan, "folders"))) {
    return yes(1);
  }
  Value lines = method(get(get(scan, "owner"), "lines"), "slice");
  int partial = numberOf(get(scan, "skipped")) > 0;
  appendContent(lines, get(scan, "files"), length(get(scan, "folders")),
                partial);
  call(host("appendSizes"), lines, get(scan, "bytes"), get(scan, "allocated"),
       yes(partial));
  if (partial) {
    push(lines, join(str("Folders skipped or incomplete: "),
                     zx_text(get(scan, "skipped"))));
  }
  save("measurement", missing);
  write("dialog", copyFields(copyFields(object(), get(scan, "owner")),
                             props("lines", lines)));
  return yes(1);
}

static Value linkDestination(Value entry, Value path) {
  Value target =
      call(host("filesystem"), props("action", str("linkTarget"), "path", path,
                                     "expected", get(entry, "revision")));
  return (field(target, "ok")
              ? (!same(get(target, "path"), missing) ? get(target, "path")
                                                     : str(""))
              : get(target, "message"));
}

void propertyPage(Value index) {
  Value current = read("dialog");
  Value items = get(current, "propertySelection");
  if ((!truth(items) || (numberOf(index) < 0)) ||
      (numberOf(index) >= length(items))) {
    return;
  }
  Value names = array();
  for (int i = numberOf(index);
       (i <
        numberOf(num(fmin(numberOf(index) + numberOf(host("propertyPageSize")),
                          length(items)))));
       i++) {
    Value entry = at(items, i);
    Value path =
        (!same(get(entry, "path"), missing) ? get(entry, "path") : str(""));
    Value label =
        (eq(get(current, "value"), "mixed") ? path : get(entry, "name"));
    Value target =
        (!field(entry, "link")
             ? str("")
             : (field(current, "remoteItems")
                    ? get(at(get(current, "remoteItems"), i), "linkTarget")
                    : linkDestination(entry, path)));
    push(names, truth(target)
                    ? join(zx_text(label), str(" → "), zx_text(target))
                    : label);
  }
  Value next = copyFields(copyFields(object(), current),
                          props("index", index, "names", names));
  if (truth(state("measurement")) &&
      same(get(state("measurement"), "owner"), current)) {
    set(state("measurement"), "owner", next);
  }
  write("dialog", next);
}

static Value selectionParent(Value item, Value remoteItems) {
  Value path =
      (!same(get(item, "path"), missing) ? get(item, "path") : str(""));
  return call(host("parentPath"),
              (truth(remoteItems) && truth(method(path, "endsWith", str("/"))))
                  ? method(path, "slice", num(0), num(-1))
                  : path);
}

static Value selectionKind(Value item) {
  return (field(item, "link") ? str("Symbolic link")
                              : call(host("entryType"), item));
}

void showSelectionProperties(Value selection, Value details,
                             Value remoteItems) {
  // A directory URI can end with a slash. Strip it only to compare parents.
  Value location = selectionParent(at(selection, 0), remoteItems);
  Value mixed = yes(0);
  Value first = selectionKind(at(selection, 0));
  Value mixedKind = yes(0);
  {
    Value sequence = selection;
    for (int row = 0; row < length(sequence); row++) {
      Value item = at(sequence, row);
      if (!same(selectionParent(item, remoteItems), location)) {
        mixed = yes(1);
      }
      if (!same(selectionKind(item), first)) {
        mixedKind = yes(1);
      }
    }
  }
  Value next = makeDialog(str("info"));
  set(next, "title",
      join(zx_text(num(length(selection))), str(" selected items")));
  set(next, "lines",
      method(listOf(join(str("Location: "),
                         zx_text(truth(mixed) ? str("Multiple folders")
                                              : join(zx_text(location),
                                                     zx_text(truth(remoteItems)
                                                                 ? str("/")
                                                                 : str(""))))),
                    join(str("Type: "),
                         zx_text(truth(mixedKind) ? str("Mixed") : first))),
             "concat", details));
  set(next, "propertySelection", selection);
  set(next, "remoteItems", remoteItems);
  set(next, "value", truth(mixed) ? str("mixed") : str(""));
  write("dialog", next);
  propertyPage(num(0));
}

static Value applicationDetails(Value lines, Value location) {
  if (truth(host("restricted"))) {
    if (truth(host("guestApps")) &&
        (numberOf(method(zxv_keys(location), "indexOf", str("path"))) >= 0)) {
      guestDetails(lines, get(location, "path"));
    }
    return missing;
  }
  if (!field(call(host("desktopCapabilities")), "handlers")) {
    return missing;
  }
  Value apps = call(host("desktopHandlers"),
                    copyFields(props("op", str("handlers")), location));
  if (!field(apps, "ok")) {
    return missing;
  }
  // Desktop infers a remote type from the URI without opening the document.
  push(lines, join(zx_text((numberOf(method(zxv_keys(location), "indexOf",
                                            str("uri"))) >= 0)
                               ? str("MIME type by name: ")
                               : str("MIME type: ")),
                   zx_text(get(apps, "mime"))));
  {
    Value sequence = get(apps, "handlers");
    for (int row = 0; row < length(sequence); row++) {
      Value app = at(sequence, row);
      if (same(get(app, "id"), get(apps, "defaultHandler"))) {
        apps = props("defaultLine", num(length(lines)), "handlers", sequence,
                     "defaultHandler", get(apps, "defaultHandler"));
        push(lines, join(str("Opens with: "), zx_text(get(app, "name"))));
        break;
      }
    }
  }
  return apps;
}

void addApplicationDetails(Value lines, Value location) {
  applicationDetails(lines, location);
}

// Only offer handlers from this dialog's own lookup. Preserve the normal
// confirmation step and the inspected path even if selection changes.
void choosePropertyHandler(Value choice) {
  Value current = read("dialog"), apps = get(current, "propertyHandlers");
  if (!eq(get(current, "kind"), "info") || !truth(apps) ||
      !same(apps, get(choice, "apps")) || !field(current, "renameItem") ||
      !same(read("promptValue"), get(get(current, "renameItem"), "name")))
    return;
  Value app = get(get(apps, "handlers"), get(choice, "index"));
  if (!truth(app) || same(get(app, "id"), get(apps, "defaultHandler")))
    return;
  askDefault(get(get(current, "renameItem"), "path"), app);
}

// Keep the original path and revision even if a watch changes the selected row.
void editPropertyName(Value entry, Value remote) {
  write("propertyError", str(""));
  write("promptValue", get(entry, "name"));
  write("dialog",
        copyFields(copyFields(object(), read("dialog")),
                   props("renameItem", entry, "remoteItems",
                         truth(remote) ? listOf(remote) : missing,
                         "textSelection",
                         call(host("renameSelection"), get(entry, "name"),
                              yes(eq(get(entry, "kind"), "dir"))))));
  call(host("focus"), str("explorer-property-name"));
}

static Value propertyEntries(Value rows, Value tab) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    push(out, copyFields(copyFields(object(), item),
                         props("path", entryPath(tab, item))));
  }
  return out;
}

static Value hasProtectedEntry(Value rows, Value tab) {
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    if ((((field(item, "link") || eq(get(item, "kind"), "other")) ||
          !field(item, "revision")) ||
         eq(entryPath(tab, item), "/")) ||
        truth(isTrashPath(entryPath(tab, item))))
      return yes(1);
  }
  return yes(0);
}
void showProperties(Value explicitItems) {
  stopProperties();
  Value tab = currentTab();
  Value index = (truth(explicitItems) ? num(0) : firstSelected());
  Value items =
      (truth(explicitItems) ? explicitItems
                            : ((numberOf(index) < 0) ? array() : targets()));
  if (((numberOf(index) < 0) && !truth(virtualName(get(tab, "cwd")))) &&
      !truth(isTrash())) {
    Value info = call(host("filesystem"),
                      props("action", str("stat"), "path", get(tab, "cwd")));
    if ((field(info, "ok") && field(info, "entry")) &&
        eq(get(get(info, "entry"), "kind"), "directory")) {
      Value folder = call(host("fileEntry"), get(info, "entry"));
      set(folder, "name", call(host("baseName"), get(tab, "cwd")));
      set(folder, "path", get(tab, "cwd"));
      items = listOf(folder);
    }
  }
  Value folders = array();
  Value files = num(0);
  Value bytes = num(0);
  Value allocated = num(0);
  if (!length(items)) {
    openInfo(str("Folder properties"),
             field(tab, "searching")
                 ? listOf(join(str("Path: "), zx_text(get(tab, "cwd"))))
                 : listOf(join(str("Path: "), zx_text(get(tab, "cwd"))),
                          join(str("Visible items: "),
                               zx_text(num(length(get(tab, "entries")))))));
    if (truth(virtualName(get(tab, "cwd")))) {
      return;
    }
    push(folders, get(tab, "cwd"));
  } else {
    Value selectedFolders = object();
    {
      Value sequence = items;
      for (int row = 0; row < length(sequence); row++) {
        Value item = at(sequence, row);
        if (eq(get(item, "kind"), "dir") && !field(item, "link")) {
          set(selectedFolders, entryPath(tab, item), yes(1));
        }
      }
    }
    Value selectedCount = num(0);
    for (int i = 0; (i < length(items)); i++) {
      Value item = at(items, i);
      if (eq(get(item, "kind"), "dir") && !field(item, "link")) {
        selectedCount = num(numberOf(selectedCount) + 1);
      }
      // Expanded rows and search results can include descendants of a selected
      // folder.
      Value path = entryPath(tab, item);
      Value parent = call(host("parentPath"), path);
      while (!eq(parent, "/") && !truth(get(selectedFolders, parent))) {
        parent = call(host("parentPath"), parent);
      }
      if (!eq(path, "/") && truth(get(selectedFolders, parent))) {
        continue;
      }
      if (eq(get(item, "kind"), "dir") && !field(item, "link")) {
        push(folders, path);
      } else {
        files = num(numberOf(files) + 1);
        bytes = num(numberOf(bytes) + numberOf(get(item, "size")));
        allocated =
            call(host("addAllocation"), allocated, get(item, "allocatedSize"));
      }
    }
    if (length(items) > 1) {
      Value selection = propertyEntries(items, tab);
      Value lines =
          listOf(join(str("Selected folders: "), zx_text(selectedCount)));
      if (same(num(length(folders)), num(0))) {
        appendContent(lines, files, 0, 0);
        call(host("appendSizes"), lines, bytes, allocated);
      }
      showSelectionProperties(selection, lines, missing);
    } else {
      Value entry = at(items, 0);
      Value path = entryPath(tab, entry);
      Value editable =
          yes((((((numberOf(index) >= 0) && field(entry, "revision")) &&
                 !eq(path, "/")) &&
                !truth(isTrash())) &&
               !truth(isTrashPath(path))) &&
              !truth(isTrashPath(call(host("parentPath"), path))));
      Value lines = array();
      if (!truth(editable)) {
        push(lines, join(str("Name: "), zx_text(get(entry, "name"))));
      }
      push(lines,
           join(str("Type: "), zx_text(field(entry, "link")
                                           ? str("Symbolic link")
                                           : call(host("entryType"), entry))));
      push(lines, join(str("Permissions: "),
                       zx_text(call(host("permissions"), get(entry, "mode")))));
      push(lines, join(str("Path: "), zx_text(path)));
      if (!eq(path, "/"))
        push(lines, join(str("Location: "), call(host("parentPath"), path)));
      if (same(num(length(folders)), num(0))) {
        call(host("appendSizes"), lines, bytes, allocated);
      }
      if (!same(get(entry, "uid"), missing) &&
          !same(get(entry, "gid"), missing)) {
        push(lines,
             join(str("Owner: "),
                  zx_text(field(entry, "owner")
                              ? join(zx_text(get(entry, "owner")), str(" ("),
                                     zx_text(get(entry, "uid")), str(")"))
                              : get(entry, "uid")),
                  str(" · Group: "),
                  zx_text(field(entry, "group")
                              ? join(zx_text(get(entry, "group")), str(" ("),
                                     zx_text(get(entry, "gid")), str(")"))
                              : get(entry, "gid"))));
      }
      if (!same(get(entry, "links"), missing)) {
        push(lines, join(str("Hard links: "), zx_text(get(entry, "links"))));
      }
      Value apps = missing;
      if (eq(get(entry, "kind"), "file") && !field(entry, "link")) {
        apps = applicationDetails(lines, props("path", path));
      }
      if (field(entry, "created")) {
        push(lines,
             join(str("Created: "),
                  zx_text(call(host("modifiedLabel"), get(entry, "created")))));
      }
      if (field(entry, "modified")) {
        push(lines,
             join(str("Modified: "), zx_text(call(host("modifiedLabel"),
                                                  get(entry, "modified")))));
      }
      if (field(entry, "accessed")) {
        push(lines,
             join(str("Accessed: "), zx_text(call(host("modifiedLabel"),
                                                  get(entry, "accessed")))));
      }
      if (field(entry, "changed")) {
        push(lines,
             join(str("Changed: "),
                  zx_text(call(host("modifiedLabel"), get(entry, "changed")))));
      }
      if (field(entry, "link")) {
        push(lines,
             join(str("Link target: "),
                  zx_text(linkDestination(entry, entryPath(tab, entry)))));
      }
      if (field(entry, "deleted")) {
        push(lines,
             join(str("Deleted: "),
                  zx_text(call(host("modifiedLabel"), get(entry, "deleted")))));
      }
      if (!same(get(entry, "original"), missing)) {
        push(lines,
             join(str("Original path: "), zx_text(get(entry, "original"))));
      }
      if ((numberOf(index) < 0) && !field(tab, "searching")) {
        push(lines, join(str("Visible items: "),
                         zx_text(num(length(get(tab, "entries"))))));
      }
      openInfo((numberOf(index) < 0) ? str("Folder properties")
                                     : get(entry, "name"),
               lines);
      if ((eq(get(entry, "kind"), "dir") && !field(entry, "link")) &&
          !truth(isTrash())) {
        write("dialog", copyFields(copyFields(object(), read("dialog")),
                                   props("volumePath", path)));
      }
      if (truth(editable)) {
        if (truth(apps) && !same(get(apps, "defaultLine"), missing) &&
            length(get(apps, "handlers")) > 1 && truth(canChooseApplication()))
          set(read("dialog"), "propertyHandlers", apps);
        editPropertyName(
            copyFields(copyFields(object(), entry), props("path", path)),
            missing);
      }
    }
  }
  if ((!truth(isTrash()) && length(items)) &&
      !truth(hasProtectedEntry(items, tab))) {
    write("dialog",
          copyFields(
              copyFields(object(), read("dialog")),
              props("propertyItems",
                    !same(get(read("dialog"), "propertySelection"), missing)
                        ? get(read("dialog"), "propertySelection")
                        : propertyEntries(items, tab))));
  }
  if (length(folders) > 0) {
    save("measurement",
         props("owner", read("dialog"), "folders", folders, "head", num(0),
               "cursor", num(0), "files", files, "bytes", bytes, "allocated",
               allocated, "skipped", num(0)));
  }
}
