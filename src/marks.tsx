import { parseJson, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import { env } from "ziran/process/command";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import { currentTab, entryPath, targets } from "./store";
import { focusFiles } from "./navigation";
import type { Entry } from "./model";
import "./marks.css";

type Mark = { key: string; foreground: string; background: string; emblems: number };
const symbols = ["★", "✓", "♥", "!"];
const labels = ["Favorite", "Done", "Loved", "Important"];
const palette = ["#1e293b", "#ffffff", "#b42318", "#176b43", "#2456aa", "#ffe49a"];
const blank: Mark = { key: "", foreground: "", background: "", emblems: 0 };
const root = filesystem({ action: "stat", path: "/" });
const scope = JSON.stringify([
  env("ZX_NAMESPACE_ROOT"),
  root.ok && root.entry ? root.entry.id : ""
]);

// Device/inode IDs survive renames and are shared by hard links. Use the
// full virtual path for providers without IDs, including recursive searches.
function identity(entry: { id?: string }, path: string): string {
  return scope + (entry.id ? "i:" + entry.id : "p:" + path);
}
function validColor(color: string): boolean {
  if (color === "") return true;
  if (typeof color !== "string" || color.length !== 7 || color.charAt(0) !== "#")
    return false;
  for (let i = 1; i < 7; i++)
    if ("0123456789abcdefABCDEF".indexOf(color.charAt(i)) < 0) return false;
  return true;
}
function readMarks(): Mark[] {
  const parsed = parseJson(readData("explorer", "marks", "[]"));
  const rows: Mark[] = [];
  if (!parsed.ok || !Array.isArray(parsed.value)) return rows;
  const items = parsed.value as Mark[];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (
      item &&
      typeof item.key === "string" &&
      item.key.charAt(0) === "[" &&
      validColor(item.foreground) &&
      validColor(item.background) &&
      typeof item.emblems === "number" &&
      (item.emblems & 15) === item.emblems
    )
      rows.push(item);
  }
  return rows;
}
function indexMarks(rows: Mark[]): Record<string, Mark> {
  const index: Record<string, Mark> = {};
  for (let i = 0; i < rows.length; i++) index[rows[i].key] = rows[i];
  return index;
}
const marks = signal(indexMarks(readMarks()));
export const shortcutEmblems = signal(true);
let checkedMarks: Record<string, Mark> | undefined;
let checkedPaths: string[] = [];
let checkedBookmarks: string[] = [];
let checkedAt = -10000;
let cursor = 0;
let badges: Record<string, number> = {};
export function shortcutBadge(path: string): string {
  return shortcutEmblems.value ? emblemText(badges[path] || 0, false) : "";
}
// Resolve local shortcuts in small batches outside rendering. File identity
// matters when a bookmarked directory has been replaced under the same name.
export function refreshBadges(
  time: number,
  places: { path: string }[],
  bookmarks: string[]
): boolean {
  if (!shortcutEmblems.value) return false;
  let changed = false;
  if (
    checkedMarks !== marks.value ||
    checkedBookmarks !== bookmarks ||
    (cursor >= checkedPaths.length && time - checkedAt >= 5000)
  ) {
    checkedAt = time;
    checkedBookmarks = bookmarks;
    checkedMarks = marks.value;
    cursor = 0;
    checkedPaths = [];
    const keys = Object.keys(marks.value);
    for (let i = 0; i < keys.length; i++) {
      if (!marks.value[keys[i]].emblems) continue;
      checkedPaths = places.map((place) => place.path).concat(bookmarks);
      break;
    }
    if (!checkedPaths.length) {
      changed = Object.keys(badges).length > 0;
      badges = {};
    }
  }
  const end = Math.min(cursor + 4, checkedPaths.length);
  while (cursor < end) {
    const path = checkedPaths[cursor++];
    if (!path.startsWith("/")) continue;
    const result = filesystem({ action: "stat", path });
    const bits =
      result.ok && result.entry
        ? marks.value[identity(result.entry, path)]?.emblems || 0
        : 0;
    if ((badges[path] || 0) !== bits) {
      badges[path] = bits;
      changed = true;
    }
  }
  return changed;
}
export function treeMark(path: string, id?: string): number {
  const key = identity(path === "/" && root.ok && root.entry ? root.entry : { id }, path);
  return marks.value[key]?.emblems || 0;
}
export function fileMark(entry: Entry, path: string): Mark {
  return marks.value[identity(entry, path)] || blank;
}
export function markStyle(foreground: string, background: string): string {
  return (
    (foreground ? "color:" + foreground + ";" : "") +
    (background ? "background:" + background + ";" : "")
  );
}
export function emblemText(bits: number, accessible: boolean): string {
  let text = "";
  for (let i = 0; i < symbols.length; i++)
    if (bits & (1 << i)) text += accessible ? ", " + labels[i] : symbols[i];
  return text;
}

