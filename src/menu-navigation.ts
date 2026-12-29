// Skip dividers and unavailable commands, including at either end of a menu.
export function menuTarget(
  key: string,
  items: { disabled?: boolean; kind?: string }[],
  current: number
): number {
  const count = items.length;
  const step = key === "ArrowUp" || key === "End" ? -1 : 1;
  if (key === "Home") current = -1;
  else if (key === "End") current = count;
  else if (key !== "ArrowDown" && key !== "ArrowUp") return -1;
  for (let i = 0; i < count; i++) {
    current = (current + step + count) % count;
    const item = items[current];
    if (!item.disabled && item.kind !== "separator") return current;
  }
  return -1;
}

// Use the same letter for the toolbar popup as the native menu bar.
export function menuAccess(
  key: string,
  items: { accessKey?: string; disabled?: boolean }[]
): number {
  if (key.length !== 1) return -1;
  const letter = key.toUpperCase();
  return items.findIndex(
    (item) => !item.disabled && item.accessKey?.toUpperCase() === letter
  );
}
