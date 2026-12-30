import { print, signal } from "ziran";
import * as store from "../src/store-core.c";

export function main(): void {
  const dialog = signal(store.makeDialog(""));
  const undoLabel = signal("");
  const redoLabel = signal("");
  const calls: boolean[] = [];
  store.bindStore({ dialog, undoLabel, redoLabel, undoLimit: signal(64),
    busy: signal(false), serverHistoryPending: signal(false), operations: signal<string[]>([]) });
  const item = { action: "Download", count: 2, downloads: ["/a"],
    server: (undoing: boolean) => { calls.push(undoing); return false; } };
  store.recordServerHistory("", item);
  store.undo();
  const confirm = dialog.value.confirmDownloads;
  if (confirm) confirm();
  print(JSON.stringify([dialog.value.title, calls, undoLabel.value, redoLabel.value]));
}
