import { resetPrefix, typeaheadHint } from "../src/typeahead";
import { resetClick } from "../src/click";
import { splitRatio } from "../src/navigation-state";
import { deviceBusy } from "../src/devices-state";
import { sidebarPlaces } from "../src/places";
import * as core from "../src/interaction.c";
import { print, signal } from "ziran";
import { searchKey } from "../src/model";
export function main(): void {
  resetClick();
  resetPrefix();
  const nav = core.navigationState();
  const mounts = signal(["disk"]);
  const devices = core.deviceState(mounts, signal([]));
  mounts.value = ["updated"];
  const places = core.placeState("/home", (key: string, name: string) => "/" + key + "/" + name, "recent:///");
  const before = places.visible.value;
  core.togglePlace(places, 7);
  const click = core.clickState();
  const plain = { ctrlKey: false, altKey: false, shiftKey: false };
  const first = core.repeatedClick(click, "a", 0, "/", plain, 10);
  const second = core.repeatedClick(click, "a", 0, "/", plain, 509);
  core.resetClick(click);
  const tab = { id: "a", cwd: "/", searchQuery: "" };
  const menu = signal(0);
  const state = core.prefixState(() => tab, signal({ kind: "" }), signal(false), menu, signal(null), searchKey);
  const selected: number[] = [];
  const select = (index: number) => { selected.push(index); };
  const rows = [{ name: "Apple" }];
  const consumed = core.typeahead(state, { key: "a" } as any, rows, -1, select, 100);
  const hint = state.hint.value;
  core.typeahead(state, { key: "Shift" } as any, rows, 0, select, 200);
  const early = core.expirePrefix(state, 5099);
  const expired = core.expirePrefix(state, 5100);
  core.typeahead(state, { key: "z" } as any, rows, 0, select, 6000);
  menu.value = 1;
  const blocked = core.expirePrefix(state, 6001);
  print(JSON.stringify([nav.split.value, nav.activePane.value, nav.middleWindow.value,
    nav.splitRatio.value, nav.treeVisible.value, devices.devices.value, devices.volumes.value,
    devices.deviceBusy.value, devices.deviceError.value, devices.deviceMenu.value,
    devices.hiddenDevices.value, devices.automount.value, devices.volumeManager.value,
    places.places.length, places.sidebar.length, before[7], places.visible.value[7],
    core.placeIcon(places, "/DOWNLOAD/Downloads"), core.placeIcon(places, "trash:///"),
    first, second, consumed, hint, selected, early, expired, blocked, state.hint.value,
    typeaheadHint.value, splitRatio.value, deviceBusy.value, sidebarPlaces.length]));
}
