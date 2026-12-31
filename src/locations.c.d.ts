export function localFilePath(uri: string): string;
export function serverAddress(uri: string): boolean;
export function mountedTrail(
  uri: string,
  devices: { uri?: string; name: string }[]
): { uri: string; name: string }[];
export function bookmarkAddress(path: string): boolean;
export function gtkBookmarks(text: string): { path: string; label: string }[];
export function userFolders(text: string, home: string): Record<string, string>;
export function encodeSegment(value: string): string;
