import { parseJson, readData, signal, writeData } from "ziran";

export type Tool = { id: string; visible: boolean };
export const actionTool = "action:";
const standard = [
  "Back",
  "Forward",
  "Up",
  "Home",
  "Location",
  "Reload",
  "Search",
  "Icons",
  "Detailed list"
];
const optional = [
  "Compact",
  "New tab",
  "New folder",
  "Split view",
  "Hidden files",
  "Terminal",
  "Undo",
  "Redo",
  "Trash",
  "Menu",
  "New window",
  "Zoom out",
  "Normal size",
  "Zoom in",
  "View switcher"
];

export function toolbarDefaults(): Tool[] {
  const tools = standard.map((id) => ({ id, visible: true }));
  for (let i = 0; i < optional.length; i++)
    tools.push({ id: optional[i], visible: false });
  return tools;
}
export const toolbar = signal<Tool[]>(toolbarDefaults());
export function loadToolbar(): void {
  const parsed = parseJson(readData("explorer", "toolbar", "[]"));
  const defaults = toolbarDefaults();
  const order: Tool[] = [];
  const seen: string[] = [];
  if (parsed.ok && Array.isArray(parsed.value)) {
    for (let i = 0; i < parsed.value.length; i++) {
      const tool = parsed.value[i] as Tool;
      if (!tool || typeof tool.visible !== "boolean" || seen.indexOf(tool.id) >= 0)
        continue;
      if (
        standard.indexOf(tool.id) < 0 &&
        optional.indexOf(tool.id) < 0 &&
        (typeof tool.id !== "string" || !tool.id.startsWith(actionTool))
      )
        continue;
      seen.push(tool.id);
      order.push({ id: tool.id, visible: tool.id === "Location" || tool.visible });
    }
  }
  for (let i = 0; i < defaults.length; i++)
    if (seen.indexOf(defaults[i].id) < 0) order.push(defaults[i]);
  toolbar.value = order;
}
// Drop buttons for removed actions and offer new ones at the end.
export function withActions(order: Tool[], ids: string[]): Tool[] {
  const next = order.filter(
    (tool) =>
      !tool.id.startsWith(actionTool) ||
      ids.indexOf(tool.id.slice(actionTool.length)) >= 0
  );
  for (let i = 0; i < ids.length; i++) {
    const id = actionTool + ids[i];
    if (!next.some((tool) => tool.id === id)) next.push({ id, visible: false });
  }
  return next;
}
export function saveToolbar(order: Tool[]): void {
  writeData("explorer", "toolbar", JSON.stringify(order));
  toolbar.value = order;
}
export function changeTool(order: Tool[], index: number, step: number): Tool[] {
  const dest = index + step;
  if (!order[index] || !order[dest]) return order;
  const next = order.map((t) => t);
  const tool = order[index];
  if (step === 0)
    next[index] = { id: tool.id, visible: tool.id === "Location" || !tool.visible };
  else {
    next[index] = order[dest];
    next[dest] = tool;
  }
  return next;
}
