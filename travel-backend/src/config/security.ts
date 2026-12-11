type DurationUnit = 's' | 'm' | 'h' | 'd';

const DURATION_UNITS_MS: Record<DurationUnit, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

function isDurationUnit(value: string): value is DurationUnit {
  return value in DURATION_UNITS_MS;
}

export function parseDurationMs(duration: string): number {
  const match = /^(\d+)(s|m|h|d)$/.exec(duration.trim());

  if (!match) {
    throw new Error(`Invalid duration format: "${duration}". Expected e.g. "15m", "7d"`);
  }

  const [, amount, unit] = match;
  if (!amount || !unit || !isDurationUnit(unit)) {
    throw new Error(`Invalid duration format: "${duration}". Expected e.g. "15m", "7d"`);
  }

  return Number(amount) * DURATION_UNITS_MS[unit];
}