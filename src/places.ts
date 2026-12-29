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

const placeIcons = [
  "user-home",
  "user-desktop",
  "folder-documents",
  "folder-download",
  "folder-music",
  "folder-pictures",
  "folder-videos"
];
export function placeIcon(path: string): string {
  for (let i = 0; i < PLACES.length; i++) {
    if (PLACES[i].path === path) return placeIcons[i];
  }
  return "";
}
