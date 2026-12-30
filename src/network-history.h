Value replayServer(Value batch, Value undoing) {
  if ((((flag(host("discovery"), "value") ||
         flag(host("networkAction"), "value")) ||
        truth(state("interrupted"))) ||
       length(get(host("serverQueue"), "value")))) {
    set(host("error"), "value",
        str("Finish the current network operation first"));
    return yes(0);
  }

  save("replayDirection", (truth(undoing) ? str("undo") : str("redo")));
  save("transfers", batch);
  save("position", num(0));
  nextTransfer();
  return yes(1);
}

static Value rememberBatch(Value direction, Value batch) {
  Value downloads = zx_array();
  Value count = num(0);
  Value previous = missing;
  {
    Value sequence = batch;
    for (int i = 0; i < length(sequence); i++) {
      Value request = get(at(sequence, num(i)), "request");
      Value history = get(at(sequence, num(i)), "history");
      {
        if (eq(get(request, "op"), "removeDownload")) {
          method(downloads, "push", get(request, "source"));
        }
        if (!same(history, previous)) {
          count = num(numberOf(count) + 1);
        }
        previous = history;
      }
    }
  }
  call(host("recordServerHistory"), direction,
       zx_props("action", get(get(at(batch, num(0)), "history"), "action"),
                "count", count, "server", call(host("replayCallback"), batch),
                "downloads", downloads));
  return missing;
}

static Value finishServerHistory(void) {
  if (length(state("inverse"))) {
    // First restore access to parent folders. Redo naturally reverses this
    // order.
    Value batch = method(state("inverse"), "reverse");
    rememberBatch(state("replayDirection"), batch);
  } else if ((truth(state("mutated")) && !(truth(state("replayDirection"))))) {
    call(host("recordServerHistory"), str(""));
  }

  save("inverse", zx_array());
  save("replayDirection", str(""));
  save("mutated", yes(0));
  save("currentRequest", missing);
  save("completedImmediately", missing);
  save("stoppingMove", yes(0));
  set(host("serverHistoryPending"), "value", yes(0));
  return missing;
}

// Local namespace paths quote literal backslashes. Server names are raw.
static Value localTransferName(Value path) {
  return method(method(call(host("baseName"), path), "split", str("\\\\")),
                "join", str("\\"));
}

