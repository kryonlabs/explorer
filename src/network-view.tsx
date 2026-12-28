import type { Element } from "ziran";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { activatePane, paneTab } from "./navigation";
import { formatSize } from "./model";
import { mountedParents, virtualName, reload } from "./store";
import { connectServer, deviceBusy } from "./devices";
import {
  networkAction,
  remoteName,
  newFolderHere,
  pasteHere,
  discovery,
  networkListing,
  openLocation,
  stopDiscovery
} from "./network";
export function Network(props: { pane: number }): Element {
  const path = paneTab(props.pane).cwd;
  const listing = networkListing(path);
  const mounted = !!mountedParents[path];
  const working = !!networkAction.value || !!discovery.value;
  const available = desktopCapabilities().network;
  const rows: Element[] = [];
  if (listing)
    for (let i = 0; i < listing.locations.length; i++) {
      const item = listing.locations[i];
      rows.push(
        <div className="explorer-storage-row">
          <button
            className="explorer-storage-name"
            title={item.uri}
            disabled={
              item.file
                ? !!networkAction.value || !!discovery.value
                : !item.browse && deviceBusy.value
            }
            onClick={() => {
              activatePane(props.pane);
              openLocation(item);
            }}
          >
            {item.name}
          </button>
          <span>
            {item.file
              ? "Save to Downloads · " + formatSize(item.size || 0)
              : item.browse
                ? "Browse"
                : "Connect"}
          </span>
          <button
            when={mounted}
            disabled={working}
            onClick={() => {
              activatePane(props.pane);
              remoteName(item);
            }}
          >
            Rename…
          </button>
        </div>
      );
    }
  return (
    <div
      className="explorer-storage"
      id={"explorer-files-" + props.pane}
      tabIndex={0}
      aria-label="Network"
    >
      <h2>{virtualName(path)}</h2>
      <div className="explorer-storage-row">
        <button
          when={!mounted}
          disabled={!desktopCapabilities().devices || deviceBusy.value}
          onClick={() => {
            activatePane(props.pane);
            connectServer();
          }}
        >
          Connect to Server…
        </button>
        <button
          when={available && !networkAction.value && discovery.value !== path}
          onClick={() => {
            activatePane(props.pane);
            reload();
          }}
        >
          Refresh
        </button>
        <button
          when={mounted}
          disabled={working}
          onClick={() => {
            activatePane(props.pane);
            newFolderHere();
          }}
        >
          New folder
        </button>
        <button
          when={mounted}
          disabled={working}
          onClick={() => {
            activatePane(props.pane);
            pasteHere();
          }}
        >
          Paste files
        </button>
        <button when={!!networkAction.value} onClick={stopDiscovery}>
          Cancel operation
        </button>
        <button when={discovery.value === path} onClick={stopDiscovery}>
          Stop discovery
        </button>
      </div>
      {rows}
      <p when={!available}>Network browsing requires desktop filesystem access.</p>
      <p when={!!listing && !!listing.message}>{listing ? listing.message : ""}</p>
      <p
        when={
          !!listing && !listing.message && rows.length === 0 && discovery.value !== path
        }
      >
        {mountedParents[path] ? "This folder is empty." : "No network locations found."}
      </p>
    </div>
  );
}
