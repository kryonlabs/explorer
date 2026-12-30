const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const run = process.argv[2] && (input => JSON.parse(execFileSync(process.argv[2], [input], { encoding: "utf8" })));
const tab = { id: "a", cwd: "/" }, requests = [], visits = [];
const signals = values => Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));
const state = signals({ devices: [], volumes: [], deviceMenu: 1, deviceBusy: false,
  deviceError: "", hiddenDevices: [], automount: false, volumeManager: false });
const store = {
  ...signals({ error: "", status: "", locationText: "", busy: false, linkedAddress: "" }),
  COMPUTER: "computer:///", NETWORK: "network:///", mountedParents: {}, networkNames: {},
  currentTab: () => tab, virtualName: path => path === "computer:///",
  navigateTracked: path => { tab.cwd = path; }, goHome: () => { tab.cwd = "/"; },
  openFolderTab: path => visits.push(["tab", path]),
  launchFolderWindow: path => { visits.push(["window", path]); return { ok: true }; },
  editLocation() {}, showTrash: () => visits.push(["trash"]),
  openPath: path => visits.push(["open", path])
};
let plugged = [], polls = 0;
const host = {
  desktopCapabilities: () => ({ devices: true, volumes: true, network: true }),
  desktopDevices: () => ({ ok: true, devices: plugged }),
  desktopVolumes: () => ({ ok: true, volumes: [{ path: "/", free: 100 }, { path: "/disk", name: "Disk", free: 200 }] }),
  desktopDevice(r) {
    requests.push(r);
    return { ok: true, pending: r.op === "connect", path: "/disk" };
  },
  desktopRequest(r) { if (r.op === "pollVolumeManager") polls++; return { ok: false, message: "Unavailable" }; },
  formatSize: n => `${n} bytes`, serverAddress: uri => uri.startsWith("dav://") && !uri.includes("@"),
  localFilePath: uri => uri === "file:///disk" ? "/disk" : ""
};
const d = require("./devices-loader.js")(name => name === "./store" ? store : state, host, run);
const key = d.deviceKey({ uuid: "disk", id: 1 });
assert.equal(key, "uuid:disk");
d.toggleDevice(key);
assert.equal(d.deviceVisible(key), false);
assert.deepEqual(d.savedDeviceKeys([key, 42, "session:5", "dav://a:b@host/", "dav://host/", "/"]), [key, "dav://host/", "/"]);
assert.equal(d.tickDevices(0), true);
assert.equal(d.freeSpace("/disk/a"), "200 bytes free");
assert.equal(d.freeSpace("/disk2"), "100 bytes free");
assert.equal(d.freeSpace("dav://host/"), "");
assert.equal(d.freeSpace("dav://host/", { free: 5 }), "5 bytes free");
assert.equal(d.deviceChoices()[2].label, "✓ Browse Network");
d.connectServer();
assert.equal(store.locationText.value, "sftp://");
d.enterLocation("file:///disk");
d.enterLocation("trash:///");
d.openDevice({ path: "/disk" }, "tab");
d.openDevice({ uri: "dav://host/", name: "Host" }, "window");
assert.deepEqual(visits, [["open", "/disk"], ["trash"], ["tab", "/disk"], ["window", "dav://host/"]]);
d.enterLocation("sftp://host/");
assert.equal(state.deviceBusy.value, true);
d.cancelDevice();
assert.equal(requests.at(-1).op, "cancelDevice");
assert.equal(tab.cwd, "/");
const target = { opened: "" };
d.enterLocation("sftp://host/", "current", target);
d.tickDevices(1);
assert.equal(target.opened, "/disk");
assert.equal(tab.cwd, "/disk");
d.enterLocation("sftp://host/");
tab.id = "b";
d.tickDevices(2);
assert.equal(store.status.value, "Mounted /disk");
store.busy.value = true;
d.deviceAction({ id: 1, path: "/disk" }, "eject");
assert.match(store.error.value, /file transfers/);
store.busy.value = false;
d.deviceAction({ id: 1, path: "/disk" }, "unmount");
assert.equal(tab.cwd, "/");
assert.equal(d.ejectLabel({ stop: "remove" }), "Safely Remove");
d.setManagerActive(true);
d.toggleAutomount();
plugged = [1, 2].map(id => ({ id, volumeId: id, canMount: true, shouldAutomount: true }));
d.tickDevices(6000);
assert.deepEqual(requests.at(-1), { op: "mount", device: 1 });
d.tickDevices(12000);
assert.deepEqual(requests.at(-1), { op: "mount", device: 2 });
d.toggleVolumeManager();
assert.equal(state.automount.value, false);
d.tickDevices(18000);
d.tickDevices(20000);
assert.equal(polls, 1);
d.configureVolumeManager();
assert.equal(store.error.value, "Cannot open the volume manager: Unavailable");
console.log("Device controller checks passed");
