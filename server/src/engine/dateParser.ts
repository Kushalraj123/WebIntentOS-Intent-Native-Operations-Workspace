export interface ParsedDateRange {
  fromDate: string;
  toDate: string;
  periodLabel: string;
}

export function parseNaturalDateRange(text: string, referenceDate: Date = new Date()): ParsedDateRange | null {
  const lower = text.toLowerCase();

  if (/\blast\s+month\b|\bprevious\s+month\b/.test(lower)) {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 0, 23, 59, 59, 999);
    const monthName = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    return {
      fromDate: start.toISOString(),
      toDate: end.toISOString(),
      periodLabel: monthName
    };
  }

  if (/\bthis\s+month\b|\bcurrent\s+month\b/.test(lower)) {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(referenceDate);
    const monthName = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    return {
      fromDate: start.toISOString(),
      toDate: end.toISOString(),
      periodLabel: `${monthName} (MTD)`
    };
  }

  const lastNDays = lower.match(/last\s+(\d+)\s+days?/);
  if (lastNDays) {
    const days = Number(lastNDays[1]);
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - days);
    start.setHours(0, 0, 0, 0);
    return {
      fromDate: start.toISOString(),
      toDate: referenceDate.toISOString(),
      periodLabel: `Last ${days} Days`
    };
  }

  if (/\blast\s+week\b/.test(lower)) {
    const start = new Date(referenceDate);
    start.setDate(start.getDate() - 7);
    start.setHours(0, 0, 0, 0);
    return {
      fromDate: start.toISOString(),
      toDate: referenceDate.toISOString(),
      periodLabel: 'Last 7 Days'
    };
  }

  return null;
}

export function parseThresholdDays(text: string): number | null {
  const lower = text.toLowerCase();
  const wordMap: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    ten: 10,
    fourteen: 14,
    thirty: 30
  };
  const numMatch = lower.match(/(?:more\s+than|over|older\s+than|>\s*|exceeding)\s+(\d+)\s+days?/);
  if (numMatch) return Number(numMatch[1]);

  const wordMatch = lower.match(/(?:more\s+than|over|older\s+than|exceeding)\s+(one|two|three|four|five|six|seven|ten|fourteen|thirty)\s+days?/);
  if (wordMatch) return wordMap[wordMatch[1]] ?? null;

  return null;
}
