import { signal } from "ziran";
import { desktopCapabilities } from "ziran/desktop/desktop";
import type { Element } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import { folderActions } from "./actions";
import {
  actionTool,
  changeTool,
  saveToolbar,
  toolbar,
  toolbarDefaults,
  withActions
} from "./toolbar";
import "./toolbar.css";

export const toolbarEditing = signal(false);
const draft = signal(toolbarDefaults());
const useSymbols = signal(false);
function available(): string[] {
  return folderActions().map((action) => action.id || "");
}
function toolName(id: string): string {
  if (!id.startsWith(actionTool)) return id;
  const key = id.slice(actionTool.length);
  const action = folderActions().find((item) => item.id === key);
  return action ? action.name : "";
}
export function editToolbar(symbolic: boolean): void {
  useSymbols.value = symbolic;
  draft.value = withActions(toolbar.value, available());
  toolbarEditing.value = true;
}
export function ToolbarEditor(props: {
  close: () => void;
  saveIcons: (symbolic: boolean) => void;
}): Element {
  const rows: Element[] = [];
  const order = draft.value;
  for (let i = 0; i < order.length; i++) {
    const tool = order[i];
    const name = toolName(tool.id);
    rows.push(
      <div className="explorer-tool-row">
        <button
          className="explorer-tool-toggle"
          aria-pressed={tool.visible}
          disabled={tool.id === "Location"}
          onClick={() => {
            draft.value = changeTool(order, i, 0);
          }}
        >
          {(tool.visible ? "✓ " : "○ ") + name}
        </button>
        <button
          aria-label={"Move " + name + " up"}
          disabled={i === 0}
          onClick={() => {
            draft.value = changeTool(order, i, -1);
          }}
        >
          ↑
        </button>
        <button
          aria-label={"Move " + name + " down"}
          disabled={i === order.length - 1}
          onClick={() => {
            draft.value = changeTool(order, i, 1);
          }}
        >
          ↓
        </button>
      </div>
    );
  }
  return (
    <Dialog
      id="explorer-edit-toolbar"
      open={() => toolbarEditing.value}
      label={() => "Configure toolbar"}
      width={() => 440}
      scrollable={true}
      onCancel={props.close}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Configure toolbar</h2>
        <p className="explorer-modal-note">
          Choose buttons and arrange them from left to right. Custom
          actions for folders run on the current folder.
        </p>
        {rows}
      </DialogBody>
      <DialogActions>
        <button
          disabled={!desktopCapabilities().icons}
          aria-pressed={useSymbols.value}
          onClick={() => {
            useSymbols.value = !useSymbols.value;
          }}
        >
          {useSymbols.value ? "✓ " : ""}Symbolic icons
        </button>
        <button
          onClick={() => {
            draft.value = withActions(toolbarDefaults(), available());
            useSymbols.value = false;
          }}
        >
          Reset
        </button>
        <button onClick={props.close}>Cancel</button>
        <button
          onClick={() => {
            saveToolbar(draft.value);
            props.saveIcons(useSymbols.value);
            props.close();
          }}
        >
          Save
        </button>
      </DialogActions>
    </Dialog>
  );
}