static Value collectInverse(Value request, Value changes, Value item) {
  Value start = num(length(state("inverse")));
  {
    Value sequence = changes;
    for (int i = 0; i < length(sequence); i++) {
      Value change = at(sequence, num(i));
      {
        Value uri = get(change, "uri");
        Value expected = get(change, "revision");
        Value success =
            (eq(state("replayDirection"), "undo") ? str("Redo") : str("Undo"));
        if ((flag(change, "token") &&
             truth(call(host("hasMoveHistory"), request)))) {
          // Recreating a trashed file alone would lose its original-location
          // record.
          if ((eq(get(request, "op"), "moveToServer") &&
               truth(call(host("isTrashPath"),
                          call(host("parentPath"), get(request, "source")))))) {
            continue;
          }
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("restoreMove"), "uri", uri,
                                   "token", get(change, "token")),
                          "success", success));
        } else if (flag(change, "token")) {
          // The provider binds both paths and the expected bytes to this
          // one-use token.
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("restoreReplacement"), "uri", uri,
                                   "token", get(change, "token")),
                          "localReplacement", yes(!(!(flag(change, "local")))),
                          "success", success));
        } else if ((eq(get(request, "op"), "chmodRemote") &&
                    !same(get(change, "previousMode"), missing))) {
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("chmodRemote"), "uri", uri,
                                   "expected", expected, "mode",
                                   get(change, "previousMode")),
                          "success", success));
        } else if ((eq(get(request, "op"), "trashRemote") &&
                    flag(change, "digest"))) {
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("restoreTrashedRemote"), "uri",
                                   uri, "expected", expected, "digest",
                                   get(change, "digest")),
                          "success", success));
        } else if (eq(get(request, "op"), "restoreTrashedRemote")) {
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("trashRemote"), "uri", uri,
                                   "expected", expected),
                          "success", success));
        } else if (((flag(change, "digest") && flag(change, "local")) &&
                    eq(get(request, "op"), "download"))) {
          method(state("inverse"), "push",
                 zx_props(
                     "request",
                     zx_props("op", str("removeDownload"), "uri", uri, "source",
                              get(change, "local"), "digest",
                              get(change, "digest")),
                     "success", success, "recreate",
                     (flag(request, "merge")
                          ? zx_props(
                                "op", str("download"), "uri", uri, "expected",
                                expected, "directory",
                                call(host("parentPath"), get(change, "local")),
                                "name", localTransferName(get(change, "local")),
                                "direct", get(request, "direct"), "verify",
                                get(request, "verify"))
                          : updated(request, zx_props("expected", expected)))));
        } else if (((flag(change, "digest") && flag(change, "local")) &&
                    eq(get(request, "op"), "moveToLocal"))) {
          Value path =
              (truth(method(get(request, "uri"), "endsWith", str("/")))
                   ? method(get(request, "uri"), "slice", num(0), num(-1))
                   : get(request, "uri"));
          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("moveToServer"), "uri",
                                   join(zx_text(call(host("parentPath"), path)),
                                        str("/")),
                                   "name",
                                   call(host("decodeURIComponent"),
                                        call(host("baseName"), path)),
                                   "source", get(change, "local"), "digest",
                                   get(change, "digest")),
                          "success", success));
        } else if (((flag(change, "digest") &&
                     eq(get(request, "op"), "moveToServer")) &&
                    !(truth(call(
                        host("isTrashPath"),
                        call(host("parentPath"), get(request, "source"))))))) {
          method(state("inverse"), "push",
                 zx_props(
                     "request",
                     zx_props("op", str("moveToLocal"), "uri", uri, "expected",
                              expected, "directory",
                              call(host("parentPath"), get(request, "source")),
                              "name", localTransferName(get(request, "source")),
                              "digest", get(change, "digest")),
                     "success", success));
        } else if ((eq(get(request, "op"), "renameRemote") ||
                    eq(get(request, "op"), "moveRemote"))) {
          Value path =
              (truth(method(get(request, "uri"), "endsWith", str("/")))
                   ? method(get(request, "uri"), "slice", num(0), num(-1))
                   : get(request, "uri"));
          Value name =
              call(host("decodeURIComponent"), call(host("baseName"), path));
          if (eq(get(request, "op"), "renameRemote")) {
            method(state("inverse"), "push",
                   zx_props("request",
                            zx_props("op", str("renameRemote"), "uri", uri,
                                     "expected", expected, "name", name),
                            "success", success));
          } else {
            method(state("inverse"), "push",
                   zx_props(
                       "request",
                       zx_props("op", str("moveRemote"), "uri", uri, "expected",
                                expected, "name", name, "destination",
                                join(zx_text(call(host("parentPath"), path)),
                                     str("/"))),
                       "success", success));
          }
        } else if ((flag(change, "digest") &&
                    (((((eq(get(request, "op"), "createRemoteFile") ||
                         eq(get(request, "op"), "createRemoteFolder")) ||
                        eq(get(request, "op"), "linkRemote")) ||
                       eq(get(request, "op"), "copyRemote")) ||
                      eq(get(request, "op"), "upload"))))) {
          Value recreate = request;
          Value sourceRevision = optional(item, str("sourceRevision"));
          if ((eq(get(request, "op"), "copyRemote") ||
               eq(get(request, "op"), "upload"))) {
            if (flag(request, "replace")) {
              continue;
            }
            // Redo only this new child, never a second merge of the original
            // tree.
            if (flag(request, "merge")) {
              Value parent =
                  join(zx_text(call(host("parentPath"), uri)), str("/"));
              Value name =
                  call(host("decodeURIComponent"), call(host("baseName"), uri));
              if ((eq(get(request, "op"), "upload") && flag(change, "local"))) {
                Value stat = call(host("filesystem"),
                                  zx_props("action", str("stat"), "path",
                                           get(change, "local")));
                sourceRevision =
                    (flag(stat, "ok")
                         ? optional(get(stat, "entry"), str("revision"))
                         : missing);
                recreate = zx_props("op", str("upload"), "source",
                                    get(change, "local"), "uri", parent, "name",
                                    name, "direct", get(request, "direct"),
                                    "verify", get(request, "verify"));
              } else if (((eq(get(request, "op"), "copyRemote") &&
                           flag(change, "origin")) &&
                          flag(change, "originRevision"))) {
                recreate = zx_props(
                    "op", str("copyRemote"), "uri", get(change, "origin"),
                    "expected", get(change, "originRevision"), "destination",
                    parent, "name", name, "direct", get(request, "direct"),
                    "verify", get(request, "verify"));
              } else {
                continue;
              }
            }
          }

          method(state("inverse"), "push",
                 zx_props("request",
                          zx_props("op", str("removeCreatedRemote"), "uri", uri,
                                   "expected", expected, "digest",
                                   get(change, "digest")),
                          "success", success, "recreate", recreate,
                          "sourceRevision", sourceRevision));
        }
      }
    }
  }
  // Steps for one selected item stay adjacent, even when the batch reverses.
  // A retry keeps the same group for the remaining steps of a partial merge.
  Value history =
      (truth(optional(item, str("history")))
           ? optional(item, str("history"))
           : zx_props("action", call(host("historyAction"), request, item)));
  for (int i = numberOf(start); i < length(state("inverse")); i++) {
    set(at(state("inverse"), num(i)), "history", history);
  }
  return missing;
}
