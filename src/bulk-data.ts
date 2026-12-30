import { readData, writeData } from "ziran";
export function lastRenamer() {
  return readData("explorer", "last-renamer", "Number");
}
export function saveRenamer(mode: string) {
  writeData("explorer", "last-renamer", mode);
}
