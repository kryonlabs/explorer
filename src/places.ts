import { signal } from "ziran";
import { homeDirectory, userFolder, RECENT } from "./store";

export const PLACES = [
  { name: "Home", path: homeDirectory },
  { name: "Desktop", path: userFolder("DESKTOP", "Desktop") },
  { name: "Documents", path: userFolder("DOCUMENTS", "Documents") },
  { name: "Downloads", path: userFolder("DOWNLOAD", "Downloads") },
  { name: "Music", path: userFolder("MUSIC", "Music") },
  { name: "Pictures", path: userFolder("PICTURES", "Pictures") },
  { name: "Videos", path: userFolder("VIDEOS", "Videos") }
];

export const sidebarPlaces = [
  ...PLACES,
  { name: "Trash", path: "trash:///" },
  { name: "Recent", path: RECENT }
];
export const visiblePlaces = signal(sidebarPlaces.map(() => true));
export function togglePlace(index: number): void {
  visiblePlaces.value = visiblePlaces.value.map((shown, i) =>
    i === index ? !shown : shown
  );
}
