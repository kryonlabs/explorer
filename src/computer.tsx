import type { Element } from "ziran";
import { formatSize } from "./model";
import {
  devices,
  volumes,
  deviceBusy,
  deviceAction,
  ejectLabel,
  openDevice
} from "./devices";
import { busy, navigateTracked, homeDirectory, showTrash } from "./store";
import { activatePane, middleWindow } from "./navigation";
import { hasTrash } from "./capabilities";
import "./places.css";

export function Computer(props: { pane: number }): Element {
  const rows: Element[] = [];
  const paths = ["/"];
  function visit(path: string): void {
    activatePane(props.pane);
    navigateTracked(path);
  }
  for (let i = 0; i < devices.value.length; i++) {
    const device = devices.value[i];
    if (device.path) paths.push(device.path);
    rows.push(
      <div className="explorer-storage-row">
        <button
          className="explorer-storage-name"
          disabled={
            !device.path && !device.uri && (!device.canMount || deviceBusy.value)
          }
          pointerMiddle={true}
          onPointerDown={() => true}
          onPointerUp={(event) => {
            activatePane(props.pane);
            if (event.button === 0) openDevice(device, "current");
            else if (event.button === 1)
              openDevice(device, middleWindow.value ? "window" : "tab");
            return true;
          }}
          onClick={() => {
            activatePane(props.pane);
            openDevice(device, "current");
          }}
        >
          {device.name}
        </button>
        <span>{device.path || (device.mounted ? "Mounted" : "Not mounted")}</span>
        <button
          when={device.canUnmount}
          disabled={busy.value || deviceBusy.value}
          onClick={() => deviceAction(device, "unmount")}
        >
          Unmount
        </button>
        <button
          when={device.canEject}
          disabled={busy.value || deviceBusy.value}
          onClick={() => deviceAction(device, "eject")}
        >
          {ejectLabel(device)}
        </button>
      </div>
    );
  }
  const disks: Element[] = [];
  const mountedCount = paths.length;
  for (let i = 0; i < volumes.value.length; i++) {
    const v = volumes.value[i];
    if (v.path !== "/" && paths.indexOf(v.path) < 0) paths.push(v.path);
  }
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    let name = path === "/" ? "File System" : path;
    let details = "";
    for (let j = 0; j < volumes.value.length; j++) {
      const v = volumes.value[j];
      if (v.path !== path) continue;
      if (path !== "/") name = v.name;
      if (v.size > 0) details = formatSize(v.free) + " free of " + formatSize(v.size);
    }
    if (i > 0 && i < mountedCount) continue;
    disks.push(
      <div className="explorer-storage-row">
        <button
          className="explorer-storage-name"
          title={path}
          onClick={() => visit(path)}
        >
          {name}
        </button>
        <span>{details}</span>
      </div>
    );
  }
  return (
    <div
      className="explorer-storage"
      id={"explorer-files-" + props.pane}
      tabIndex={0}
      aria-label="Computer"
    >
      <h2>Computer</h2>
      <div className="explorer-storage-row">
        <button onClick={() => visit(homeDirectory)}>Home</button>
        <button
          when={hasTrash()}
          onClick={() => {
            activatePane(props.pane);
            showTrash();
          }}
        >
          Trash
        </button>
      </div>
      <h3>File systems</h3>
      {disks}
      <h3 when={rows.length > 0}>Devices</h3>
      {rows}
    </div>
  );
}
