type Metrics = { width: number; columns: number; icon: number; height: number; mounted: number; inset: number };
export function listMetrics(mode: string, available: number, size: number, beside: boolean): Metrics;
export function compactMetrics(
  area: { width: number; height: number; x: number },
  list: { x: number } | null | undefined,
  chars: number,
  metrics: Metrics
): { rows: number; width: number; first: number; end: number };
export function compactWheelTarget(
  area: { x: number; width: number },
  list: { x: number; width: number },
  event: import("ziran").WheelEvent
): number;
