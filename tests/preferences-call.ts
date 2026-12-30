import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { isHidden } from "../src/model";
import { fixture } from "./preferences-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const host = input.host;
  const effects: unknown[] = [];
  for (const name of input.methods) {
    host[name] = (...args: unknown[]) => effects.push([name, args]);
  }
  host.active = { value: 0 };
  host.tabs = { value: [input.tab] };
  host.currentTab = () => host.tabs.value[0];
  host.orderResults = (tab: unknown) => {
    effects.push(["orderPane", []]);
    return tab;
  };
  host.read = (key: string) => input.data[key];
  host.desktopCapabilities = () => input.caps;
  host.hiddenNames = () => input.names;
  host.isHidden = isHidden;
  host.savedDeviceKeys = () => input.devices;
  const result = fixture(host, input);
  if (host.currentTab() !== input.tab) {
    const { viewMode, zoom, zoomLevels, showHidden, sortMode, sortReverse } =
      host.currentTab();
    effects.unshift([
      "applyView",
      [{ viewMode, zoom, zoomLevels, showHidden, sortMode, sortReverse }]
    ]);
  }
  delete host.active;
  delete host.tabs;
  for (const name of input.methods) delete host[name];
  print(JSON.stringify({ ...result, host, effects }));
}
