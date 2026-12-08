import { gameStatus, isDrillPosition, readPosition } from '@/chess';
import { WON_POSITION_GROUPS, wonPositionById, wonPositions } from '@/content/won-positions';

const JARGON = /\b(independent|independently|recall|transfer|scaffold|assisted)\b/i;

describe('won positions', () => {
  it('has unique ids and a few positions in every group', () => {
    expect(Object.keys(wonPositionById)).toHaveLength(wonPositions.length);
    for (const { group } of WON_POSITION_GROUPS)
      expect(wonPositions.filter((position) => position.group === group).length).toBeGreaterThan(3);
  });

  it.each(wonPositions.map((position) => [position.id, position]))(
    '%s is a legal game in progress, verified as clearly winning',
    (_id, position) => {
      expect(isDrillPosition(position.fen)).toBe(false);
      expect(readPosition(position.fen).turn).toMatch(/^[wb]$/);
      expect(gameStatus([], position.fen).reason).toBeNull();
      expect(position.verification.depth).toBeGreaterThanOrEqual(20);
      expect(position.verification.scoreCp).toBeGreaterThanOrEqual(600);
      expect(position.title.length).toBeLessThanOrEqual(30);
      expect(position.tip.length).toBeLessThanOrEqual(80);
      expect(position.tip).not.toMatch(JARGON);
    },
  );
});
