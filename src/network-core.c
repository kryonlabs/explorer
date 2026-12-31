#ifndef NETWORK_TEST
#include <zx.h>
#define str(s) zx(s)
#define num(n) zx(n)
#define get zx_get
#define set zx_set
#define at zx_get
#define setAt zx_set
#define call zx_call
#define method zx_method
#define join zx_join
#endif
#define truth zx_truth
#define yes zx_bool
#define numberOf zx_number
#define length zx_length
#define same zxv_equal
#define eq(a, b) same(a, str(b))
#define missing zxv_undefined()
#define push(a, b) method(a, "push", b)
#define flag(a, b) truth(get(a, b))
#define host(key) get(provider, key)
#define state(key) get(controller, key)
#define save(key, value) set(controller, key, value)
#define read(key) get(host(key), "value")
#define write(key, value) set(host(key), "value", value)
#define enabled(key) truth(read(key))
#define activeTransfer()                                                       \
  at(state("transfers"), num(numberOf(state("position")) - 1))
#define pageSize num(512)
#define missingRevision                                                        \
  str("Refresh the server folder and select the items again.")

// One controller per application. Keep shared signals on the provider and
// retain private queues and listing snapshots across ticks here.
static Value provider, controller;
void bindNetwork(Value bindings) {
  provider = bindings;
  controller = zx_object();
  save("recentFolders", zx_array());
  save("sorted", zx_array());
  save("visited", str(""));
  save("revision", num(-1));
  save("pages", zx_array());
  save("transfers", zx_array());
  save("position", num(0));
  save("inverse", zx_array());
  save("replayDirection", str(""));
}
static Value optional(Value owner, Value key) {
  return truth(owner) ? at(owner, key) : missing;
}
static Value optionalSpace(Value available) {
  return truth(available) ? available : missing;
}
static int hasKey(Value owner, Value key) {
  return numberOf(method(zxv_keys(owner), "indexOf", key)) >= 0;
}
static Value keyed(Value key, Value value) {
  Value out = zx_object();
  setAt(out, key, value);
  return out;
}
static Value appended(Value items, Value item) {
  Value out = method(items, "slice", num(0));
  push(out, item);
  return out;
}
static void copyFields(Value dest, Value source) {
  Value keys = zxv_keys(source);
  for (int i = 0; i < length(keys); i++) {
    Value k = at(keys, num(i));
    setAt(dest, k, at(source, k));
  }
}
static Value updated(Value source, Value fields) {
  Value out = zx_object();
  copyFields(out, source);
  copyFields(out, fields);
  return out;
}

Value canPauseServer(void);
Value toggleServerPause(void);
static Value resetPause(void);
static Value remember(Value uri, Value listing);
Value networkRows(Value pane, Value tab, Value listing);
Value networkListing(Value uri);
Value serverSpace(Value uri);
Value currentListing(Value uri);
Value removeServerBatch(Value index);
Value replayServer(Value batch, Value undoing);
static Value rememberBatch(Value direction, Value batch);
static Value finishServerHistory(void);
static Value localTransferName(Value path);
static Value collectInverse(Value request, Value changes, Value item);
static Value beginRemote(Value request, Value success);
Value newFolderHere(void);
Value newFileHere(void);
Value remoteName(Value item, Value file, Value parent);
Value renameRemote(Value item, Value name);
Value serverRenamePath(Value uri);
Value submitServerRenames(Value selection, Value uris, Value names,
                          Value revision);
Value submitRemotePrompt(Value pane);
static Value written(void);
Value serverProgress(void);
static Value logTransfer(Value result);
static Value destinationName(Value request);
static Value applyChoice(Value item, Value mergeable, Value replaceable);
static Value askNested(Value conflict);
static Value answerNested(Value action, Value all);
Value repeatServerChoice(Value choice, Value all);
static Value transferFailed(Value message, Value exists, Value mergeable,
                            Value replaceable, Value expired);
Value renameServerTransfer(void);
Value skipServerFailure(void);
static Value nextTransfer(void);
static Value startTransfers(Value batch);
Value uploadFiles(Value uri, Value paths, Value move);
Value downloadFiles(Value items, Value directory, Value move);
static Value selectedLocations(Value tab, Value rows);
Value mountedListingMessage(Value pane);
Value markLocations(Value rows, Value mode, Value index, Value ctrl,
                    Value shift);
static Value countRemote(Value job, Value item);
static Value measureRemote(Value items);
static Value tickMeasurement(Value job);
static Value publishMeasurement(Value job);
Value remoteMenu(Value pane, Value x, Value y, Value index);
Value remoteTrashAvailable(Value pane);
Value chooseRemoteApplication(Value items, Value changeDefault);
Value editServerPermissions(Value items);
Value remoteCommand(Value pane, Value command);
Value deleteRemoteItems(Value items, Value toTrash);
Value makeServerLinks(Value items, Value folder);
static Value transferOnServer(Value items, Value destination, Value move);
Value transferRemote(Value pane, Value destination, Value move);
Value pasteHere(Value destination, Value server);
Value pasteLocations(Value paths, Value destination, Value cut, Value server,
                     Value selection);
Value openRemoteTab(Value item, Value parent);
Value openServerItems(Value items, Value confirmed, Value handler,
                      Value folderTarget);
static Value showRemoteLink(Value item);
Value openLocation(Value item);
static Value resultParent(Value item, Value root);
Value stopRemoteSearch(void);
static Value searchMounted(Value tab, Value results);
Value stopDiscovery(void);
Value tickNetwork(Value otherPath, Value inspect, Value pane,
                  Value visibleItems);
static Value tickListing(Value otherPath);
#include "network-clipboard.h"
#include "network-commands.h"
#include "network-conflicts.h"
#include "network-history.h"
#include "network-listing.h"
#include "network-poll.h"
#include "network-properties.h"
#include "network-requests.h"
#include "network-search.h"
#include "network-transfers.h"
#include "network-state.h"
