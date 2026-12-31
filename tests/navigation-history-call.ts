import { initializeModel } from "../src/model-state.c";
import * as store from "../src/store";
import { filesystem } from "ziran/namespace/filesystem";
import { print } from "ziran";

export function main(): void {
  initializeModel();
  for (const path of ["/First", "/Second", "/Third", "/Fourth"])
    filesystem({ action: "mkdir", path });
  store.navigate("/First", false);
  store.navigateTracked("/Second");
  store.navigateTracked("/Third");
  store.goBack();
  store.navigateTracked("/Second/.");
  const same = store.currentTab();
  store.goBack();
  store.navigateTracked("/Second");
  const direct = store.currentTab();
  store.goForward();
  const third = store.currentTab().cwd;
  store.goBack();
  store.newTab("/Fourth", false);
  const original = store.currentTab();
  store.newTab();
  const copy = store.currentTab();
  const active = store.active.value;
  const paths = store.tabs.value.map((tab: store.Tab) => tab.cwd);
  store.goForward();
  const forward = store.currentTab().cwd;
  store.jumpHistory(true, 2);
  const back = store.currentTab().cwd;
  store.navigateTracked("/Fourth");
  const branch = store.currentTab();
  store.closeTab();
  store.selectTab(0);
  store.navigateTracked("/missing");
  const failed = store.currentTab();
  store.reopenTab();
  const restored = store.currentTab();
  store.goBack();
  print(JSON.stringify([
    same.back, same.forward, direct.back, direct.forward, third,
    active, paths, copy.id !== original.id, copy.back !== original.back,
    copy.forward !== original.forward, copy.directory !== original.directory,
    forward, back, branch.back, branch.forward,
    failed.cwd, failed.back, failed.forward, restored.cwd, store.currentTab().cwd
  ]));
}
