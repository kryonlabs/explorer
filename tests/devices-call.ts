import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./devices-fixture.c";

export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const calls: unknown[] = [];
  function invoke(name: string, args: unknown[]) {
    calls.push({ name, args });
    if (calls.length > input.responses.length) {
      if (name === "mountedTrail") return [];
      if (name.startsWith("desktop") || name === "launchFolderWindow")
        return { ok: false, message: "" };
      return "";
    }
    return input.responses[calls.length - 1];
  }
  const state = input.state;
  const output = fixture({
    ...state,
    currentTab: () => input.tab,
    desktopCapabilities: () => invoke("desktopCapabilities", []),
    desktopDevice: (r: unknown) => invoke("desktopDevice", [r]),
    desktopDevices: (r: unknown) => invoke("desktopDevices", [r]),
    desktopVolumes: (r: unknown) => invoke("desktopVolumes", [r]),
    desktopRequest: (r: unknown) => invoke("desktopRequest", [r]),
    serverAddress: (uri: string) => invoke("serverAddress", [uri]),
    localFilePath: (uri: string) => invoke("localFilePath", [uri]),
    mountedTrail: (uri: string, items: unknown[]) => invoke("mountedTrail", [uri, items]) || [],
    toLower: (text: string) => text.toLowerCase(),
    formatSize: (size: number) => invoke("formatSize", [size]),
    virtualName: (path: string) => invoke("virtualName", [path]),
    navigateTracked: (path: string) => invoke("navigateTracked", [path]),
    openFolderTab: (path: string) => invoke("openFolderTab", [path]),
    launchFolderWindow: (path: string) => invoke("launchFolderWindow", [path]),
    openPath: (path: string) => invoke("openPath", [path]),
    editLocation: () => invoke("editLocation", []),
    goHome: () => invoke("goHome", []),
    showTrash: () => invoke("showTrash", []),
    resolveTrash: () => invoke("resolveTrash", [])
  }, input);
  print(JSON.stringify({ output, calls, state, target: input.args[2], connection: input.saved?.connection }));
}
