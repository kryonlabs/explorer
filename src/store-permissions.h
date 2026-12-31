static Value digits(Value mode) {
  int bits = numberOf(mode);
  return join(zx_text(num((bits >> 6) & 7)), zx_text(num((bits >> 3) & 7)),
              zx_text(num(bits & 7)));
}

void editGroup(Value explicitItems) {
  Value items = (truth(explicitItems) ? explicitItems : targets());
  if ((!length(items) || truth(isTrash())) || flag("busy")) {
    write("error",
          str("Select files or folders outside Trash when transfers finish"));
    return;
  }
  Value result = call(host("filesystem"), props("action", str("groups")));
  if ((!field(result, "ok") || !field(result, "groups")) ||
      !length(get(result, "groups"))) {
    write("error", str("No local groups available"));
    return;
  }
  Value next = makeDialog(str("changeGroup"));
  Value initial = str("");
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    if (((field(item, "link") || eq(get(item, "kind"), "other")) ||
         same(get(item, "gid"), missing)) ||
        !field(item, "revision")) {
      write("error",
            join(str("Cannot change group for "), zx_text(get(item, "name"))));
      return;
    }
    Value label =
        (field(item, "group") ? get(item, "group") : zx_text(get(item, "gid")));
    if (i == 0) {
      initial = label;
    } else if (!same(initial, label)) {
      initial = str("");
    }
    push(get(next, "names"), entryPath(currentTab(), item));
    push(get(next, "lines"), get(item, "revision"));
  }
  set(next, "text",
      same(num(length(items)), num(1))
          ? at(get(next, "names"), 0)
          : join(zx_text(num(length(items))), str(" selected items")));
  write("groupChoices", get(result, "groups"));
  write("promptValue", initial);
  openDialog(next);
}

static void changeGroup(Value current, Value value) {
  Value gid = num(-1);
  {
    Value sequence = read("groupChoices");
    for (int row = 0; row < length(sequence); row++) {
      Value option = at(sequence, row);
      if (same(get(option, "name"), value) ||
          same(zx_text(get(option, "gid")), value)) {
        gid = get(option, "gid");
        break;
      }
    }
  }
  if ((numberOf(gid) < 0) || flag("busy")) {
    write(
        "dialog",
        copyFields(copyFields(object(), current),
                   props("note", flag("busy")
                                     ? str("Wait for file operations to finish")
                                     : str("Choose a group from the list"))));
    return;
  }
  Value tasks = array();
  for (int i = 0; (i < length(get(current, "names"))); i++) {
    push(tasks,
         props("action", str("chgrp"), "path", at(get(current, "names"), i),
               "gid", gid, "expected", at(get(current, "lines"), i)));
  }
  closeDialog();
  startOperation(tasks, str("Change group"), yes(0));
}

// Compute the display from the same per-item modes that Apply will submit.
// A shortcut can make some bits uniform while leaving others mixed.
static Value summarizeModes(Value modes) {
  int common = 0777, any = 0;
  for (int i = 0; i < length(modes); i++) {
    Value original = at(modes, i);
    int bits =
        numberOf(flag("permissionAction") ? adjustedMode(original) : original);
    common &= bits;
    any |= bits;
  }
  save("commonBits", num(common));
  save("varyingBits", num(any ^ common));
  return common == any ? digits(num(common)) : str("");
}

void editPermissions(Value explicitItems, Value remote) {
  Value items = (truth(explicitItems) ? explicitItems : targets());
  if ((!length(items) || truth(isTrash())) || flag("busy")) {
    write("error",
          str("Select files or folders outside Trash when transfers finish"));
    return;
  }
  Value next = makeDialog(str("permissions"));
  set(next, "remoteItems", remote);
  set(next, "foldersOnly", yes(1));
  set(next, "filesOnly", yes(1));
  Value modes = array();
  set(next, "modes", modes);
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    if (((field(item, "link") || eq(get(item, "kind"), "other")) ||
         same(get(item, "mode"), missing)) ||
        !field(item, "revision")) {
      write("error", join(str("Permissions are unavailable for "),
                          zx_text(get(item, "name"))));
      return;
    }
    if (!eq(get(item, "kind"), "dir")) {
      set(next, "foldersOnly", yes(0));
    } else {
      set(next, "filesOnly", yes(0));
    }
    push(modes, num(((int)numberOf(get(item, "mode"))) & ((int)511)));
    push(get(next, "names"), entryPath(currentTab(), item));
    push(get(next, "lines"), get(item, "revision"));
  }
  set(next, "text",
      same(num(length(items)), num(1))
          ? at(get(next, "names"), 0)
          : join(zx_text(num(length(items))), str(" items")));
  write("permissionAction", str(""));
  Value initial = summarizeModes(modes);
  resetPermissionChanges();
  write("recursivePermissions",
        yes((field(next, "foldersOnly") && flag("includePermissionContents")) &&
            !truth(state("varyingBits"))));
  // Require an explicit file mode before applying a saved recursive default.
  write("childMode", flag("recursivePermissions") ? str("") : str("644"));
  write("promptValue", initial);
  openDialog(next);
}

