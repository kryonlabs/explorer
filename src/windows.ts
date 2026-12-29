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
  return requestClose(false, false);
}
function requestClose(all: boolean, confirmed: boolean): boolean {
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
    request.value = all ? "all" : "";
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
  closeWindows(request.value === "all", request.index === tabCount());
}
export function closeWindows(all: boolean, confirmed = false): void {
  if (!requestClose(all, confirmed)) return;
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
export function tickWindows(time: number): boolean {
  if (time - last < 100) return false;
  last = time;
  trackSize(time);
  if (enabled === undefined) enabled = desktopCapabilities().windowGroup;
  if (!enabled) return false;
  const event = pollWindows({ op: "pollWindows" });
  if (!event.ok) {
    enabled = false;
    return false;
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
  closeWindows(false);
  return true;
}
