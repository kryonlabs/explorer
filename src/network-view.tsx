import type { Element } from "ziran";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { activatePane, paneTab } from "./navigation";
import { virtualName, reload } from "./store";
import { connectServer, deviceBusy } from "./devices";
import { discovery, networkListing, openLocation, stopDiscovery } from "./network";
export function Network(props: { pane: number }): Element {
  const path = paneTab(props.pane).cwd;
  const listing = networkListing(path);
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
            disabled={!item.browse && deviceBusy.value}
            onClick={() => {
              activatePane(props.pane);
              openLocation(item);
            }}
          >
            {item.name}
          </button>
          <span>{item.browse ? "Browse" : "Connect"}</span>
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
          disabled={!desktopCapabilities().devices || deviceBusy.value}
          onClick={() => {
            activatePane(props.pane);
            connectServer();
          }}
        >
          Connect to Server…
        </button>
        <button
          when={available && discovery.value !== path}
          onClick={() => {
            activatePane(props.pane);
            reload();
          }}
        >
          Refresh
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
        No network locations found.
      </p>
    </div>
  );
}
