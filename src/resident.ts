import { desktopCapabilities, pollWindows } from "ziran/desktop/desktop";
import { setWindowVisible, trayCapabilities } from "ziran/tray/tray";

// Only an explicit --daemon launch may withdraw the last window. Require
// a working session channel so the hidden process can always receive --quit.
let resident = false;
let hidden = false;
export function beginResident(): boolean {
  if (
    !desktopCapabilities().windowGroup ||
    !trayCapabilities().window ||
    !pollWindows({ op: "pollWindows" }).ok
  )
    return false;
  resident = true;
  return withdraw();
}
export function withdraw(): boolean {
  if (!resident || !setWindowVisible(false).ok) return false;
  hidden = true;
  return true;
}
export function sleeping(): boolean {
  return hidden;
}
export function wake(): void {
  if (hidden && setWindowVisible(true).ok) hidden = false;
}
