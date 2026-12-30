export {
  localFilePath, serverAddress, mountedTrail, bookmarkAddress, gtkBookmarks, userFolders
} from "./locations.c";

export function encodeSegment(value: string): string {
  return encodeURIComponent(value);
}
