import { readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import { currentTab, entryPath, selectionCount, targetIndex } from "./store";
import { entryType, isTextEntry, formatSize, permissions } from "./model";
import { artwork, PREVIEW_SIZE, requestArtwork, previewSelection } from "./artwork";

export const previewVisible = signal(false);
export function loadPreview(): void {
  previewVisible.value = readData<string>("explorer", "preview-pane", "0") === "1";
}
export function togglePreview(): void {
  previewVisible.value = !previewVisible.value;
  writeData("explorer", "preview-pane", previewVisible.value ? "1" : "0");
}

let previous = "";
let excerpt = "";
// Never read large files, special files, or links just because a row got focus.
export function PreviewPane(): Element {
  if (!previewVisible.value) return <div when={false} />;
  const tab = currentTab();
  const count = selectionCount(tab.selected);
  const entry = tab.entries[targetIndex()];
  if (count > 1 || !entry)
    return (
      <div className="explorer-inspector" aria-label="Preview">
        <span>{count > 1 ? count + " items selected" : "No selection"}</span>
        <button onClick={togglePreview}>Close preview</button>
      </div>
    );
  const path = entryPath(tab, entry);
  const revision = entry.revision === undefined ? "" + entry.modified : entry.revision;
  const type = entryType(entry);
  const image = type === "Image" && !entry.link;
  const text = isTextEntry(entry) && !entry.link && entry.size <= 65536;
  const size = image ? PREVIEW_SIZE : 96;
  const key = path.length + ":" + path + ":" + revision;
  if (key !== previous) {
    previous = key;
    excerpt = "";
    if (text) {
      const result = filesystem({ action: "text", path, expected: entry.revision });
      if (result.ok && result.text !== undefined) excerpt = result.text.slice(0, 2048);
    }
  }
  requestArtwork(path, revision, size, image);
  const item = artwork(path, revision, size, image);
  return (
    <div className="explorer-inspector" aria-label="Preview">
      {item && item.image !== undefined ? (
        <img
          className={image ? "inspector-photo" : "inspector-icon"}
          src={item.image}
          alt={entry.name}
        />
      ) : undefined}
      <span className="inspector-name" title={path}>
        {entry.name}
      </span>
      <span>
        {entry.kind === "file" ? type + " · " + formatSize(entry.size) : type}
      </span>
      {item?.dimensions ? <span>{item.dimensions} px</span> : null}
      <span when={entry.mode !== undefined}>{permissions(entry.mode)}</span>
      <button when={image || text} onClick={previewSelection}>
        Enlarge preview
      </button>
      <button onClick={togglePreview}>Close preview</button>
      <p when={excerpt !== ""} className="inspector-excerpt">
        {excerpt}
      </p>
    </div>
  );
}