void resetPermissionChanges(void) {
  write("grantBits", num(0));
  write("removeBits", num(0));
}

Value mixedPermissions(void) {
  return yes(((eq(get(read("dialog"), "kind"), "permissions") &&
               truth(state("varyingBits"))) &&
              !flag("permissionAction")) &&
             !flag("promptValue"));
}

static int displayingMixedModes(void) {
  return !flag("promptValue") &&
         (truth(mixedPermissions()) || flag("permissionAction"));
}

Value permissionMixed(Value bit) {
  if (!displayingMixedModes())
    return yes(0);
  int edited =
      (int)numberOf(read("grantBits")) | (int)numberOf(read("removeBits"));
  return yes(((int)numberOf(state("varyingBits")) & ~edited &
              (int)numberOf(bit)) != 0);
}

static Value patchedMode(Value mode) {
  int grant = numberOf(read("grantBits")),
      remove = numberOf(read("removeBits"));
  return num(((int)numberOf(mode) | grant) & ~remove);
}

static Value correctedMode(Value mode) {
  int bits = numberOf(mode), execute = numberOf(host("executeMask"));
  int searchable = (bits >> 2) & execute;
  if ((bits & execute) == searchable)
    return mode;
  return num((bits & ~execute) | 0500 | searchable);
}

static int inconsistentFolders(Value modes, int patched) {
  for (int i = 0; i < length(modes); i++) {
    Value mode = at(modes, i);
    if (patched)
      mode = patchedMode(mode);
    if (!same(correctedMode(mode), mode))
      return 1;
  }
  return 0;
}

Value permissionShortcut(void) {
  Value current = read("dialog");
  Value modes = get(current, "modes");
  if (!truth(modes) || !length(modes)) {
    return str("");
  }
  if (field(current, "foldersOnly") && inconsistentFolders(modes, 0))
    return str("correct");
  if (field(current, "filesOnly")) {
    for (int i = 0; (i < length(modes)); i++) {
      if (!truth(num(((int)numberOf(at(modes, i))) &
                     ((int)numberOf(host("executeMask")))))) {
        return str("allow");
      }
    }
    return str("deny");
  }
  return str("");
}

static Value adjustedMode(Value mode) {
  if (eq(read("permissionAction"), "correct")) {
    return correctedMode(mode);
  }
  if (eq(read("permissionAction"), "allow")) {
    return num(((int)numberOf(mode)) | ((int)numberOf(host("executeMask"))));
  }
  return num(((int)numberOf(mode)) &
             ((int)numberOf(num(~(int)numberOf(host("executeMask"))))));
}

void adjustPermissions(void) {
  Value modes = get(read("dialog"), "modes");
  if (!truth(modes)) {
    return;
  }
  resetPermissionChanges();
  write("permissionAction",
        flag("permissionAction") ? str("") : permissionShortcut());
  write("recursivePermissions", yes(0));
  write("promptValue", summarizeModes(modes));
}

Value permissionSet(Value bit) {
  if (displayingMixedModes()) {
    return yes(truth(num(((int)numberOf(patchedMode(state("commonBits")))) &
                         ((int)numberOf(bit)))));
  }
  Value value = permissionMode(read("promptValue"));
  return yes((numberOf(value) >= 0) &&
             !same(num(((int)numberOf(value)) & ((int)numberOf(bit))), num(0)));
}

