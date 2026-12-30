static Value nextTransfer(void) {
  while (numberOf(state("position")) < length(state("transfers"))) {
    Value item = at(state("transfers"), state("position"));
    save("position", num(numberOf(state("position")) + 1));
    Value request = get(item, "request");
    if (eq(get(request, "op"), "upload")) {
      Value stat =
          call(host("filesystem"),
               zx_props("action", str("stat"), "path", get(request, "source")));
      if (truth(state("replayDirection")) &&
          ((!flag(item, "sourceRevision") || !flag(stat, "ok")) ||
           !same(optional(get(stat, "entry"), str("revision")),
                 get(item, "sourceRevision")))) {
        transferFailed(str("The upload source changed. Select it again."),
                       yes(0), missing, missing, missing);
        continue;
      }

      if (!same(get(item, "templateRevision"), missing) &&
          (((!flag(stat, "ok") ||
             !eq(optional(get(stat, "entry"), str("kind")), "file")) ||
            flag(get(stat, "entry"), "link")) ||
           !same(get(get(stat, "entry"), "revision"),
                 get(item, "templateRevision")))) {
        transferFailed(str("Template changed. Choose it again before creating "
                           "the document."),
                       yes(0), missing, missing, missing);
        continue;
      }

      if (flag(stat, "ok")) {
        set(item, "sourceRevision",
            optional(get(stat, "entry"), str("revision")));
      }
    }

    if (truth(beginRemote(
            request,
            join(zx_text(get(item, "success")),
                 zx_text((hasKey(request, str("name")) && flag(request, "name"))
                             ? join(str(" → "), zx_text(get(request, "name")))
                             : str("")))))) {
      return missing;
    }
  }

  save("transfers", zx_array());
  if (!truth(state("interrupted")))
    finishServerHistory();
  return missing;
}

static Value notCopy(Value input) {
  for (int i = 0; i < length(input); i++) {
    Value element = at(input, num(i));
    Value request = get(element, "request");
    if ((!eq(get(request, "op"), "download") &&
         !eq(get(request, "op"), "upload")) &&
        !eq(get(request, "op"), "copyRemote"))
      return yes(1);
  }
  return yes(0);
}
static Value startTransfers(Value batch) {
  Value waiting = yes((enabled("discovery") || enabled("networkAction")) ||
                      length(read("serverQueue")) > 0);
  if (truth(waiting) && truth(notCopy(batch))) {
    write("error", str("Finish the current network operation first"));
    return missing;
  }

  if (!length(batch)) {
    write("error", str("Select files to copy"));
    return missing;
  }

  for (int i = 0; i < length(batch); i++) {
    Value request = get(at(batch, num(i)), "request");
    if (hasKey(request, str("expected")) && !flag(request, "expected")) {
      write("error", missingRevision);
      return missing;
    }

    if (truth(call(host("directCopy"), yes(1))) &&
        (((((eq(get(request, "op"), "upload") ||
             eq(get(request, "op"), "download")) ||
            eq(get(request, "op"), "copyRemote")) ||
           eq(get(request, "op"), "moveRemote")) ||
          eq(get(request, "op"), "moveToServer")) ||
         eq(get(request, "op"), "moveToLocal"))) {
      set(request, "direct", yes(1));
    }
    if ((eq(get(request, "op"), "upload") ||
         eq(get(request, "op"), "moveToServer")) &&
        truth(call(host("isTrashPath"),
                   call(host("parentPath"), get(request, "source"))))) {
      Value info =
          call(host("filesystem"), zx_props("action", str("trashInfo"), "path",
                                            get(request, "source")));
      if (!flag(info, "ok") || !flag(info, "path")) {
        write("error",
              join(str("Missing original location for "),
                   zx_text(call(host("baseName"), get(request, "source")))));
        return missing;
      }

      if (!flag(request, "name"))
        set(request, "name", call(host("baseName"), get(info, "path")));
    }
  }
  if (enabled("verifyServerCopies")) {
    for (int i = 0; i < length(batch); i++) {
      Value item = at(batch, num(i));
      Value request = get(item, "request");
      if ((eq(get(request, "op"), "download") ||
           eq(get(request, "op"), "upload")) ||
          eq(get(request, "op"), "copyRemote")) {
        set(request, "verify", yes(1));
        set(item, "success", join(get(item, "success"), str(" · Verified")));
      }
    }
  }

  if (truth(waiting)) {
    write("serverQueue", appended(read("serverQueue"), batch));
    write("error", str(""));
    write("status",
          join(str("Queued for copying · "), zx_text(num(length(batch)))));
    return missing;
  }

  save("interrupted", missing);
  save("transfers", batch);
  save("position", num(0));
  nextTransfer();
  return missing;
}

Value uploadFiles(Value uri, Value paths, Value move) {
  if (same(move, missing))
    move = yes(0);
  Value batch = zx_array();
  for (int i = 0; i < length(paths); i++) {
    Value source = at(paths, num(i));
    push(batch,
         zx_props("request",
                  zx_props("op",
                           truth(move) ? str("moveToServer") : str("upload"),
                           "uri", uri, "source", source),
                  "success",
                  join(zx_text(truth(move) ? str("Moved ") : str("Uploaded ")),
                       zx_text(source))));
  }
  startTransfers(batch);
  return missing;
}

Value downloadFiles(Value items, Value directory, Value move) {
  if (same(move, missing))
    move = yes(0);
  if ((!truth(directory) || !eq(method(directory, "charAt", num(0)), "/")) ||
      truth(call(host("isTrashPath"), directory))) {
    write("error", str("Choose a local destination folder"));
    return missing;
  }

  Value batch = zx_array();
  for (int i = 0; i < length(items); i++) {
    Value item = at(items, num(i));
    if (flag(item, "link")) {
      write("error", str("Server links cannot be downloaded"));
      return missing;
    }

    if (!flag(item, "file") && !flag(item, "browse")) {
      write("error", str("Select files or folders on a mounted server"));
      return missing;
    }

    method(batch, "push",
           zx_props("request",
                    zx_props("op",
                             truth(move) ? str("moveToLocal") : str("download"),
                             "uri", get(item, "uri"), "expected",
                             get(item, "revision"), "directory", directory),
                    "success",
                    join(zx_text(truth(move) ? str("Moved ") : str("Saved ")),
                         zx_text(get(item, "name")), str(" to "),
                         zx_text(directory))));
  }
  startTransfers(batch);
  return missing;
}

static Value selectedLocations(Value tab, Value rows) {
  return call(host("selectedLocations"), tab, rows);
}
