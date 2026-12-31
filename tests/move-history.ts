import { initializeStore } from "../src/store-core.c";
import { initializeModel } from "../src/model-state.c";
import { print } from "ziran";
import { env } from "ziran/process/command";
import { filesystem } from "ziran/namespace/filesystem";
import * as store from "../src/store";

function check(ok: boolean, step: string): void {
  if (!ok) throw new Error(step + ": " + store.error.value);
}
function finish(label: string): void {
  for (let i = 0; i < 100 && store.busy.value; i++) store.tickFilesystem(i);
  check(!store.busy.value && !store.error.value, label);
  check(store.undoLabel.value === label || store.redoLabel.value === label, label);
}
function create(path: string): void {
  check(filesystem({ action: "create", path }).ok, path);
}
function size(path: string): number {
  const result = filesystem({ action: "stat", path });
  return result.ok && result.entry ? result.entry.size : -1;
}
function conflict(path: string): void {
  const dialog = store.dialog.value;
  check(dialog.kind === "conflict" && dialog.text === path && !store.busy.value, path);
}
export function main(): void {
  initializeModel();
  // The native command has no renderer. Check the requested focus target.
  (initializeStore() as any).focus = (id: string) => check(id === "explorer-dialog-input", "focus");
  const root = env("ZX_NAMESPACE_ROOT");
  check(!!root && root !== "/" && store.homeDirectory === "/", "private namespace");
  store.reload();
  const source = "/from/report.txt", target = "/to/report.txt";
  const undo = "Undo Move (1 item)", redo = "Redo Move (1 item)";
  store.pastePaths([source], true, "/to");
  finish(undo);
  check(size(source) === -1 && size(target) === 5, "moved");
  create(source);
  store.undo();
  conflict(source);
  store.closeDialog();
  check(store.undoLabel.value === undo && !store.redoLabel.value, "cancel");
  store.undo();
  conflict(source);
  store.skipConflict();
  check(size(source) === 0 && size(target) === 5, "skip");
  store.undo();
  conflict(source);
  store.commitPrompt("returned.txt");
  finish(redo);
  const returned = "/from/returned.txt";
  check(size(returned) === 5 && size(source) === 0 && size(target) === -1, "rename");
  create(target);
  store.redo();
  conflict(target);
  store.replaceConflict(false);
  finish(undo);
  check(size(returned) === -1 && size(target) === 5, "replace");
  create(returned);
  store.undo();
  conflict(returned);
  store.skipConflict();
  check(size(returned) === 0 && size(target) === 5, "skip replacement pair");
  store.undo();
  conflict(returned);
  store.commitPrompt("recovered.txt");
  finish(redo);
  check(size("/from/recovered.txt") === 5 && size(returned) === 0 && size(target) === 0,
    "restore displaced file after rename");
  store.redo();
  finish(undo);
  check(size("/from/recovered.txt") === -1 && size(returned) === 0 && size(target) === 5, "replay replacement");

  create("/to/a");
  store.pastePaths(["/from/a", "/from/b"], true, "/to");
  conflict("/to/a");
  store.replaceConflict(false);
  finish("Undo Move (2 items)");
  create("/from/b");
  store.undo();
  conflict("/from/b");
  store.skipConflict();
  finish(redo);
  check(size("/from/a") === 1 && size("/to/a") === 0 && size("/from/b") === 0 && size("/to/b") === 1, "partial skip");
  store.redo();
  finish(undo);
  check(size("/to/a") === 1 && size("/from/a") === -1, "redo only moved item");

  store.pastePaths(["/to/a", "/to/b"], false, "/");
  finish("Undo Copy (2 items)");
  store.undo();
  finish("Redo Copy (2 items)");
  create("/b");
  store.redo();
  conflict("/b");
  store.closeDialog();
  check(size("/a") === -1 && size("/b") === 0 && store.redoLabel.value === "Redo Copy (2 items)",
    "cancel copy redo before restoring either file");
  store.redo();
  conflict("/b");
  store.skipConflict();
  finish("Undo Copy (1 item)");
  check(size("/a") === 1 && size("/b") === 0, "skip occupied copy");
  store.undo();
  finish("Redo Copy (1 item)");
  check(size("/a") === -1 && size("/b") === 0, "undo only restored copy");
  print("Move and copy undo/redo conflict checks passed");
}
