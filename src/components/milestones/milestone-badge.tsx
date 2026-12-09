import { type IconName } from '@/components/icon';
import { IconBadge } from '@/components/ui';
import { type MilestoneId } from '@/milestones/milestones';

const MILESTONE_ICONS: Record<MilestoneId, IconName> = {
  'puzzles-solved': 'puzzle',
  streak: 'flame',
  'puzzle-rating': 'chart',
  'learn-course': 'graduation-cap',
  'computer-wins': 'swords',
  sprint: 'timer',
  'finish-the-win': 'trophy',
  'daily-challenge': 'mountain',
  'square-trainer': 'eye',
  skills: 'target',
};

/** A milestone's icon: in brass once a tier is earned, muted before. */
export function MilestoneBadge({
  id,
  earned,
  size = 40,
}: {
  id: MilestoneId;
  earned: boolean;
  size?: number;
}) {
  return <IconBadge name={MILESTONE_ICONS[id]} tone={earned ? 'accent' : 'muted'} size={size} />;
}