void togglePermission(Value bit) {
  if (truth(mixedPermissions())) {
    write("recursivePermissions", yes(0));
    // Cycle a varying permission through grant, remove and keep each original.
    if (truth(permissionSet(bit))) {
      write("grantBits", num((int)numberOf(read("grantBits")) &
                             (int)numberOf(num(~(int)numberOf(bit)))));
      write("removeBits",
            num((int)numberOf(read("removeBits")) | (int)numberOf(bit)));
    } else if (truth(num(((int)numberOf(state("varyingBits"))) &
                         ((int)numberOf(bit)))) &&
               truth(num(((int)numberOf(read("removeBits"))) &
                         ((int)numberOf(bit))))) {
      write("removeBits", num((int)numberOf(read("removeBits")) &
                              (int)numberOf(num(~(int)numberOf(bit)))));
    } else {
      write("removeBits", num((int)numberOf(read("removeBits")) &
                              (int)numberOf(num(~(int)numberOf(bit)))));
      write("grantBits",
            num((int)numberOf(read("grantBits")) | (int)numberOf(bit)));
    }
    return;
  }
  Value value = permissionMode(read("promptValue"));
  if (numberOf(value) >= 0) {
    write("promptValue",
          digits(num(((int)numberOf(value)) ^ ((int)numberOf(bit)))));
  }
}

static Value permissionMode(Value value) {
  if (!same(num(length(value)), num(3))) {
    return num(-1);
  }
  Value mode = num(0);
  for (int i = 0; (i < 3); i++) {
    Value digit = num(numberOf(method(value, "charCodeAt", num(i))) - 48);
    if ((numberOf(digit) < 0) || (numberOf(digit) > 7)) {
      return num(-1);
    }
    mode = num((numberOf(mode) * 8) + numberOf(digit));
  }
  return mode;
}

Value permissionPreview(void) {
  if (!eq(get(read("dialog"), "kind"), "permissions")) {
    return str("");
  }
  Value mode = permissionMode(read("promptValue"));
  Value preview;
  if (truth(mixedPermissions())) {
    preview =
        str("Mixed permissions · A dash keeps each item’s original setting");
  } else if (numberOf(mode) < 0 && flag("permissionAction")) {
    preview = str("Keep each item’s other permissions");
  } else if (numberOf(mode) < 0) {
    return str("Enter three digits from 0 to 7");
  } else {
    Value bits = call(host("permissions"), mode);
    preview = join(str("Owner "), method(bits, "slice", num(0), num(3)),
                   str(" · Group "), method(bits, "slice", num(3), num(6)),
                   str(" · Others "), method(bits, "slice", num(6)));
  }
  if (field(read("dialog"), "filesOnly"))
    return join(preview, str(" · Only run programs you trust."));
  if (field(read("dialog"), "foldersOnly") && !flag("permissionAction")) {
    if (numberOf(mode) >= 0
            ? !same(mode, correctedMode(mode))
            : inconsistentFolders(get(read("dialog"), "modes"), 1))
      return join(preview, str(" · Inconsistent folder permissions may block "
                               "access to contents."));
  }
  return preview;
}

Value permissionChanges(Value current, Value value) {
  Value mode = permissionMode(value);
  Value patch = yes(!truth(value) && truth(mixedPermissions()));
  Value recursive = yes(((!truth(patch) && !flag("permissionAction")) &&
                         field(current, "foldersOnly")) &&
                        flag("recursivePermissions"));
  Value files = permissionMode(read("childMode"));
  Value modes =
      ((flag("permissionAction") || truth(patch)) ? get(current, "modes")
                                                  : missing);
  if ((!truth(modes) && (numberOf(mode) < 0)) ||
      (truth(recursive) && (numberOf(files) < 0))) {
    write(
        "dialog",
        copyFields(copyFields(object(), current),
                   props("note",
                         str("Enter three digits from 0 to 7 for each mode"))));
    return missing;
  }
  if (flag("busy")) {
    write("error", str("Wait for the active operation to finish"));
    return missing;
  }
  Value tasks = array();
  for (int i = 0; (i < length(get(current, "names"))); i++) {
    Value target = (truth(modes) ? (truth(patch) ? patchedMode(at(modes, i))
                                                 : adjustedMode(at(modes, i)))
                                 : mode);
    if (truth(modes) && same(target, at(modes, i))) {
      continue;
    }
    Value task =
        props("action", str("chmod"), "path", at(get(current, "names"), i),
              "expected", at(get(current, "lines"), i), "mode", target);
    if (truth(recursive)) {
      set(task, "fileMode", files);
    }
    push(tasks, task);
  }
  return tasks;
}
