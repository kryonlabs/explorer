import { homeDirectory } from "./store";
import { joinPath } from "./model";

export const PLACES = [
  { name: "Home", path: homeDirectory },
  { name: "Desktop", path: joinPath(homeDirectory, "Desktop") },
  { name: "Documents", path: joinPath(homeDirectory, "Documents") },
  { name: "Downloads", path: joinPath(homeDirectory, "Downloads") },
  { name: "Music", path: joinPath(homeDirectory, "Music") },
  { name: "Pictures", path: joinPath(homeDirectory, "Pictures") },
  { name: "Videos", path: joinPath(homeDirectory, "Videos") }
];