export const marksOpen = signal(false);
const foreground = signal("");
const background = signal("");
const emblems = signal(0);
const mixed = signal(0);
const keepText = signal(false);
const keepFill = signal(false);
const caption = signal("");
let markKeys: string[] = [];
export function openMarks(explicit?: Entry[]): void {
  const tab = currentTab();
  const items = explicit || targets();
  if (!items.length) return;
  marks.value = indexMarks(readMarks());
  markKeys = [];
  const first = items[0];
  const initial = fileMark(first, entryPath(tab, first));
  let differentText = false;
  let differentFill = false;
  let differentBits = 0;
  for (const entry of items) {
    const key = identity(entry, entryPath(tab, entry));
    markKeys.push(key);
    const mark = marks.value[key] || blank;
    if (mark.foreground !== initial.foreground) differentText = true;
    if (mark.background !== initial.background) differentFill = true;
    differentBits |= mark.emblems ^ initial.emblems;
  }
  caption.value = items.length > 1 ? items.length + " items" : first.name;
  keepText.value = differentText;
  keepFill.value = differentFill;
  foreground.value = differentText ? "" : initial.foreground;
  background.value = differentFill ? "" : initial.background;
  mixed.value = differentBits;
  emblems.value = initial.emblems & ~differentBits;
  marksOpen.value = true;
}
function closeMarks(): void {
  markKeys = [];
  marksOpen.value = false;
  focusFiles();
}
function apply(): void {
  if (!validColor(foreground.value) || !validColor(background.value)) return;
  const rows = readMarks();
  const previous = indexMarks(rows);
  const changed: Record<string, boolean> = {};
  const next: Mark[] = [];
  for (let i = 0; i < markKeys.length; i++) {
    const key = markKeys[i];
    if (changed[key]) continue;
    changed[key] = true;
    const old = previous[key] || blank;
    const text = keepText.value ? old.foreground : foreground.value;
    const fill = keepFill.value ? old.background : background.value;
    const bits = (old.emblems & mixed.value) | emblems.value;
    if (text || fill || bits)
      next.push({ key, foreground: text, background: fill, emblems: bits });
  }
  for (let i = 0; i < rows.length; i++) if (!changed[rows[i].key]) next.push(rows[i]);
  writeData("explorer", "marks", JSON.stringify(next));
  marks.value = indexMarks(next);
  closeMarks();
}
function colorRow(text: boolean): Element {
  const color = text ? foreground : background;
  const keep = text ? keepText : keepFill;
  const label = text ? "Foreground" : "Background";
  function choose(value: string): void {
    keep.value = false;
    color.value = value;
  }
  const choices = palette.map((value) => (
    <button
      className="explorer-swatch"
      aria-label={label + " " + value}
      title={value}
      aria-pressed={color.value === value}
      style={"background:" + value + ";"}
      onClick={() => choose(value)}
    />
  ));
  return (
    <div>
      <p className="explorer-modal-line">
        {label}
        {keep.value ? " · Mixed (unchanged)" : ""}
      </p>
      <div className="explorer-mark-options">
        <input aria-label={label} value={color.value} onInput={choose} />
        {choices}
        <button onClick={() => choose("")}>Default</button>
      </div>
    </div>
  );
}
export function MarksDialog(): Element {
  const valid = validColor(foreground.value) && validColor(background.value);
  const options = labels.map((label, i) => {
    const bit = 1 << i;
    return (
      <button
        aria-pressed={(emblems.value & bit) !== 0}
        onClick={() => {
          mixed.value &= ~bit;
          emblems.value ^= bit;
        }}
      >
        {mixed.value & bit ? "– " : emblems.value & bit ? "✓ " : ""}
        {symbols[i]} {label}
      </button>
    );
  });
  return (
    <Dialog
      id="explorer-marks"
      open={() => marksOpen.value}
      label={() => "Highlights and emblems"}
      width={() => 490}
      onCancel={closeMarks}
      scrollable={true}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Highlights and emblems</h2>
        <p
          className="explorer-mark-preview"
          style={valid ? markStyle(foreground.value, background.value) : ""}
        >
          {emblemText(emblems.value, false)} {caption.value}
        </p>
        <p className="explorer-modal-note">Choose a color or enter #RRGGBB.</p>
        {colorRow(true)}
        {colorRow(false)}
        <p className="explorer-modal-line">
          Emblems{mixed.value ? " · – indicates mixed selection" : ""}
        </p>
        <div className="explorer-mark-options">{options}</div>
        <p when={!valid} role="alert">
          Enter six hexadecimal digits after # or choose Default.
        </p>
      </DialogBody>
      <DialogActions>
        <button
          onClick={() => {
            foreground.value = "";
            background.value = "";
            keepText.value = false;
            keepFill.value = false;
            mixed.value = 0;
            emblems.value = 0;
          }}
        >
          Clear all
        </button>
        <button onClick={closeMarks}>Cancel</button>
        <button disabled={!valid} onClick={apply}>
          Apply
        </button>
      </DialogActions>
    </Dialog>
  );
}
