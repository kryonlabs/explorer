import { bounds } from "ziran";
import type { Element } from "ziran";
import { Popover } from "ziran/ui/popover";
import { editingLocation } from "./store";
import { acceptLocation, highlighted, suggestions } from "./location";

export function LocationList(): Element {
  const rows: Element[] = [];
  const list = suggestions.value;
  const start = Math.max(0, Math.min(highlighted.value - 3, list.length - 7));
  for (let i = start; i < list.length && i < start + 7; i++) {
    const path = list[i];
    const active = i === highlighted.value;
    rows.push(
      <button
        role="option"
        aria-selected={active}
        className={active ? "explorer-suggestion active" : "explorer-suggestion"}
        onPointerDown={() => {
          acceptLocation(path);
          return true;
        }}
      >
        {path}
      </button>
    );
  }
  return (
    <Popover
      id="explorer-completions"
      anchor="explorer-address"
      persistent={true}
      open={() => editingLocation.value && suggestions.value.length > 0}
      width={() => {
        const box = bounds("explorer-address");
        return box ? box.width : 320;
      }}
      className="explorer-menu"
    >
      <div className="explorer-suggestions" role="listbox" aria-label="Locations">
        {rows}
      </div>
    </Popover>
  );
}
