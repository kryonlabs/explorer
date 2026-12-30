type Metrics = { width: number; columns: number; icon: number; height: number; mounted: number };
export function listMetrics(mode: string, available: number, size: number, beside: boolean): Metrics;
export function compactMetrics(
  area: { width: number; height: number; x: number },
  list: { x: number } | null | undefined,
  chars: number,
  metrics: Metrics
): { rows: number; width: number; first: number; end: number };
