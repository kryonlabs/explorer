import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./navigation-fixture.c";

// Resume from recorded provider responses. Only the first unanswered call is
// sent to Node, so side effects run once, against the pane selected by C.
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  const state = input.state;
  let pending = "";
  let index = 0;
  function call(name: string, args: unknown[]) {
    const answer = input.answers[index++];
    if (!answer) {
      if (!pending) pending = JSON.stringify({ name, args, state });
      if (name === "launchFolderWindow") return { ok: false, message: "" };
      if (name === "networkRows") return [];
      if (name === "resolvePath") return args[1];
      return undefined;
    }
    for (const key of input.keys) state[key].value = answer.state[key].value;
    return answer.result;
  }
  const host = {
    ...state,
    networkValue: (key: string) => state[key],
    mountedParents: input.parents,
    currentTab: () => state.tabs.value[state.active.value],
    focus: (id: string) => call("focus", [id]),
    entryPath: (_: unknown, entry: any) => entry.path,
    makeDialog: (kind: string) => ({ kind }),
    openDialog: (dialog: unknown) => call("openDialog", [dialog]),
    closeDialog: () => call("closeDialog", []),
    closeTab: (i?: number) => call("closeTab", [i]),
    disposeTab: (t: unknown) => call("disposeTab", [t]),
    rememberClosed: (t: unknown) => call("rememberClosed", [t]),
    tickTab: (t: unknown, time: number) => call("tickTab", [t, time]),
    newTab: (path?: string) => call("newTab", path === undefined ? [] : [path]),
    prepareFolderTab: (path: string) => call("prepareFolderTab", [path]),
    listingMessage: (t: unknown) => call("listingMessage", [t]),
    resolvePath: (base: string, path: string) => call("resolvePath", [base, path]),
    insideTrash: (path: string) => call("insideTrash", [path]),
    withdraw: () => call("withdraw", []),
    clickRow: (i: number) => call("clickRow", [i, false, false]),
    currentListing: (path: string) => call("currentListing", [path]),
    networkRows: (p: number,t: unknown,l: unknown) => call("networkRows", [p,t,l]),
    markLocations: (rows: unknown,kind: string,i: number) => call("markLocations", [rows,kind,i]),
    canOpenWindow: (path: string) => call("canOpenWindow", [path]),
    launchFolderWindow: (path: string) => call("launchFolderWindow", [path]),
    openFolderTab: (path: string) => call("openFolderTab", [path]),
    openSelectedFolders: (selection: boolean) => call("openSelectedFolders", [selection]),
    remoteCommand: (p: number,cmd: string) => call("remoteCommand", [p,cmd]),
    transferRemote: (p: number,path: string,move: boolean) => call("transferRemote", [p,path,move]),
    transferSelection: (path: string,move: boolean) => call("transferSelection", [path,move])
  };
  const result = fixture(host, input.op, input.args, state.parked.value);
  print(pending || JSON.stringify({ result, state }));
}
