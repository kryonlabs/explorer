import { encodeBindings, decodeBindings, withoutBookmark } from "../src/bindings.c";
import { dispatchFixture } from "./keys-fixture.c";
import { menuTarget, menuAccess } from "../src/menu-navigation.c";
import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import {
  keyCombination,
  assigned,
  bookmarkCommand,
  copyBindings,
  commandList,
  appendBookmarks,
  displayBinding,
  bindingLabel,
  ownerOf,
  chord,
  editorKey,
  allowedKey,
  removeConflicts,
  restoreBindings,
  resolveKey
} from "../src/shortcuts.c";
export function main(): void {
  const args = argv();
  const a = parseJson(args[2]).value as any[];
  if (args[1] === "handleKey") {
    const [event, host, tab, map, operations] = a;
    const calls: unknown[][] = [];
    const commands = commandList([], []);
    host.artworkValue = host.markValue = host.preferenceValue = (key: string) => host[key];
    host.bulkSignal = () => host.bulkOpen;
    host.actionSignal = () => host.actions;
    host.currentTab = () => tab;
    host.remoteCommand = () => false;
    host.chord = chord;
    host.resolveShortcut = (value: string) => resolveKey(commands, [], map, value);
    for (const name of operations) {
      host[name] = (...values: unknown[]) => calls.push([name, ...values]);
    }
    print(JSON.stringify([dispatchFixture(host, event), calls]));
    return;
  }
  if (args[1] === "menuTarget") print(JSON.stringify(menuTarget(a[0], a[1], a[2])));
  if (args[1] === "menuAccess") print(JSON.stringify(menuAccess(a[0], a[1])));
  if (args[1] === "keyCombination") print(JSON.stringify(keyCombination(a[0])));
  if (args[1] === "assigned") print(JSON.stringify(assigned(a[0], a[1])));
  if (args[1] === "bookmarkCommand") print(JSON.stringify(bookmarkCommand(a[0])));
  if (args[1] === "copyBindings") print(JSON.stringify(copyBindings(a[0], a[1])));
  if (args[1] === "encodeBindings") print(JSON.stringify(encodeBindings(a[0])));
  if (args[1] === "decodeBindings") print(JSON.stringify(decodeBindings(a[0], a[1], a[2])));
  if (args[1] === "withoutBookmark") print(JSON.stringify(withoutBookmark(a[0], a[1])));
  if (args[1] === "commandList") print(JSON.stringify(commandList(a[0], a[1])));
  if (args[1] === "appendBookmarks")
    print(JSON.stringify(appendBookmarks(a[0], a[1], a[2])));
  if (args[1] === "displayBinding") print(JSON.stringify(displayBinding(a[0])));
  if (args[1] === "bindingLabel") print(JSON.stringify(bindingLabel(a[0], a[1])));
  if (args[1] === "ownerOf") print(JSON.stringify(ownerOf(a[0], a[1], a[2])));
  if (args[1] === "chord") print(JSON.stringify(chord(a[0])));
  if (args[1] === "editorKey") print(JSON.stringify(editorKey(a[0])));
  if (args[1] === "allowedKey") print(JSON.stringify(allowedKey(a[0], a[1])));
  if (args[1] === "removeConflicts")
    print(JSON.stringify(removeConflicts(a[0], a[1], a[2])));
  if (args[1] === "restoreBindings")
    print(JSON.stringify(restoreBindings(a[0], a[1], a[2])));
  if (args[1] === "resolveKey") print(JSON.stringify(resolveKey(a[0], a[1], a[2], a[3])));
}
