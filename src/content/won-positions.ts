import positionData from '../../content/won-positions.json';

import { type WonPosition, type WonPositionGroup } from '@/content/types';

export const wonPositions = positionData as WonPosition[];
export const wonPositionById = Object.fromEntries(
  wonPositions.map((position) => [position.id, position]),
) as Record<string, WonPosition>;

export const WON_POSITION_GROUPS: readonly { group: WonPositionGroup; title: string }[] = [
  { group: 'queen', title: 'Extra queen' },
  { group: 'rook', title: 'Extra rook' },
  { group: 'piece', title: 'Extra piece' },
];
