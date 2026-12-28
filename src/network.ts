import { signal } from "ziran";
import { desktopCapabilities, desktopNetwork } from "ziran/desktop/desktop";
import type { NetworkLocation } from "ziran/desktop/desktop";
import {
  currentTab,
  isNetwork,
  networkRevision,
  navigateTracked,
  networkNames
} from "./store";
import { enterLocation } from "./devices";

export const discovery = signal("");
type Listing = { locations: NetworkLocation[]; message: string };
const cache = signal<Record<string, Listing>>({});
let visited = "";
let revision = -1;
let cancelling = false;
export function networkListing(uri: string): Listing | undefined {
  return cache.value[uri];
}
export function openLocation(item: NetworkLocation): void {
  if (item.browse) {
    networkNames[item.uri] = item.name;
    navigateTracked(item.uri);
  } else enterLocation(item.uri);
}
export function stopDiscovery(): void {
  if (!discovery.value || cancelling) return;
  const reply = desktopNetwork({ op: "cancelNetwork" });
  cancelling = reply.ok && reply.pending;
  if (!cancelling) discovery.value = "";
}
export function tickNetwork(): boolean {
  const path = currentTab().cwd;
  const uri = isNetwork(path) ? path : "";
  if (discovery.value && discovery.value !== uri) stopDiscovery();
  if (cancelling) {
    const state = desktopNetwork({ op: "pollNetwork" });
    if (state.ok && state.pending) return false;
    cancelling = false;
    discovery.value = "";
  }
  if (!uri) {
    visited = "";
    return false;
  }
  const fresh = visited !== uri || revision !== networkRevision.value;
  if (!fresh && !discovery.value) return false;
  if (!desktopCapabilities().network) return false;
  if (fresh && discovery.value) {
    stopDiscovery();
    return true;
  }
  visited = uri;
  revision = networkRevision.value;
  const result = fresh
    ? desktopNetwork({ op: "browseNetwork", uri })
    : desktopNetwork({ op: "pollNetwork" });
  if (result.ok && result.pending) {
    discovery.value = uri;
    return fresh;
  }
  discovery.value = "";
  const last = networkListing(uri);
  const listing: Listing = result.ok
    ? { locations: result.locations, message: "" }
    : { locations: last ? last.locations : [], message: result.message };
  cache.value = { ...cache.value, [uri]: listing };
  return true;
}
