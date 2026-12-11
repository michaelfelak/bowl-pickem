import { StandingsEntry } from '../services/bowl.model';
import { rankStandings, sortStandings } from './standings.utils';

describe('standings utilities', () => {
  const entries: StandingsEntry[] = [
    { entry_id: 1, current_points: 10, correct_picks: 4 },
    { entry_id: 2, current_points: 25, correct_picks: 3 },
    { entry_id: 3, current_points: 25, correct_picks: 5 },
  ];

  it('assigns competition ranks without mutating the input', () => {
    const ranked = rankStandings(entries);

    expect(ranked.map((entry) => [entry.entry_id, entry.rank])).toEqual([
      [2, 1],
      [3, 1],
      [1, 3],
    ]);
    expect(entries[0].rank).toBeUndefined();
  });

  it('sorts by a selected metric in either direction', () => {
    expect(
      sortStandings(entries, 'correct_picks', 'descending').map(
        (entry) => entry.entry_id
      )
    ).toEqual([3, 1, 2]);
    expect(
      sortStandings(entries, 'current_points', 'ascending').map(
        (entry) => entry.entry_id
      )
    ).toEqual([1, 2, 3]);
  });

  it('treats missing numeric values as zero', () => {
    const result = sortStandings(
      [{ entry_id: 1 }, { entry_id: 2, possible_points: 4 }],
      'possible_points',
      'descending'
    );

    expect(result.map((entry) => entry.entry_id)).toEqual([2, 1]);
  });
});
