import { StandingsEntry } from '../services/bowl.model';

export type StandingsSortKey =
  | 'current_points'
  | 'correct_picks'
  | 'remaining_points'
  | 'possible_points';

export type SortDirection = 'ascending' | 'descending';

const numericValue = (
  entry: StandingsEntry,
  key: StandingsSortKey
): number => entry[key] ?? 0;

export function rankStandings(entries: StandingsEntry[]): StandingsEntry[] {
  const rankedEntries = [...entries].sort(
    (first, second) =>
      numericValue(second, 'current_points') -
      numericValue(first, 'current_points')
  );

  let rank = 0;
  let previousPoints: number | undefined;

  return rankedEntries.map((entry, index) => {
    const points = numericValue(entry, 'current_points');
    if (points !== previousPoints) {
      rank = index + 1;
      previousPoints = points;
    }

    return { ...entry, rank };
  });
}

export function sortStandings(
  entries: StandingsEntry[],
  key: StandingsSortKey,
  direction: SortDirection
): StandingsEntry[] {
  const multiplier = direction === 'ascending' ? 1 : -1;

  return [...entries].sort(
    (first, second) =>
      (numericValue(first, key) - numericValue(second, key)) * multiplier
  );
}
