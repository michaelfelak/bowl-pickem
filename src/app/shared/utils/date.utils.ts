const easternTimeZone = 'America/New_York';
const easternPartsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: easternTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function hasUnfilledBonusPointGames(
  picks: Array<{ points?: number | string }> | undefined
): boolean {
  const pointCounts = (picks || []).reduce(
    (counts, pick) => {
      const points = Number(pick.points);
      if (points === 3) counts.three++;
      if (points === 5) counts.five++;
      if (points === 10) counts.ten++;
      return counts;
    },
    { three: 0, five: 0, ten: 0 }
  );

  return pointCounts.three < 5 || pointCounts.five < 5 || pointCounts.ten < 1;
}

export function parseEasternTimestamp(
  value: string | Date | undefined
): Date | undefined {
  if (!value) {
    return undefined;
  }

  if (value instanceof Date) {
    return value;
  }

  const match = value.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(?:Z|[+-]\d{2}:?\d{2})?$/
  );
  if (!match) {
    return new Date(value);
  }

  const [, year, month, day, hour, minute, second = '0', fraction = '0'] = match;
  const milliseconds = Number(`0.${fraction}`) * 1000;
  const utcGuess = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    milliseconds
  );
  const offset = getEasternOffsetMinutes(new Date(utcGuess));

  return new Date(utcGuess - offset * 60 * 1000);
}

function getEasternOffsetMinutes(date: Date): number {
  const parts = easternPartsFormatter.formatToParts(date);
  const values: Record<string, number> = {};
  parts.forEach((part) => {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  });

  const easternAsUtc = Date.UTC(
    values['year'],
    values['month'] - 1,
    values['day'],
    values['hour'],
    values['minute'],
    values['second']
  );

  return (easternAsUtc - date.getTime()) / 60000;
}
