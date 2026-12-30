Value tickNetwork(Value otherPath, Value inspect, Value pane,
                  Value visibleItems) {
  if (same(otherPath, missing))
    otherPath = str("");
  if (same(inspect, missing))
    inspect = yes(0);
  if (same(pane, missing))
    pane = num(0);
  if (same(visibleItems, missing))
    visibleItems = zx_array();
  Value tab = call(host("currentTab"));
  Value explicit = yes(eq(get(read("dialog"), "kind"), "serverPreview"));
  Value target =
      (truth(explicit) ? optional(get(read("dialog"), "remoteItems"), num(0))
                       : missing);
  if (((!truth(explicit) && truth(inspect)) &&
       truth(at(host("mountedParents"), get(tab, "cwd")))) &&
      flag(tab, "remote")) {
    Value rows = networkRows(pane, tab, networkListing(get(tab, "cwd")));
    if (((!truth(state("inspected")) ||
          !same(get(state("inspected"), "selection"), get(tab, "remote"))) ||
         !same(get(state("inspected"), "rows"), rows)) ||
        !same(get(state("inspected"), "length"), num(length(rows)))) {
      Value items = selectedLocations(tab, rows);
      save("inspected",
           zx_props("selection", get(tab, "remote"), "rows", rows, "length",
                    num(length(rows)), "item",
                    same(num(length(items)), num(1)) ? at(items, num(0))
                                                     : missing));
    }

    target = get(state("inspected"), "item");
  } else {
    save("inspected", missing);
  }
  if (truth(state("measurement")) && truth(call(host("previewPending"))))
    call(host("cancelPreview"));
  Value changed =
      (truth(call(host("previewPending"))) ? yes(0) : tickListing(otherPath));
  Value available = yes(((((!truth(changed) && !enabled("networkAction")) &&
                           !enabled("discovery")) &&
                          !truth(state("cancelling"))) &&
                         !truth(state("measurement"))) &&
                        !truth(state("interrupted")));
  Value previewChanged = call(host("tickPreview"), target, explicit, available);
  return yes((truth(call(host("tickServerItems"), visibleItems,
                         yes(truth(available) && !truth(previewChanged)))) ||
              truth(previewChanged)) ||
             truth(changed));
}

static Value hasToken(Value input) {
  if (!truth(input))
    return yes(0);
  for (int i = 0; i < length(input); i++) {
    Value change = at(input, num(i));
    if (flag(change, "token"))
      return yes(1);
  }
  return yes(0);
}

