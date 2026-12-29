import { trackSize } from "./geometry";
import {
  desktopCapabilities,
  desktopRequest,
  pollWindows
} from "ziran/desktop/desktop";
import { deviceBusy } from "./devices";
import { networkAction } from "./network";
import {
  currentTab,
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
import { preferencesOpen, fullTitle } from "./preferences";
import { marksOpen } from "./marks";
import { bulkOpen } from "./bulk";
import { imagePreview } from "./artwork";

export function explorerTitle(): string {
  const path = currentTab().cwd;
  const folder = isTrash()
    ? "Trash"
    : virtualName(path) ||
      (fullTitle.value ? path : path === "/" ? "File System" : baseName(path));
  return folder + " — Explorer";
}
function working(): boolean {
  return (
    busy.value || queued.value.length > 0 || deviceBusy.value || !!networkAction.value
  );
}
export function mayCloseWindow(): boolean {
  if (working()) {
    error.value = "Finish or cancel the current operation before closing this window";
    return false;
  }
  trackSize(0, true);
  return true;
}
export function closeWindows(all: boolean): void {
  if (!mayCloseWindow()) return;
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
  quitWindow();
  return true;
}
