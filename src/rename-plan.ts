import { joinPath, parentPath } from "./model";

type Step = { index: number; destination: string };

// Compare decoded paths within a single namespace. Keep the original source
// indices so each provider receives its own revision or unmodified URI.
export function planRenames(
  paths: string[],
  names: string[],
  occupied: (path: string) => boolean
): { steps: Step[]; problem: string } {
  const steps: Step[] = [];
  const sources: Record<string, number> = {};
  const destinations: Record<string, number> = {};
  const targets: string[] = [];
  const fail = (problem: string) => ({ steps: [], problem });
  if (!paths.length || paths.length !== names.length)
    return fail("Select items to rename");
  for (let i = 0; i < paths.length; i++) {
    const name = names[i];
    if (
      !name ||
      name === "." ||
      name === ".." ||
      name.indexOf("/") >= 0 ||
      name.indexOf("\0") >= 0
    )
      return fail("Enter one file or folder name");
    const path = paths[i];
    if (sources[path]) return fail("Repeated source: " + path);
    sources[path] = i + 1;
    const destination = joinPath(parentPath(path), name);
    if (destinations[destination]) return fail("Duplicate destination: " + name);
    destinations[destination] = i + 1;
    targets.push(destination);
  }
  // Start at each free name, then walk backwards to free the next name.
  let changed = 0;
  for (let i = 0; i < paths.length; i++) {
    if (paths[i] === targets[i]) continue;
    changed++;
    let parent = parentPath(paths[i]);
    while (parent !== "/") {
      if (sources[parent] && sources[parent] !== destinations[parent])
        return fail("Rename the folder and its contents separately: " + parent);
      parent = parentPath(parent);
    }
    if (sources[targets[i]]) continue;
    if (occupied(targets[i])) return fail("Already exists: " + names[i]);
    let next = i + 1;
    while (next) {
      const index = next - 1;
      steps.push({ index, destination: targets[index] });
      next = destinations[paths[index]];
    }
  }
  if (steps.length !== changed)
    return fail("Names form a cycle. Rename one item separately first.");
  return { steps, problem: "" };
}
