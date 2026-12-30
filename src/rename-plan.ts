import * as core from "./rename-plan.c";
import { joinPath, parentPath } from "./model";

type Step = { index: number; destination: string };

// Compare decoded paths within a single namespace. Keep the original source
// indices so each provider receives its own revision or unmodified URI.
export function planRenames(
  paths: string[],
  names: string[],
  occupied: (path: string) => boolean
): { steps: Step[]; problem: string } {
  return core.planRenames(paths, names, occupied, parentPath, joinPath);
}