static Value revealedIndex(Value input, Value target) {
  for (int i = 0; i < length(input); i++) {
    Value item = at(input, num(i));
    if (same(get(item, "uri"), get(target, "uri")))
      return num(i);
  }
  return num(-1);
}
static Value tickListing(Value otherPath) {
  if (truth(state("interrupted"))) {
    if (same(read("dialog"), get(state("interrupted"), "owner")))
      return yes(0);
    save("interrupted", missing);
    finishServerHistory();
  }

  if (enabled("networkAction")) {
    if (truth(state("nestedPrompt"))) {
      if (same(read("dialog"), state("nestedPrompt")))
        return yes(0);
      stopDiscovery();
      return yes(1);
    }

    if (truth(state("betweenItems"))) {
      if (enabled("serverPaused"))
        return yes(0);
      resetPause();
      write("networkAction", str(""));
      nextTransfer();
      return yes(1);
    }

    Value decision = state("answer");
    save("answer", missing);
    Value state =
        (truth(decision)
             ? call(host("desktopNetwork"), decision)
             : (truth(state("completedImmediately"))
                    ? state("completedImmediately")
                    : (truth(state("pauseChanged"))
                           ? call(host("desktopNetwork"),
                                  zx_props("op", str("pollNetwork"), "paused",
                                           read("serverPaused")))
                           : call(host("desktopNetwork"),
                                  zx_props("op", str("pollNetwork"))))));
    if (!truth(decision))
      save("pauseChanged", yes(0));
    if ((truth(decision) && !flag(state, "ok")) &&
        eq(get(state, "error"), "invalid")) {
      stopDiscovery();
      write("error", get(state, "message"));
      return yes(1);
    }

    Value skipped = num(0);
    if (flag(state, "ok")) {
      skipped = (truth(get(state, "skipped")) ? get(state, "skipped") : num(0));
      Value bytes =
          (truth(get(state, "transferred")) ? get(state, "transferred")
                                            : num(0));
      Value changed = yes(!same(bytes, read("serverBytes")));
      if (truth(changed))
        write("serverBytes", bytes);
      if ((!truth(state("stoppingMove")) && flag(state, "collision")) &&
          !enabled("serverPaused")) {
        return askNested(get(state, "collision"));
      }
      if (flag(state, "pending")) {
        return yes(truth(changed) &&
                   eq(get(read("dialog"), "kind"), "operations"));
      }
    }

    Value transfer = activeTransfer();
    Value request = state("currentRequest");
    if (flag(state, "historyIncomplete") ||
        truth(optional(get(state, "changes"), str("length")))) {
      save("mutated", yes(1));
    }
    if (truth(request) && truth(optional(get(state, "changes"), str("length"))))
      collectInverse(request, get(state, "changes"), transfer);
    if (flag(state, "ok")) {
      if ((truth(state("changesServer")) || truth(state("changesLocal"))) &&
          (!eq(optional(request, str("op")), "chmodRemote") ||
           truth(optional(get(state, "changes"), str("length"))))) {
        save("mutated", yes(1));
      }
      if ((eq(optional(request, str("op")), "removeCreatedRemote") ||
           eq(optional(request, str("op")), "removeDownload")) &&
          truth(optional(transfer, str("recreate")))) {
        method(state("inverse"), "push",
               zx_props("request", get(transfer, "recreate"), "success",
                        str("Redo"), "history", get(transfer, "history"),
                        "sourceRevision", get(transfer, "sourceRevision")));
      }

      write("status", join(zx_text(read("networkAction")),
                           zx_text(truth(skipped) ? join(str(" · Skipped: "),
                                                         zx_text(skipped))
                                                  : str(""))));
      if (((truth(request) && ((eq(get(request, "op"), "download") ||
                                eq(get(request, "op"), "upload")) ||
                               eq(get(request, "op"), "copyRemote"))) &&
           flag(request, "replace")) &&
          !(truth(hasToken(get(state, "changes"))))) {
        write("status", join(read("status"),
                             str(" · Undo unavailable for this replacement")));
      }
      if (flag(state, "historyIncomplete")) {
        write("status",
              join(read("status"), str(" · Undo unavailable for this move")));
      }
      Value follow = optional(transfer, str("follow"));
      if (truth(follow)) {
        Value target = at(get(state, "locations"), num(0));
        if (truth(optional(target, str("file"))) &&
            flag(follow, "folderTarget")) {
          // A folder-only command must never launch a linked document.
          write(
              "error",
              str("The server link points to a file. Choose Open to open it."));
        } else if (truth(optional(target, str("file")))) {
          method(state("transfers"), "push",
                 zx_props("request",
                          zx_props("op", str("openRemote"), "uri",
                                   get(target, "uri")),
                          "success",
                          join(str("Opened "), zx_text(get(target, "name")))));
        } else if (truth(optional(target, str("browse")))) {
          // A link back to an ancestor must not introduce a parent cycle.
          if (!(truth(at(host("mountedParents"), get(target, "uri")))) &&
              !same(get(target, "uri"), get(follow, "parent"))) {
            setAt(host("networkNames"), get(target, "uri"),
                  get(target, "name"));
            setAt(host("mountedParents"), get(target, "uri"),
                  get(follow, "parent"));
          }

          Value here = call(host("currentTab"));
          if (eq(get(follow, "folderTarget"), "window")) {
            call(host("openFolderBatch"), zx_list(get(target, "uri")), yes(1));
          } else if (eq(get(follow, "folderTarget"), "tab") ||
                     !flag(follow, "single")) {
            call(host("openFolderTab"), get(target, "uri"));
          } else if (same(get(here, "id"), get(follow, "tab")) &&
                     same(get(here, "cwd"), get(follow, "parent"))) {
            call(host("navigateTracked"), get(target, "uri"));
          }

        } else {
          write("error", str("The server link has no file or folder target"));
        }
      }

      if ((eq(optional(request, str("op")), "moveToServer") &&
           truth(call(host("isTrashPath"),
                      call(host("parentPath"), get(request, "source"))))) &&
          !truth(skipped)) {
        Value cleanup =
            call(host("filesystem"), zx_props("action", str("forget"), "path",
                                              get(request, "source")));
        if (!flag(cleanup, "ok")) {
          write("error",
                join(str("Moved to server, but could not remove the Trash "
                         "record. "),
                     zx_text(get(cleanup, "message"))));
        }
      }

      logTransfer(read("status"));
    } else if (truth(state("stoppingMove"))) {
      write("status",
            truth(state("replayDirection"))
                ? join(zx_text(read("networkAction")), str(" cancelled"))
                : str("Move cancelled"));
      if (!eq(get(state, "error"), "cancelled"))
        write("error", get(state, "message"));
      if (flag(state, "historyIncomplete")) {
        write("status",
              join(read("status"), str(" · Undo unavailable for this move")));
      }
      logTransfer(read("status"));
    } else {
      transferFailed(join(zx_text(get(state, "message")),
                          zx_text(flag(state, "historyIncomplete")
                                      ? str(" · Undo unavailable for this move")
                                      : str(""))),
                     yes(eq(get(state, "error"), "exists")),
                     get(state, "mergeable"), get(state, "replaceable"),
                     missing);
    }

    if (truth(state("stoppingMove"))) {
      if (truth(state("replayDirection"))) {
        Value remaining =
            method(state("transfers"), "slice",
                   flag(state, "ok") ? state("position")
                                     : num(numberOf(state("position")) - 1));
        if (length(remaining)) {
          rememberBatch(eq(state("replayDirection"), "undo") ? str("redo")
                                                             : str("undo"),
                        remaining);
        }
      }

      save("transfers", zx_array());
    }

    if (truth(state("changesServer")))
      write("networkRevision", num(numberOf(read("networkRevision")) + 1));
    if (truth(state("changesLocal")))
      call(host("localFilesChanged"));
    if (enabled("serverPaused") &&
        numberOf(state("position")) < length(state("transfers"))) {
      save("betweenItems", yes(1));
      return yes(1);
    }

    resetPause();
    write("networkAction", str(""));
    if (length(state("transfers")))
      nextTransfer();
    else if (!truth(state("interrupted")))
      finishServerHistory();

    return yes(1);
  }

  if ((((length(read("serverQueue")) && !enabled("discovery")) &&
        !truth(state("cancelling"))) &&
       !truth(state("measurement"))) &&
      (!flag(read("dialog"), "kind") ||
       eq(get(read("dialog"), "kind"), "operations"))) {
    save("transfers", at(read("serverQueue"), num(0)));
    removeServerBatch(num(0));
    save("position", num(0));
    nextTransfer();
    return yes(1);
  }

  if (truth(state("measurement"))) {
    // Paging changes the dialog object but keeps the same selection snapshot.
    if (flag(get(state("measurement"), "owner"), "propertySelection") &&
        same(get(get(state("measurement"), "owner"), "propertySelection"),
             get(read("dialog"), "propertySelection"))) {
      set(state("measurement"), "owner", read("dialog"));
    }
    if (!same(read("dialog"), get(state("measurement"), "owner"))) {
      if (flag(state("measurement"), "reading"))
        stopDiscovery();
      save("measurement", missing);
    } else if (flag(state("measurement"), "reading") ||
               (!enabled("discovery") && !truth(state("cancelling")))) {
      return tickMeasurement(state("measurement"));
    }
  }

  Value tab = call(host("currentTab"));
  Value results = optional(get(tab, "search"), str("remote"));
  Value path = get(tab, "cwd");
  Value primary =
      (truth(call(host("isNetwork"), path))
           ? path
           : (truth(call(host("isNetwork"), otherPath)) ? otherPath : str("")));
  Value secondary = yes(
      ((((((!truth(results) && truth(primary)) && !same(primary, otherPath)) &&
          truth(call(host("isNetwork"), otherPath))) &&
         same(state("visited"), primary)) &&
        same(state("revision"), read("networkRevision"))) &&
       same(optional(networkListing(primary), str("revision")),
            state("revision"))) &&
      !same(optional(networkListing(otherPath), str("revision")),
            state("revision")));
  Value uri = (truth(secondary) ? otherPath : primary);
  if (enabled("discovery") &&
      (!same(state("runningSearch"), results) ||
       (!truth(results) && !same(read("discovery"), uri)))) {
    stopDiscovery();
  }
  if (truth(state("cancelling"))) {
    Value state =
        call(host("desktopNetwork"), zx_props("op", str("pollNetwork")));
    if (flag(state, "ok") && flag(state, "pending"))
      return yes(0);
    save("cancelling", yes(0));
    write("discovery", str(""));
  }

  if (truth(results)) {
    save("visited", str(""));
    return searchMounted(tab, results);
  }

  if (!truth(uri)) {
    save("visited", str(""));
    return yes(0);
  }

  Value fresh = (truth(secondary)
                     ? yes(!same(read("discovery"), uri))
                     : yes(!same(state("visited"), uri) ||
                           !same(state("revision"), read("networkRevision"))));
  if (!truth(fresh) && !enabled("discovery"))
    return yes(0);
  if (!(flag(call(host("desktopCapabilities")), "network")))
    return yes(0);
  if (truth(fresh) && enabled("discovery")) {
    stopDiscovery();
    return yes(1);
  }

  save("visited", primary);
  save("revision", read("networkRevision"));
  if (truth(fresh))
    save("pages", zx_array());
  Value result =
      (truth(fresh)
           ? (truth(at(host("mountedParents"), uri))
                  ? call(host("desktopNetwork"),
                         zx_props("op", str("browseMounted"), "uri", uri,
                                  "pageSize", pageSize, "space",
                                  optionalSpace(
                                      get(call(host("desktopCapabilities")),
                                          "serverSpace"))))
                  : call(host("desktopNetwork"),
                         zx_props("op", str("browseNetwork"), "uri", uri)))
           : call(host("desktopNetwork"), zx_props("op", str("pollNetwork"))));
  // Keep the previous folder snapshot available while the next one is read.
  // Only sort and publish once, so entries stay still during selection.
  if ((flag(result, "ok") &&
       (!flag(result, "pending") || truth(at(host("mountedParents"), uri)))) &&
      truth(optional(get(result, "locations"), str("length")))) {
    {
      Value sequence = get(result, "locations");
      for (int i = 0; i < length(sequence); i++) {
        Value location = at(sequence, num(i));
        method(state("pages"), "push", location);
      }
    }
  }
  if (flag(result, "ok") && flag(result, "pending")) {
    write("discovery", uri);
    return fresh;
  }

  write("discovery", str(""));
  Value last = networkListing(uri);
  Value listing =
      (flag(result, "ok")
           ? zx_props("locations", state("pages"), "message", str(""))
           : zx_props("locations",
                      truth(last) ? get(last, "locations") : zx_array(),
                      "message", get(result, "message")));
  save("pages", zx_array());
  if (flag(result, "ok"))
    set(listing, "space", get(result, "space"));
  set(listing, "revision", state("revision"));
  remember(uri, listing);
  if ((truth(state("reveal")) &&
       same(get(state("reveal"), "tab"), get(tab, "id"))) &&
      same(get(state("reveal"), "parent"), uri)) {
    Value target = state("reveal");
    save("reveal", missing);
    if (flag(result, "ok") &&
        same(optional(get(tab, "remote"), str("focus")), get(target, "uri"))) {
      Value rows = networkRows(get(target, "pane"), tab, listing);
      Value index = revealedIndex(rows, target);
      if (numberOf(index) >= 0) {
        call(host("focus"),
             join(str("network-item-"), zx_text(get(target, "pane")), str("-"),
                  zx_text(index)));
      } else {
        markLocations(rows, str("unselect"), missing, missing, missing);
        write("error", str("The item is no longer in this folder"));
      }
    }
  }

  return yes(1);
}
