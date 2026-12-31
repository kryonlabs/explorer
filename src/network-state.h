#include "controller-host.h"
#include "desktop-client.h"
#include "state-access.h"
#define share(key) set(provider, key, get(shared, key))

// Resolve providers once. Signals and mutable maps are shared by every caller.
Value initializeNetwork(void) {
  if (truth(provider))
    return provider;
  bindNetwork(zx_object());
  Value shared = call(zx_import("./store-core.c", "initializeStore"));
  call(zx_import("./server-preview.c", "previewSignal"));
  share("addAllocation");
  share("appendSizes");
  share("baseName");
  share("chooseHandler");
  share("decodeURIComponent");
  share("desktopCapabilities");
  share("dialog");
  share("directCopy");
  share("error");
  share("filesystem");
  share("focus");
  share("formatSize");
  share("isHidden");
  share("matchSelectionPattern");
  share("modifiedLabel");
  share("mountedParents");
  share("networkNames");
  share("networkRevision");
  share("parentPath");
  share("permissions");
  share("planRenames");
  share("promptValue");
  share("renameSelection");
  share("searchMatches");
  share("serverHistoryPending");
  share("sortedEntries");
  share("status");
  share("statusFields");
  share("verifyServerCopies");
  provide("./devices.c", "enterLocation");
  set(provider, "caseSensitive", modelField("caseSensitive"));
  set(provider, "foldersFirst", modelField("foldersFirst"));
  provide("./network-rules.c", "canEditServerPermissions");
  provide("./network-rules.c", "canTrashItems");
  provide("./network-rules.c", "hasMoveHistory");
  provide("./network-rules.c", "historyAction");
  provide("./network-rules.c", "pausable");
  provide("./network-rules.c", "selectedLocations");
  provide("./network-rules.c", "transferPath");
  provide("./selection.c", "remoteSelection");
  provide("./server-preview.c", "cancelPreview");
  provide("./server-preview.c", "previewPending");
  provide("./server-preview.c", "serverDimensions");
  provide("./network-entry.c", "serverEntry");
  provide("./server-preview.c", "tickPreview");
  provide("./server-preview.c", "tickServerItems");
  provide("./store-core.c", "addApplicationDetails");
  provide("./store-core.c", "addFolderBookmarks");
  provide("./store-core.c", "closeDialog");
  provide("./store-core.c", "countItem");
  provide("./store-core.c", "currentTab");
  provide("./store-core.c", "describeItems");
  provide("./store-core.c", "duplicateName");
  provide("./store-core.c", "editPermissions");
  provide("./store-core.c", "editPropertyName");
  provide("./store-core.c", "entryPath");
  provide("./store-core.c", "isNetwork");
  provide("./store-core.c", "isTrashPath");
  provide("./store-core.c", "listingTotals");
  provide("./store-core.c", "localFilesChanged");
  provide("./store-core.c", "makeDialog");
  provide("./store-core.c", "navigateTracked");
  provide("./store-core.c", "openContextMenu");
  provide("./store-core.c", "openDialog");
  provide("./store-core.c", "openFolderBatch");
  provide("./store-core.c", "openFolderTab");
  provide("./store-core.c", "openInfo");
  provide("./store-core.c", "openPrompt");
  provide("./store-core.c", "pastePaths");
  provide("./store-core.c", "permissionChanges");
  provide("./store-core.c", "recordOperation");
  provide("./store-core.c", "recordServerHistory");
  provide("./store-core.c", "runSearch");
  provide("./store-core.c", "selectRemote");
  provide("./store-core.c", "showSelectionProperties");
  provide("./store-core.c", "targets");
  provide("./store-core.c", "userFolder");
  provide("./store-core.c", "validName");
  provide("./store-core.c", "visitMounted");
  provide("ziran/clipboard/clipboard", "readLocations");
  provide("ziran/clipboard/clipboard", "writeLocations");
  set(provider, "desktopNetwork", desktopOperation("desktopNetwork"));
  set(provider, "serverBytes", zx_signal(num(0)));
  set(provider, "serverPaused", zx_signal(yes(0)));
  set(provider, "networkAction", zx_signal(str("")));
  set(provider, "discovery", zx_signal(str("")));
  set(provider, "cache", zx_signal(zx_object()));
  set(provider, "serverQueue", zx_signal(zx_array()));
  return provider;
}

Value networkValue(Value key) { return get(initializeNetwork(), key); }
