import { readData, signal, writeData } from "ziran";

export const previewVisible = signal(false);
export const embeddedPreview = signal(
  readData<string>("explorer", "embedded-preview", "0") === "1"
);
export function togglePlacement(): void {
  embeddedPreview.value = !embeddedPreview.value;
  writeData("explorer", "embedded-preview", embeddedPreview.value ? "1" : "0");
}
export function loadPreview(): void {
  previewVisible.value = readData<string>("explorer", "preview-pane", "0") === "1";
}
export function togglePreview(): void {
  previewVisible.value = !previewVisible.value;
  writeData("explorer", "preview-pane", previewVisible.value ? "1" : "0");
}
