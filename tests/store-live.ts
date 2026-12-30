import { print } from "ziran";
import * as store from "../src/store";
export function main(): void {
  store.reload();
  const tab = store.currentTab();
  print(JSON.stringify([tab.cwd, tab.id, store.listingMessage(tab), store.duplicateName("name.txt", 2)]));
  store.createFolder("sample");
  for (let i = 0; i < 50 && store.busy.value; i++) store.tickFilesystem(i);
  print(JSON.stringify([store.error.value, store.status.value, store.undoLabel.value]));
  store.undo();
  for (let i = 0; i < 50 && store.busy.value; i++) store.tickFilesystem(i);
  print(JSON.stringify([store.error.value, store.status.value, store.redoLabel.value]));
}
