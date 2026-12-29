import type { Element } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import {
  desktopCapabilities,
  desktopExtensions,
  desktopRequest,
  activateExtension
} from "ziran/desktop/desktop";
import type { ExtensionItem, ExtensionQuery } from "ziran/desktop/desktop";
import { filesystem } from "ziran/namespace/filesystem";
import { devices, volumes } from "./devices";
import { focusFiles } from "./navigation";
import type { Entry } from "./model";
import {
  currentTab,
  targets,
  dialog,
  makeDialog,
  openDialog,
  closeDialog,
  desktopFolder,
  bookmarkLabel,
  bookmarks,
  entryPath,
  submitRenameNames,
  error,
  sendSelection,
  addFolderBookmarks,
  pastePaths
} from "./store";

let items: ExtensionItem[] = [];
let selection: Entry[] = [];
let paths: string[] = [];
let destinations: string[] = [];
let names: string[] = [];
let hasDesktop = false;
let allFolders = false;
let pump = false;
let lastPump = -100;
let dropTarget = "";
let dropMove = false;

export function tickExtensions(time: number): void {
  if (pump && time - lastPump >= 32) {
    lastPump = time;
    desktopRequest({ op: "pumpExtensions" });
  }
}

function addDestination(path: string): void {
  if (
    path &&
    path.charAt(0) === "/" &&
    path !== currentTab().cwd &&
    destinations.indexOf(path) < 0
  )
    destinations.push(path);
}

function desktopAvailable(): boolean {
  if (desktopFolder) {
    const desktop = filesystem({ action: "stat", path: desktopFolder });
    return (
      desktop.ok &&
      desktop.entry !== undefined &&
      desktop.entry.kind === "directory" &&
      !desktop.entry.link
    );
  }
  return false;
}
export function sendSelectedFoldersOrLinks(link: boolean): void {
  const entries = targets();
  if (!entries.length) return;
  const sources = entries.map((entry) => entryPath(currentTab(), entry));
  if (link) {
    if (desktopAvailable()) sendSelection(entries, sources, desktopFolder, true);
    else error.value = "The Desktop folder is unavailable";
  } else if (!entries.some((entry) => entry.kind !== "dir"))
    addFolderBookmarks(sources);
}
function prepareSendTo(): void {
  destinations = [];
  hasDesktop = desktopAvailable();
  allFolders = selection.length > 0;
  for (let i = 0; i < selection.length; i++)
    if (selection[i].kind !== "dir") allFolders = false;
  for (let i = 0; i < devices.value.length; i++) addDestination(devices.value[i].path);
  for (let i = 0; i < volumes.value.length; i++)
    if (volumes.value[i].path !== "/") addDestination(volumes.value[i].path);
  for (let i = 0; i < bookmarks.value.length; i++) addDestination(bookmarks.value[i]);
}

function display(kind: string, title: string, note: string): void {
  const next = makeDialog("extensions");
  next.value = kind;
  next.title = title;
  next.note = note;
  openDialog(next);
}

export function showExtensions(op: ExtensionQuery["op"], explicit?: Entry[]): void {
  const tab = currentTab();
  selection = explicit || targets();
  paths = selection.map((item) => entryPath(tab, item));
  let title = "File actions";
  if (op === "folderActions") {
    paths = [tab.cwd];
    title = "Folder actions";
  }
  if (op === "extensionSettings") {
    paths = [];
    title = "Extension settings";
  }
  if (op === "propertyPages") {
    title = "Additional properties";
    if (!paths.length) paths = [tab.cwd];
  }
  if (op === "renamers") title = "Rename with an extension";
  if (op === "sendTo") {
    title = "Send To";
    prepareSendTo();
  }
  items = [];
  let note = "";
  if (!paths.length && op !== "extensionSettings") {
    error.value = "Select a file or folder first";
    return;
  }
  if (op !== "sendTo" || desktopCapabilities().actions) {
    const result = desktopExtensions({ op: op, paths: paths });
    if (result.ok) items = result.items;
    else note = result.message;
  }
  if (
    !note &&
    !items.length &&
    (op !== "sendTo" || (!allFolders && !hasDesktop && !destinations.length))
  )
    note = "No installed handler matches this selection.";
  display(op, title, note);
}

export function offerDrop(
  source: string[],
  destination: string,
  move: boolean
): boolean {
  if (
    !desktopCapabilities().extensions ||
    dialog.value.kind !== "" ||
    source.length >= 512
  )
    return false;
  const request = [destination];
  for (let i = 0; i < source.length; i++) request.push(source[i]);
  const result = desktopExtensions({ op: "dropActions", paths: request });
  if (!result.ok || !result.items.length) {
    desktopRequest({ op: "dismissExtensions" });
    return false;
  }
  items = result.items;
  paths = source;
  dropTarget = destination;
  dropMove = move;
  display("dropActions", "Drop files", destination);
  return true;
}

function dismiss(): void {
  if (desktopCapabilities().actions) desktopRequest({ op: "dismissExtensions" });
  closeDialog();
  focusFiles();
}

function run(item: ExtensionItem): void {
  const result = activateExtension({ op: "activateExtension", id: item.id });
  pump = true;
  if (!result.ok) {
    dismiss();
    if (result.error !== "cancelled") error.value = result.message;
  } else if (result.names !== undefined) {
    names = result.names;
    display("previewNames", "Preview rename", "");
  } else dismiss();
}

function send(path: string, link: boolean): void {
  dismiss();
  sendSelection(selection, paths, path, link);
}

export function ExtensionDialog(): Element {
  const current = dialog.value;
  const preview = current.value === "previewNames";
  const body: Element[] = [];
  if (preview) {
    for (let i = 0; i < names.length && i < selection.length; i++)
      body.push(
        <p className="explorer-modal-line">{selection[i].name + " → " + names[i]}</p>
      );
  } else {
    if (current.value === "dropActions")
      body.push(
        <button
          onClick={() => {
            dismiss();
            pastePaths(paths, dropMove, dropTarget);
          }}
        >
          {dropMove ? "Move Here" : "Copy Here"}
        </button>
      );
    if (current.value === "sendTo") {
      if (allFolders)
        body.push(
          <button
            onClick={() => {
              dismiss();
              addFolderBookmarks(paths);
            }}
          >
            Shortcuts
          </button>
        );
      if (hasDesktop)
        body.push(
          <button onClick={() => send(desktopFolder, true)}>
            Desktop (Create Link)
          </button>
        );
      for (let i = 0; i < destinations.length; i++) {
        const path = destinations[i];
        body.push(
          <button title={path} onClick={() => send(path, false)}>
            {"Copy to " + bookmarkLabel(path, true)}
          </button>
        );
      }
    }
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      body.push(
        <button
          className="explorer-menu-item"
          autoFocus={i === 0 && item.enabled}
          disabled={!item.enabled}
          onClick={() => run(item)}
        >
          {item.name}
        </button>
      );
    }
  }
  return (
    <Dialog
      id="explorer-extensions"
      open={() => true}
      label={() => current.title}
      width={() => 480}
      scrollable
      onCancel={dismiss}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">{current.title}</h2>
        {body}
        <p className="explorer-modal-note" when={current.note !== ""}>
          {current.note}
        </p>
      </DialogBody>
      <DialogActions>
        <button onClick={dismiss}>Cancel</button>
        <button
          when={preview}
          onClick={() => {
            const problem = submitRenameNames(selection, paths, names);
            if (problem) display("previewNames", current.title, problem);
            else focusFiles();
          }}
        >
          Rename
        </button>
      </DialogActions>
    </Dialog>
  );
}
