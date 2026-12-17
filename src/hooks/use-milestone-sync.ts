import { useEffect } from 'react';

import { useLocalDate } from '@/hooks/use-local-date';
import { useProgressStore } from '@/progress/store';

/** Once progress loads, quietly saves milestones already reached, such as an older save's. */
export function useMilestoneSync() {
  const today = useLocalDate();
  const hydrated = useProgressStore((state) => state.hydrated);
  useEffect(() => {
    if (hydrated) useProgressStore.getState().awardMilestones(today);
  }, [hydrated, today]);
}
