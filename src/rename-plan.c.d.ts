export function planRenames(
  paths: string[],
  names: string[],
  occupied: (path: string) => boolean,
  parentPath: (path: string) => string,
  joinPath: (base: string, name: string) => string
): { steps: { index: number; destination: string }[]; problem: string };
