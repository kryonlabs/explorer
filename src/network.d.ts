import type { NetworkRequest, NetworkLocation } from "ziran/desktop/desktop";
export type ServerSpace = { size: number; free: number };
export type Listing = {
  locations: NetworkLocation[];
  message: string;
  revision?: number;
  space?: ServerSpace;
};
export type ConflictChoice = "skip" | "keep" | "replace" | "merge";
export type Transfer = {
  request: NetworkRequest;
  success: string;
  history?: { action: string };
  follow?: {
    tab: string;
    parent: string;
    single: boolean;
    folderTarget?: "tab" | "window";
  };
  choice?: ConflictChoice;
  templateRevision?: string;
  recreate?: NetworkRequest;
  localReplacement?: boolean;
  sourceRevision?: string;
  original?: string;
  attempt?: number;
  nestedChoice?: "replace" | "skip" | "keep";
  lastChild?: string;
  childAttempt?: number;
};

export type NetworkState = {
  serverPaused: { value: boolean };
  networkAction: { value: string };
  discovery: { value: string };
  serverQueue: { value: Transfer[][] };
};
