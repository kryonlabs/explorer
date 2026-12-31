// Store bindings hold live signals, namespace jobs and server replay callbacks.
#include "controller.h"
#define truth zx_truth
#define yes zx_bool
#define numberOf zx_number
#define length zx_length
#define same zxv_equal
#define eq(a, s) same(a, str(s))
#define missing zxv_undefined()
#define push(a, v) method(a, "push", v)
#define at(a, i) get(a, num(i))
#define field(o, k) truth(get(o, k))
#define host(k) get(provider, k)
#define read(k) get(host(k), "value")
#define write(k, v) set(host(k), "value", v)
#define flag(k) truth(read(k))
#define state(k) get(privateState, k)
#define save(k, v) set(privateState, k, v)
static Value provider, privateState;
static Value configDirectory(void);
static Value optional(Value owner, Value key) {
  return truth(owner) ? get(owner, key) : missing;
}
Value serverPath(Value path);
Value searchSubfolders(void);
void toggleSearchSubfolders(void);
void localFilesChanged(void);
void editLocation(void);
Value currentTab(void);
static void commit(Value next, Value message, Value failure);
Value bookmarkLabel(Value path, Value compact);
void toggleBookmark(Value path);
static void saveBookmarks(void);
static Value withFields(Value tab, Value fields);
void disposeTab(Value tab);
static Value selectionKey(Value entry);
static Value applyDirectory(Value tab, Value directory);
void visitMounted(Value uri, Value name, Value parent);
Value isNetwork(Value path);
Value virtualName(Value path);
Value breadcrumbPaths(Value cwd);
static Value requireFolder(Value path);
Value isRecent(void);
Value refreshTab(Value tab);
static Value refreshAfterJob(Value tab);
Value tickTab(Value tab, Value time);
Value tickFilesystem(Value time);
Value selectionCount(Value selected);
void toggleStatusField(Value index);
Value listingMessage(Value tab);
Value listingTotals(void);
static void countEntry(Value totals, Value entry);
void countItem(Value totals, Value folder, Value file, Value size);
Value describeItems(Value totals, Value selected, Value scope, Value hidden,
                    Value single);
void reload(void);
Value resolvePath(Value base, Value input);
static Value childOf(Value cwd, Value child);
static Value movedTab(Value tab, Value cwd, Value back, Value forward);
void navigate(Value path, Value track);
void navigateTracked(Value path);
void jumpHistory(Value previous, Value distance);
void goBack(void);
void goForward(void);
void goUp(void);
void goHome(void);
void rememberClosed(Value tab);
Value canReopen(void);
void reopenTab(void);
void closeOtherTabs(void);
void moveTab(Value delta);
void openFolderTab(Value path);
Value prepareFolderTab(Value path);
void newTab(Value path, Value foreground);
static void appendTab(Value fresh, Value foreground);
void closeTab(Value index);
void switchTab(Value delta);
void selectTab(Value index);
static Value selectionTab(Value tab, Value selected, Value focusRow,
                          Value anchor);
