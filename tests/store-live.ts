import { initializeModel } from "../src/model-state.c";
import { print } from "ziran";
import { env } from "ziran/process/command";
import * as store from "../src/store";

function check(ok: boolean, step: string): void {
  if (!ok) throw new Error(step + " failed: " + store.error.value);
}

function finish(step: string): void {
  for (let i = 0; i < 50 && store.busy.value; i++) store.tickFilesystem(i);
  check(!store.busy.value && !store.error.value, step);
  store.reload();
}

export function main(): void {
  initializeModel();
  const root = env("ZX_NAMESPACE_ROOT");
  check(!!root && root !== "/" && store.homeDirectory === "/", "private namespace");
  store.reload();
  const tab = store.currentTab();
  check(tab.entries.length === 0 && tab.id === "tab-1", "empty fixture");
  check(store.duplicateName("name.txt", 2) === "name copy 2.txt", "duplicate name");
  store.createFolder("sample");
  finish("create");
  check(store.undoLabel.value === "Undo New folder (1 item)", "undo label");
  store.selectAll();
  check(store.selectedNames().join(",") === "sample", "selection");
  store.navigateTracked("/sample");
  check(store.currentTab().cwd === "/sample", "navigate");
  store.goBack();
  check(store.currentTab().cwd === "/", "back");
  store.goForward();
  check(store.currentTab().cwd === "/sample", "forward");
  store.newTab("/");
  check(store.currentTab().id !== tab.id, "new tab");
  store.closeTab();
  check(store.currentTab().id === tab.id, "restore active tab");
  store.goBack();
  store.undo();
  finish("undo");
  check(store.currentTab().entries.length === 0, "removed folder");
  check(store.redoLabel.value === "Redo New folder (1 item)", "redo label");
  store.redo();
  finish("redo");
  check(store.currentTab().entries[0].name === "sample", "restored folder");
  store.undo();
  finish("cleanup");
  check(store.currentTab().entries.length === 0, "empty after undo");
  print("Store selection, history, tabs and undo/redo passed");
}
