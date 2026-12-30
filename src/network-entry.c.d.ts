import type { NetworkLocation } from "ziran/desktop/desktop";
import type { Entry } from "./model";
export function serverEntry(item: NetworkLocation): Entry;
export function networkIcon(item: NetworkLocation, mounted: boolean): string;