void selectRemote(Value remote);
static void updateSelection(Value mode, Value index, Value ctrl, Value shift);
void selectAll(void);
void invertSelection(void);
void clearSelection(void);
void selectPattern(Value pattern, Value accents, Value sensitive);
void clickRow(Value index, Value ctrl, Value shift);
void moveFocus(Value delta, Value extend, Value ctrl);
void spaceToggle(void);
Value firstSelected(void);
Value selectedNames(void);
Value targetIndex(void);
Value selectedEntry(void);
Value entryPath(Value tab, Value entry);
void activate(Value index);
static Value followLink(Value entry, Value path);
void openPath(Value path);
void openSelectedFolders(Value windows);
Value canOpenWindow(Value path);
Value launchFolderWindow(Value path);
void openFolderBatch(Value paths, Value windows, Value confirmed);
static void openItems(Value items, Value handler);
static void offerOpen(Value request);
Value isLauncher(Value item);
void editLauncher(Value index);
static void editLauncherAt(Value path, Value item);
void chooseLauncherRename(Value edit);
static void askLauncher(Value item);
static Value executable(Value item);
Value canRun(Value index);
void askRun(Value index);
void confirmRun(Value inTerminal, Value trust);
void confirmOpen(void);
static void launchItems(Value request);
static void previewEntry(Value entry, Value path);
void previewFocused(void);
static Value digits(Value mode);
void editGroup(Value explicitItems);
static void changeGroup(Value current, Value value);
void editPermissions(Value explicitItems, Value remote);
void resetPermissionChanges(void);
Value mixedPermissions(void);
Value permissionMixed(Value bit);
static Value patchedMode(Value mode);
static Value correctedMode(Value mode);
Value permissionShortcut(void);
static Value adjustedMode(Value mode);
void adjustPermissions(void);
Value permissionSet(Value bit);
void togglePermission(Value bit);
static Value permissionMode(Value value);
Value permissionPreview(void);
Value permissionChanges(Value current, Value value);
static void stopProperties(void);
static Value tickProperties(void);
static Value linkDestination(Value entry, Value path);
void propertyPage(Value index);
static Value selectionParent(Value item, Value remoteItems);
static Value selectionKind(Value item);
void showSelectionProperties(Value selection, Value details, Value remoteItems);
void addApplicationDetails(Value lines, Value location);
void editPropertyName(Value entry, Value remote);
void showProperties(Value explicitItems);
Value iconSize(Value tab);
Value canExpand(Value tab, Value entry);
void toggleExpanded(Value index);
Value modeIndex(Value mode);
void setViewMode(Value mode);
Value canSortBy(Value mode);
void sortCommand(Value id);
void setSortMode(Value mode, Value descending);
void toggleHidden(void);
void changeZoom(Value direction);
Value targets(void);
Value validName(Value name);
Value createFolder(Value name, Value parent);
void createFile(Value name);
Value renamePreview(void);
static Value submitRename(Value pattern);
Value submitRenameNames(Value items, Value paths, Value names);
Value isTrashPath(Value path);
Value isTrash(void);
Value resolveTrash(void);
void showTrash(void);
static Value selectedTasks(Value action);
void removeFromRecent(void);
void trashSelected(void);
void restoreSelected(Value show);
void restoreToFolder(void);
static void submitRestoreTo(Value request, Value value);
void confirmTrashDrop(Value paths);
void askDelete(void);
void emptyTrash(void);
void copySelection(Value cut, Value branch);
static void beginTransfer(Value tasks, Value move, Value reveal);
static int resolveTransferReplay(Value job, Value key, Value item);
static Value availableCopy(Value batch, Value path, Value link,
                           Value directory);
void applyConflicts(Value keep);
void replaceConflict(Value all);
void mergeConflict(Value all);
static Value expandMerge(Value batch, Value prompt);
static Value conflictDetails(Value label, Value entry);
static void continueTransfer(void);
void confirmRestoreParents(void);
static void submitTransfer(Value batch);
void skipConflict(void);
void pastePaths(Value paths, Value cut, Value destination, Value link);
void sendSelection(Value items, Value paths, Value destination, Value link);
void transferSelection(Value destination, Value move);
static void duplicateOrLink(Value link);
void duplicateSelection(void);
void makeLink(void);
void toggleTemplateHelp(void);
void visitTemplates(void);
void confirmTemplates(void);
void chooseTemplate(void);
static void browseTemplates(Value path, Value offset);
void templatePage(Value direction);
void nameDocument(Value index);
Value canChooseApplication(void);
void selectGuestApplication(Value app);
static void askDefault(Value path, Value app);
void openWith(Value changeDefault, Value explicitItems);
void confirmDefault(void);
Value openTerminalHere(Value index);
static void openTerminalAt(Value path);
Value duplicateName(Value name, Value number);
static Value beginSearch(Value tab, Value query);
Value orderResults(Value tab);
static Value tickSearch(Value tab);
Value runSearch(Value query, Value recursive);
Value canImportBookmarks(void);
void importBookmarks(void);
void addBookmarks(void);
void addFolderBookmarks(Value folders);
void removeBookmark(Value index);
void moveBookmark(Value index, Value delta);
void renameBookmark(Value index, Value value);
Value insideTrash(Value path);
void openTreeMenu(Value x, Value y, Value path);
Value inspectFolder(Value path);
void sidebarFolderAction(Value id, Value branch);
void openContextMenu(Value x, Value y, Value index, Value scope,
                     Value remoteDocument);
