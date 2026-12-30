static Value digits(Value mode) {
  return join(
      zx_text(num(((int)numberOf(num(((int)numberOf(mode)) >> ((int)6)))) &
                  ((int)7))),
      zx_text(num(((int)numberOf(num(((int)numberOf(mode)) >> ((int)3)))) &
                  ((int)7))),
      zx_text(num(((int)numberOf(mode)) & ((int)7))));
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
  Value initial = str("");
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
    if (i == 0) {
      initial = digits(get(item, "mode"));
    } else if (!same(initial, digits(get(item, "mode")))) {
      initial = str("");
    }
  }
  set(next, "text",
      same(num(length(items)), num(1))
          ? at(get(next, "names"), 0)
          : join(zx_text(num(length(items))), str(" items")));
  write("permissionAction", str(""));
  save("commonBits", num(511));
  Value any = num(0);
  {
    Value sequence = modes;
    for (int row = 0; row < length(sequence); row++) {
      Value mode = at(sequence, row);
      save("commonBits",
           num((int)numberOf(state("commonBits")) & (int)numberOf(mode)));
      any = num((int)numberOf(any) | (int)numberOf(mode));
    }
  }
  save("varyingBits",
       num(((int)numberOf(any)) ^ ((int)numberOf(state("commonBits")))));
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

Value permissionMixed(Value bit) {
  return yes(
      (truth(mixedPermissions()) &&
       truth(num(((int)numberOf(state("varyingBits"))) &
                 ((int)numberOf(bit))))) &&
      !truth(num(((int)numberOf(num(((int)numberOf(read("grantBits"))) |
                                    ((int)numberOf(read("removeBits")))))) &
                 ((int)numberOf(bit)))));
}

static Value patchedMode(Value mode) {
  return num(((int)numberOf(num(((int)numberOf(mode)) |
                                ((int)numberOf(read("grantBits")))))) &
             ((int)numberOf(num(~(int)numberOf(read("removeBits"))))));
}

static Value correctedMode(Value mode) {
  if (same(num(((int)numberOf(mode)) & ((int)numberOf(host("executeMask")))),
           num(((int)numberOf(num(((int)numberOf(mode)) >> ((int)2)))) &
               ((int)numberOf(host("executeMask")))))) {
    return mode;
  }
  return num(
      ((int)numberOf(num(((int)numberOf(num(((int)numberOf(mode)) &
                                            ((int)numberOf(num(~(int)numberOf(
                                                host("executeMask")))))))) |
                         ((int)320)))) |
      ((int)numberOf(
          num(((int)numberOf(num(((int)numberOf(mode)) >> ((int)2)))) &
              ((int)9)))));
}

Value permissionShortcut(void) {
  Value current = read("dialog");
  Value modes = get(current, "modes");
  if (!truth(modes) || !length(modes)) {
    return str("");
  }
  if (field(current, "foldersOnly")) {
    for (int i = 0; (i < length(modes)); i++) {
      if (!same(correctedMode(at(modes, i)), at(modes, i))) {
        return str("correct");
      }
    }
  }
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
  Value common = str("");
  for (int i = 0; (i < length(modes)); i++) {
    Value value = digits(flag("permissionAction") ? adjustedMode(at(modes, i))
                                                  : at(modes, i));
    if (!truth(num(i))) {
      common = value;
    } else if (!same(value, common)) {
      common = str("");
    }
  }
  write("promptValue", common);
}

Value permissionSet(Value bit) {
  if (truth(mixedPermissions())) {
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
  if (truth(mixedPermissions())) {
    return str("Mixed permissions · A dash keeps each item’s original setting");
  }
  if ((numberOf(mode) < 0) && flag("permissionAction")) {
    return str("Keep each item’s other permissions");
  }
  if (numberOf(mode) < 0) {
    return str("Enter three digits from 0 to 7");
  }
  Value bits = call(host("permissions"), mode);
  return join(str("Owner "), zx_text(method(bits, "slice", num(0), num(3))),
              str(" · Group "), zx_text(method(bits, "slice", num(3), num(6))),
              str(" · Others "), zx_text(method(bits, "slice", num(6))));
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
