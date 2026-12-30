import { print } from "ziran";
import { resolve } from "ziran/process/path";

export function output(line: string): void {
  print(line);
}
export function decodeName(name: string): string | undefined {
  try {
    return decodeURIComponent(name);
  } catch {
    return undefined;
  }
}
export function absolute(path: string): string {
  try {
    return resolve(path);
  } catch {
    return "";
  }
}