void openWithApplication(Value path, Value handler);
void closeContextMenu(void);
void setMenuIndex(Value index);
void toggleSidebar(void);
void toggleMenubar(void);
void toggleLocationBar(Value mode);
void openPrompt(Value kind, Value initial, Value branch);
void openBookmarkRename(Value index);
void commitPrompt(Value value);
Value canSearchWithCatfish(void);
void searchWithCatfish(Value query);
Value pendingCapabilities(void);
static Value copyFields(Value dest, Value src) {
  Value keys = zxv_keys(src);
  for (int i = 0; i < length(keys); i++) {
    Value key = at(keys, i);
    set(dest, key, get(src, key));
  }
  return dest;
}
void bindStore(Value bindings) {
  provider = bindings;
  privateState = props("undo", array(), "redo", array(), "primary", array(),
                       "confirmed", array(), "direction", str(""));
  save("fileChanges", num(0));
  save("nextTabId", num(0));
  save("refreshFailure", str(""));
  save("trashFolder", str(""));
  save("commonBits", num(0));
  save("varyingBits", num(0));
  save("renameSources", array());
}
Value makeDialog(Value kind) {
  return props("kind", kind, "value", str(""), "index", num(0), "names",
               array(), "title", str(""), "lines", array(), "text", str(""),
               "note", str(""));
}
void openDialog(Value next) {
  write("dialog", next);
  Value inputs =
      str("location restoreTo folder file document permissions rename conflict "
          "search pattern bookmarkRename remoteName changeGroup");
  if (numberOf(method(inputs, "indexOf", get(next, "kind"))) >= 0)
    call(host("focus"), str("explorer-dialog-input"));
}
void closeDialog(void) {
  save("pendingTransfer", missing);
  stopProperties();
  write("dialog", makeDialog(str("")));
}
void openInfo(Value title, Value lines) {
  Value next = makeDialog(str("info"));
  set(next, "title", title);
  set(next, "lines", lines);
  write("dialog", next);
}
void showOperations(void) { write("dialog", makeDialog(str("operations"))); }
void recordOperation(Value record) {
  Value log = listOf(record), old = read("operations");
  for (int i = 0; i < length(old) && length(log) < 64; i++)
    push(log, at(old, i));
  write("operations", log);
}
// Local and server operations share one bounded, chronological timeline.
static Value tail(Value stack, int limit) {
  int start = length(stack) - limit;
  return method(stack, "slice", num(start > 0 ? start : 0));
}
void setUndoLimit(Value limit) {
  if (!same(limit, num(16)) && !same(limit, num(32)) && !same(limit, num(64)) &&
      !same(limit, num(128)))
    return;
  write("undoLimit", limit);
  save("undo", tail(state("undo"), numberOf(limit)));
  save("redo", tail(state("redo"), numberOf(limit)));
}
static void appendHistory(Value key, Value item) {
  Value stack = tail(state(key), numberOf(read("undoLimit")) - 1);
  push(stack, item);
  save(key, stack);
}
static Value historyLabel(Value verb, Value stack) {
  if (!length(stack))
    return str("");
  Value item = at(stack, length(stack) - 1), count = get(item, "count");
  // Translate only the presentation. Replay keeps the original action and count.
  Value label = zx_import("./sidebar-labels.c", "sidebarLabel");
  Value unit = str(same(count, num(1)) ? "item" : "items");
  return join(call(label, verb), str(" "), call(label, get(item, "action")),
              str(" ("), zx_text(count), str(" "), call(label, unit), str(")"));
}
static void updateHistory(void) {
  write("undoLabel", historyLabel(str("Undo"), state("undo")));
  write("redoLabel", historyLabel(str("Redo"), state("redo")));
}
void recordServerHistory(Value direction, Value item) {
  if (!truth(direction))
    save("redo", array());
  if (truth(item))
    appendHistory(str(eq(direction, "undo") ? "redo" : "undo"), item);
  updateHistory();
}
static Value verified(Value job) {
  return field(job, "verifiedBytes")
             ? join(str(" · Verified "),
                    call(host("formatSize"), get(job, "verifiedBytes")))
             : str("");
}
static Value jobProgress(Value job, Value label) {
  return join(label, str(" · "), zx_text(get(job, "completed")), str(" of "),
              zx_text(get(job, "total")), str(" · "),
              call(host("formatSize"), get(job, "bytes")), verified(job));
}
static void finishOperation(Value job, Value description) {
  Value results = get(job, "results"), committed = get(job, "committed"),
        errors = array(), paths = array();
  Value reversing = state("reversing"), direction = state("direction");
  int count = 0;
  for (int i = 0; i < length(results); i++) {
    Value result = at(results, i), path = get(result, "path"),
          dest = get(result, "destination");
    if (field(result, "committed"))
      count++;
    if (field(result, "ok") && truth(dest) && !same(path, dest))
      push(paths, dest);
    if (!same(get(result, "message"), missing) &&
        !eq(get(result, "error"), "cancelled"))
      push(errors, join(path, str(" — "), get(result, "message")));
  }
  if (truth(state("reveal"))) {
    save("reveal", yes(0));
    write("revealPaths", paths);
  }
  if (truth(reversing) && !truth(committed))
    appendHistory(direction, reversing);
  // One selected item can generate several inverse tasks.
  if (length(get(job, "inverse"))) {
    Value action = truth(reversing)
                       ? get(reversing, "action")
                       : at(method(description, "split", str(" · ")), 0);
    Value total = truth(reversing) && eq(get(job, "status"), "done")
                      ? get(reversing, "count")
                      : num(count ? count : 1);
    if (truth(reversing) && numberOf(total) > numberOf(state("replayCount")))
      total = state("replayCount");
    appendHistory(str(eq(direction, "undo") ? "redo" : "undo"),
                  props("local", job, "action", action, "count", total));
  }
  save("reversing", missing);
  if (!truth(direction) && numberOf(committed) > 0)
    save("redo", array());
  updateHistory();
  if (numberOf(committed) > 0) {
    localFilesChanged();
    Value tabs = read("tabs"), next = array();
    for (int i = 0; i < length(tabs); i++)
      push(next, refreshAfterJob(at(tabs, i)));
    for (int i = 0; i < length(next); i++) {
      Value dir = get(at(next, i), "directory");
      if (truth(dir) && !field(dir, "closed") && !eq(get(dir, "error"), ""))
        push(errors, get(dir, "error"));
    }
    write("tabs", next);
  }
  Value status = join(
      description, str(" · "), get(job, "status"), str(" · "),
      zx_text(committed),
      str(same(committed, num(1)) ? " item processed" : " items processed"),
      verified(job));
  write("status", status);
  write("error", length(errors) ? at(errors, 0) : str(""));
  Value first = at(results, 0), record = status;
  if (truth(first)) {
    record = join(record, str(" · "), get(first, "path"));
    if (field(first, "destination"))
      record = join(record, str(" → "), get(first, "destination"));
  }
  if (length(errors))
    record = join(record, str(" · "), at(errors, 0));
  recordOperation(record);
  if (length(errors) > 1 && !field(read("dialog"), "kind"))
    openInfo(description, errors);
}
static Value copyLabel(Value second) {
  return join(str("Copy · "), get(at(get(second, "tasks"), 0), "path"));
}
static void clearSecond(void) {
  save("second", missing);
  write("secondProgress", str(""));
  write("secondPaused", yes(0));
}
static void advanceSecond(void) {
  Value second = state("second");
  if (!truth(second))
    return;
  Value job = get(second, "job");
  if (eq(get(job, "status"), "running"))
    call(host("stepFileJob"), job, num(4));
  if (eq(get(job, "status"), "running")) {
    write("secondProgress", jobProgress(job, copyLabel(second)));
    return;
  }
  clearSecond();
  finishOperation(job, str("Copy"));
}
static void advanceOperation(void) {
  Value job = state("running");
  if (!truth(job))
    return;
  if (eq(get(job, "status"), "running"))
    call(host("stepFileJob"), job, num(truth(state("second")) ? 4 : 8));
  if (eq(get(job, "status"), "running")) {
    Value progress = jobProgress(job, state("description"));
    write("progress", progress);
    write("status", progress);
    return;
  }
  finishOperation(job, state("description"));
  Value second = state("second");
  save("running", truth(second) ? get(second, "job") : missing);
  save("primary", truth(second) ? get(second, "tasks") : array());
  write("busy", yes(truth(state("running"))));
  write("paused", read("secondPaused"));
  write("progress", read("secondProgress"));
  if (truth(second))
    save("description", copyLabel(second));
  clearSecond();
}
// Keep the original entry until conflict resolution has finished. A pending
// dialog may be cancelled or superseded by a newer history entry.
static void runReplay(Value key, Value item, Value job, int count) {
  Value stack = state(key);
  if (flag("busy") || flag("serverHistoryPending") || !length(stack) ||
      !same(at(stack, length(stack) - 1), item))
    return;
  save(key, method(stack, "slice", num(0), num(length(stack) - 1)));
  save("direction", key);
  save("description", str(eq(key, "undo") ? "Undo" : "Redo"));
  save("reversing", item);
  save("replayCount", num(count));
  save("running", job);
  write("busy", yes(1));
  advanceOperation();
}
static void reverseLast(int undoing, Value approved);
static void approveDownloads(Value request) {
  reverseLast(field(request, "undoing"), get(request, "item"));
}
static void reverseLast(int undoing, Value approved) {
  Value key = str(undoing ? "undo" : "redo"), stack = state(key);
  if (flag("busy") || flag("serverHistoryPending") || !length(stack) ||
      truth(state("pendingTransfer")))
    return;
  Value item = at(stack, length(stack) - 1);
  if (truth(approved) && !same(approved, item))
    return;
  if (!truth(approved) && field(item, "downloads") &&
      length(get(item, "downloads"))) {
    Value next = makeDialog(str("delete"));
    set(next, "title", str("Delete downloaded copies?"));
    set(next, "names", get(item, "downloads"));
    set(next, "confirmDownloads",
        bind(approveDownloads, props("undoing", yes(undoing), "item", item)));
    openDialog(next);
    return;
  }
  if (field(item, "server")) {
    save(key, method(stack, "slice", num(0), num(length(stack) - 1)));
    if (!truth(call(get(item, "server"), yes(undoing))))
      save(key, stack);
    updateHistory();
    return;
  }
  if (!field(item, "local"))
    return;
  Value job = call(host("reverseFileJob"), get(item, "local"));
  if (!resolveTransferReplay(job, key, item))
    runReplay(key, item, job, length(get(job, "tasks")));
}
void undo(void) { reverseLast(1, missing); }
void redo(void) { reverseLast(0, missing); }
static int overlaps(Value a, Value b) {
  return same(a, b) || truth(method(a, "startsWith", join(b, str("/")))) ||
         truth(method(b, "startsWith", join(a, str("/"))));
}
// Only independent copies can run concurrently. Replacements, moves and
// overlapping trees stay on the serial conflict-resolution path.
static int independentCopy(Value tasks) {
  Value primary = state("primary");
  if (same(read("copyMode"), num(0)) || !truth(state("running")) ||
      truth(state("second")) || !length(primary) ||
      length(primary) * length(tasks) > 4096)
    return 0;
  Value destinations = object();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i), to = get(task, "destination"),
          path = get(task, "path");
    if (!eq(get(task, "action"), "copy") || !truth(to) ||
        field(task, "replace") || field(destinations, to) || overlaps(to, path))
      return 0;
    set(destinations, to, yes(1));
    for (int j = 0; j < length(primary); j++) {
      Value other = at(primary, j), target = get(other, "destination");
      if (!eq(get(other, "action"), "copy") || !truth(target) ||
          field(other, "replace") || overlaps(target, to) ||
          overlaps(target, path) || overlaps(get(other, "path"), to))
        return 0;
    }
    if (field(
            call(host("filesystem"), props("action", str("stat"), "path", to)),
            "ok"))
      return 0;
  }
  return truth(call(host("allowParallelCopy"), primary, tasks));
}
static Value checkedTasks(Value tasks) {
  int direct = truth(call(host("directCopy"), yes(0)));
  if (!flag("verifyCopies") && !direct)
    return tasks;
  Value out = array();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i), action = get(task, "action");
    if (eq(action, "copy") || eq(action, "move")) {
      task = copyFields(object(), task);
      if (flag("verifyCopies"))
        set(task, "verify", yes(1));
      if (direct && !field(task, "replace"))
        set(task, "direct", yes(1));
    }
    push(out, task);
  }
  return out;
}
void startOperation(Value tasks, Value label, Value reveal) {
  if (truth(reveal))
    save("reveal", yes(1));
  if (flag("busy") || !length(tasks))
    return;
  save("description", label);
  save("direction", str(""));
  write("error", str(""));
  save("primary", eq(label, "Copy") ? tasks : array());
  save("running", call(host("startFileJob"), checkedTasks(tasks)));
  write("busy", yes(1));
  advanceOperation();
}
void cancelSecond(void) {
  if (truth(state("second"))) {
    call(host("cancelFileJob"), get(state("second"), "job"));
    advanceSecond();
  }
}
void pauseSecond(void) {
  if (truth(state("second")))
    write("secondPaused", yes(!flag("secondPaused")));
}
void cancelOperation(void) {
  if (truth(state("running"))) {
    call(host("cancelFileJob"), state("running"));
    advanceOperation();
  }
}
void togglePause(void) {
  if (flag("busy"))
    write("paused", yes(!flag("paused")));
}
void quitWindow(void) {
  if (truth(state("second")))
    call(host("cancelFileJob"), get(state("second"), "job"));
  if (truth(state("running")))
    call(host("cancelFileJob"), state("running"));
  for (int i = 0; i < length(read("tabs")); i++)
    disposeTab(at(read("tabs"), i));
  zxv_close();
}
void removeQueued(Value index) {
  Value kept = array(), queue = read("queued");
  for (int i = 0; i < length(queue); i++)
    if (!same(index, num(i)))
      push(kept, at(queue, i));
  write("queued", kept);
}
void prepareTransfer(Value tasks, Value move) {
  if (field(read("dialog"), "kind") || !length(tasks))
    return;
  if (!flag("busy") && !length(read("queued"))) {
    beginTransfer(tasks, move, yes(0));
    return;
  }
  // Freeze revisions now. Resolve conflicts only at the head of the queue.
  Value saved = array();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i);
    if (!field(task, "expected")) {
      Value path = get(task, "path"),
            source = call(host("filesystem"),
                          props("action", str("stat"), "path", path));
      if (!field(source, "ok") || !field(source, "entry") ||
          !field(get(source, "entry"), "revision")) {
        write("error", field(source, "ok") ? join(str("Cannot queue "), path)
                                           : get(source, "message"));
        return;
      }
      task = copyFields(object(), task);
      set(task, "expected", get(get(source, "entry"), "revision"));
    }
    push(saved, task);
  }
  if (!length(read("queued")) && independentCopy(saved)) {
    Value job = call(host("startFileJob"), checkedTasks(saved));
    save("second", props("job", job, "tasks", saved));
    advanceSecond();
    return;
  }
  Value waiting = method(read("queued"), "slice"),
        label = str(eq(get(at(tasks, 0), "action"), "link") ? "Create link"
                    : truth(move)                           ? "Move"
                                                            : "Copy");
  push(waiting, props("tasks", saved, "move", move, "label", label));
  write("queued", waiting);
}
Value tickOperations(void) {
  int changed = 0;
  if (truth(state("second")) && !flag("secondPaused")) {
    advanceSecond();
    changed = 1;
  }
  if (flag("busy") && !flag("paused")) {
    advanceOperation();
    changed = 1;
  } else if (!flag("busy") && length(read("queued")) &&
             !field(read("dialog"), "kind") && !flag("editingLocation") &&
             !flag("menuIndex") && !flag("context")) {
    Value next = at(read("queued"), 0);
    removeQueued(num(0));
    beginTransfer(get(next, "tasks"), get(next, "move"), yes(0));
    changed = 1;
  }
  return yes(changed);
}
void confirmRemoval(Value tasks, Value title) {
  if (!length(tasks) || flag("busy"))
    return;
  save("confirmed", tasks);
  Value next = makeDialog(str("delete")), names = array();
  set(next, "toTrash", yes(eq(get(at(tasks, 0), "action"), "trash")));
  set(next, "title", title);
  for (int i = 0; i < length(tasks); i++)
    push(names, get(at(tasks, i), "path"));
  set(next, "names", names);
  openDialog(next);
}
void confirmDelete(Value names) {
  Value tasks = state("confirmed");
  save("confirmed", array());
  if (!length(tasks) || length(tasks) != length(names))
    return;
  for (int i = 0; i < length(tasks); i++)
    if (!same(get(at(tasks, i), "path"), at(names, i)))
      return;
  startOperation(tasks,
                 str(eq(get(at(tasks, 0), "action"), "trash")
                         ? "Move to Trash"
                         : "Delete permanently"),
                 yes(0));
}

void guestChoice(Value paths, Value mode, Value previous, Value apps);
void guestDefaultResult(Value path, Value saved);
void guestProperties(Value lines, Value apps);
#include "store-guest.h"
#include "store-applications.h"
#include "store-bookmarks.h"
#include "store-files.h"
#include "store-initial.h"
#include "store-launch.h"
#include "store-listing.h"
#include "store-menus.h"
#include "store-navigation.h"
#include "store-permissions.h"
#include "store-prompts.h"
#include "store-properties.h"
#include "store-search.h"
#include "store-selection.h"
#include "store-status.h"
#include "store-tabs.h"
#include "store-templates.h"
#include "store-transfer.h"
#include "store-views.h"
#include "store-state.h"
