import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./windows-fixture.c";

// Replay answered calls so Node callbacks run once, in the order chosen by C.
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const state = input.state;
  let pending = "";
  let index = 0;
  function call(name: string, args: unknown[]) {
    const answer = input.answers[index++];
    if (answer) {
      for (const key of input.keys) state[key].value = answer.state[key].value;
      return answer.result;
    }
    if (!pending) pending = JSON.stringify({ name, args });
    if (name === "virtualName" || name === "baseName") return "";
    if (name === "paneActive") return 0;
    if (name === "paneTabs") return [];
    if (name === "currentTab") return { cwd: "" };
    return {};
  }
  const field = (key: string) => state[key];
  const host = {
    ...state,
    preferenceValue: field,
    artworkValue: field,
    markValue: field,
    bulkSignal: () => state.bulkOpen,
    networkValue: field,
    currentTab: () => call("currentTab", []),
    isTrash: () => call("isTrash", []),
    virtualName: (path: string) => call("virtualName", [path]),
    baseName: (path: string) => call("baseName", [path]),
    insideTrash: (path: string) => call("insideTrash", [path]),
    paneTabs: (pane: number) => call("paneTabs", [pane]),
    paneActive: (pane: number) => call("paneActive", [pane]),
    makeDialog: (kind: string) => ({ kind }),
    openDialog: (request: unknown) => call("openDialog", [request]),
    closeDialog: () => call("closeDialog", []),
    quitWindow: () => call("quitWindow", []),
    withdraw: () => call("withdraw", []),
    sleeping: () => call("sleeping", []),
    trackSize: (time: number, closing?: boolean) => call("trackSize", [time, !!closing]),
    desktopCapabilities: () => call("desktopCapabilities", []),
    desktopRequest: (request: unknown) => call("desktopRequest", [request]),
    pollWindows: (request: unknown) => call("pollWindows", [request]),
    focusFiles: () => call("focusFiles", []),
    restorePanes: (f: string[], a: number, b: number, o: number, r: number) => call("restorePanes", [f,a,b,o,r]),
    directory: input.directory ? (path: string) => call("directory", [path]) : undefined,
    tabs: input.tabs ? (f: string[], a: number, b: number, o: number, r: number) => call("tabs", [f,a,b,o,r]) : undefined
  };
  const output = fixture(host, input);
  print(pending || JSON.stringify({ output, error: state.error.value }));
}
