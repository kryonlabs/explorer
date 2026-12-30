// Run the portable controller with deterministic provider replies. No desktop
// session, filesystem changes or remote connection are required.
import { signal, print } from "ziran";
import * as core from "../src/network-core.c";
import * as rules from "../src/network-rules.c";

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}
export function main(): void {
  const root = "dav://example.org/share/";
  const first = { uri: root + "A", name: "A", file: true, revision: "a" };
  const second = { uri: root + "B", name: "B", file: true, revision: "b" };
  const tab = { id: "t", cwd: root };
  const discovery = signal("");
  const error = signal("");
  const queue = signal<any[]>([]);
  const requests: any[] = [];
  const history: any[] = [];
  const parents: Record<string, string> = {};
  parents[root] = "network:///";
  let reply: any = { ok: true, pending: true, locations: [first] };
  core.bindNetwork({
    currentTab: () => tab,
    desktopNetwork: (request: any) => {
      requests.push(request);
      return reply;
    },
    desktopCapabilities: () => ({ network: true, serverSpace: true }),
    cache: signal({}),
    mountedParents: parents,
    networkRevision: signal(0),
    serverBytes: signal(0),
    serverPaused: signal(false),
    serverQueue: queue,
    serverHistoryPending: signal(false),
    networkAction: signal(""),
    dialog: signal({ kind: "" }),
    discovery,
    error,
    status: signal(""),
    isNetwork: (path: string) => path === root,
    previewPending: () => false,
    tickPreview: () => false,
    tickServerItems: () => false,
    directCopy: () => false,
    verifyServerCopies: signal(false),
    isTrashPath: () => false,
    recordOperation: () => {},
    localFilesChanged: () => {},
    recordServerHistory: (direction: string, item: any) => history.push(item),
    replayCallback: (batch: any[]) => (undoing: boolean) =>
      core.replayServer(batch, undoing),
    pausable: rules.pausable,
    transferPath: rules.transferPath,
    hasMoveHistory: rules.hasMoveHistory,
    historyAction: rules.historyAction
  });
  function tick(): void {
    core.tickNetwork("", false, 0, []);
  }
  tick();
  check(
    requests[0].op === "browseMounted" && requests[0].pageSize === 512,
    "page request"
  );
  check(discovery.value === root && !core.networkListing(root), "partial listing");
  reply = { ok: true, locations: [second], space: { size: 10, free: 5 } };
  tick();
  const listing = core.currentListing(root);
  check(
    !!listing && listing.locations.length === 2 && listing.locations[1].name === "B",
    "page order"
  );
  check(core.serverSpace(root)?.free === 5, "capacity");
  core.downloadFiles([{ ...first, revision: "" }] as any, "/out", false);
  check(error.value.startsWith("Refresh") && requests.length === 2, "stale revision");
  reply = { ok: true, pending: true };
  core.downloadFiles([first] as any, "/out", false);
  check(core.canPauseServer(), "pause available");
  core.downloadFiles([second] as any, "/out", false);
  check(queue.value.length === 1, "queued download");
  core.removeServerBatch(0);
  core.toggleServerPause();
  tick();
  check(requests[3].paused === true && queue.value.length === 0, "paused");
  core.toggleServerPause();
  reply = {
    ok: true,
    changes: [{ uri: first.uri, revision: "a", digest: "digest", local: "/out/A" }]
  };
  tick();
  check(
    requests[4].paused === false && history[0].action === "Download",
    "resume and history"
  );
  reply = { ok: true, pending: true };
  check(history[0].server(true), "undo callback");
  check(
    requests[5].op === "removeDownload" && requests[5].source === "/out/A",
    "undo receipt"
  );
  core.stopDiscovery();
  check(requests[6].op === "cancelNetwork", "cancel");
  print("Network controller checks passed");
}
