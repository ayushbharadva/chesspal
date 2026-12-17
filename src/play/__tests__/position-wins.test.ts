import { type WonPosition } from '@/content/types';
import { newGame, newPositionGame, playPlayerMove, resign } from '@/play/game';
import {
  addPositionWin,
  KEPT_POSITION_WINS,
  type PositionWin,
  positionWinFor,
  wonPositionIds,
} from '@/play/position-wins';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import { emptyProgress } from '@/progress/types';
import { decodeProgress, validProgress } from '@/storage/schema';
import { dateKey } from '@/utils/date-key';

const state = useProgressStore.getState;
/** Rook to a8 is checkmate. */
const backRank: WonPosition = {
  id: 'back-rank',
  group: 'rook',
  title: 'Back rank',
  fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
  tip: 'Use the open back rank.',
  verification: { engine: 'test', depth: 20, checkedAt: '2026-12-08T00:00:00Z', scoreCp: 99_999 },
};
const NOW = new Date('2026-12-08T10:00:00Z');

beforeEach(() => useProgressStore.setState({ ...emptyProgress(), hydrated: true }));

describe('position wins', () => {
  it('keeps only a checkmate by the player in a won position', () => {
    const won = playPlayerMove(newPositionGame(backRank), 'a1a8');
    expect(positionWinFor(won, NOW)).toEqual({
      id: won.id,
      positionId: 'back-rank',
      dateKey: dateKey(NOW),
      finishedAt: NOW.toISOString(),
    });
    expect(positionWinFor(newPositionGame(backRank))).toBeNull();
    expect(positionWinFor(resign(newPositionGame(backRank)))).toBeNull();
    expect(positionWinFor(resign(newGame(5, 'w')))).toBeNull();
  });

  it('adds a win once, keeps the latest, and lists the positions won', () => {
    const win = (index: number): PositionWin => ({
      id: `game-${index}`,
      positionId: `position-${index % 3}`,
      dateKey: '2026-12-08',
      finishedAt: NOW.toISOString(),
    });
    expect(addPositionWin([win(1)], win(1))).toEqual([win(1)]);
    const many = Array.from({ length: KEPT_POSITION_WINS + 5 }, (_, index) => win(index)).reduce(
      addPositionWin,
      [],
    );
    expect(many).toHaveLength(KEPT_POSITION_WINS);
    expect(many[0].id).toBe('game-5');
    expect(wonPositionIds(many)).toEqual(new Set(['position-0', 'position-1', 'position-2']));
  });

  it('saves a won position apart from game results and counts it as a practice day', () => {
    state().recordGame(resign(newPositionGame(backRank)));
    expect(state().positionWins).toEqual([]);
    const won = playPlayerMove(newPositionGame(backRank), 'a1a8');
    state().recordGame(won);
    state().recordGame(won);
    expect(state().positionWins).toEqual([expect.objectContaining({ positionId: 'back-rank' })]);
    expect(state().gameResults).toEqual([]);
    expect(practiceDates({ positionWins: state().positionWins })).toEqual([dateKey()]);
  });

  it('loads saves from before won positions with none, and rejects malformed ones', () => {
    const { positionWins: _wins, ...older } = emptyProgress();
    expect(decodeProgress(JSON.stringify({ state: older, version: 1 })).state.positionWins).toEqual(
      [],
    );
    state().recordGame(playPlayerMove(newPositionGame(backRank), 'a1a8'));
    const saved = state().positionWins[0];
    expect(validProgress({ ...emptyProgress(), positionWins: [saved] })).toBe(true);
    for (const broken of [
      { positionId: 7 },
      { dateKey: 'yesterday' },
      { finishedAt: 'soon' },
      { id: undefined },
    ])
      expect(validProgress({ ...emptyProgress(), positionWins: [{ ...saved, ...broken }] })).toBe(
        false,
      );
    expect(validProgress({ ...emptyProgress(), positionWins: 'none' })).toBe(false);
  });
});
