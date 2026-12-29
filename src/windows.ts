import { sleeping, withdraw } from "./resident";
import { paneTabs, split } from "./navigation";
import { trackSize } from "./geometry";
import {
  desktopCapabilities,
  desktopRequest,
  pollWindows
} from "ziran/desktop/desktop";
import { deviceBusy } from "./devices";
import { serverQueue, networkAction } from "./network";
import {
  currentTab,
  makeDialog,
  openDialog,
  closeDialog,
  insideTrash,
  isTrash,
  virtualName,
  busy,
  queued,
  editingLocation,
  dialog,
  context,
  menuIndex,
  error,
  quitWindow
} from "./store";
import { baseName } from "./model";
import { preferencesOpen, fullTitle, titleSuffix, confirmClose } from "./preferences";
import { marksOpen } from "./marks";
import { bulkOpen } from "./bulk";
import { imagePreview } from "./artwork";

export function explorerTitle(): string {
  const path = currentTab().cwd;
  const folder = isTrash()
    ? "Trash"
    : virtualName(path) ||
      (fullTitle.value ? path : path === "/" ? "File System" : baseName(path));
  return titleSuffix.value ? folder + " — Explorer" : folder;
}
function working(): boolean {
  return (
    busy.value ||
    queued.value.length > 0 ||
    deviceBusy.value ||
    serverQueue.value.length > 0 ||
    !!networkAction.value
  );
}
function tabCount(): number {
  return paneTabs(0).length + (split.value ? paneTabs(1).length : 0);
}
export function mayCloseWindow(): boolean {
  return requestClose(false, false) && !withdraw();
}
function requestClose(all: boolean, confirmed: boolean, exiting = false): boolean {
  if (working()) {
    error.value = "Finish or cancel the current operation before closing this window";
    return false;
  }
  if (
    dialog.value.kind ||
    preferencesOpen.value ||
    bulkOpen.value ||
    marksOpen.value ||
    imagePreview.value ||
    editingLocation.value
  )
    return false;
  const count = tabCount();
  if (confirmClose.value && !confirmed && count > 1) {
    const request = makeDialog("closeWindow");
    request.title = all ? "Close all windows?" : "Close this window?";
    request.text = "This window has " + count + " open tabs.";
    request.index = count;
    request.value = all ? "all" : exiting ? "exit" : "";
    openDialog(request);
    return false;
  }
  trackSize(0, true);
  return true;
}
export function confirmWindowClose(): void {
  const request = dialog.value;
  if (request.kind !== "closeWindow") return;
  closeDialog();
  if (request.value === "exit") {
    if (requestClose(false, request.index === tabCount(), true)) quitWindow();
  } else closeWindows(request.value === "all", request.index === tabCount());
}
export function closeWindows(all: boolean, confirmed = false): void {
  if (!requestClose(all, confirmed)) return;
  if (!all && withdraw()) return;
  if (all) {
    const result = desktopRequest({ op: "closeWindows" });
    if (!result.ok) {
      error.value = result.message;
      return;
    }
  }
  quitWindow();
}
let enabled: boolean | undefined;
let last = -100;
let directoryListener: ((path: string) => void) | undefined;
let lastDirectory: string | undefined;

export function onDirectoryChanged(listener: (path: string) => void): void {
  directoryListener = listener;
  lastDirectory = undefined;
}

export function tickWindows(time: number): boolean {
  // Embedded hosts track the active tab independently of desktop window polling.
  if (directoryListener) {
    const path = currentTab().cwd;
    if (path !== lastDirectory) {
      lastDirectory = path;
      directoryListener(path.startsWith("/") && !insideTrash(path) ? path : "");
    }
  }
  if (time - last < 100) return false;
  last = time;
  if (!sleeping()) trackSize(time);
  if (enabled === undefined) enabled = desktopCapabilities().windowGroup;
  if (!enabled) return false;
  const event = pollWindows({ op: "pollWindows" });
  if (!event.ok) {
    if (sleeping()) quitWindow();
    enabled = false;
    return false;
  }
  if (event.closeRequested && sleeping()) {
    quitWindow();
    return true;
  }
  // Consume the request immediately. A busy window must not close later when an edit ends.
  if (
    !event.closeRequested ||
    working() ||
    dialog.value.kind ||
    editingLocation.value ||
    context.value ||
    menuIndex.value ||
    preferencesOpen.value ||
    marksOpen.value ||
    bulkOpen.value ||
    imagePreview.value
  )
    return false;
  if (requestClose(false, false, true)) quitWindow();
  return true;
}
