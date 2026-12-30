import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./preferences-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const host = input.host;
  const effects: unknown[] = [];
  for (const name of input.methods) {
    host[name] = (...args: unknown[]) => effects.push([name, args]);
  }
  host.currentTab = () => input.tab;
  host.desktopCapabilities = () => input.caps;
  host.selectedHidden = () => input.selectedHidden;
  host.savedDeviceKeys = () => input.devices;
  const result = fixture(host, input);
  for (const name of input.methods) delete host[name];
  print(JSON.stringify({ ...result, host, effects }));
}
