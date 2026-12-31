export function planRenames(
  paths: string[],
  names: string[],
  occupied: (path: string) => boolean
): { steps: { index: number; destination: string }[]; problem: string };
