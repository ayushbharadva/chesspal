import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ActivityBar } from '@/components/activity-bar';
import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { BumpOnRise } from '@/components/motion';
import { ListRow, Pill, ProgressBar, SectionTitle } from '@/components/ui';
import { guides } from '@/content';
import { courseLessons } from '@/content/course';
import { levelName } from '@/content/levels';
import { skillById } from '@/content/skills';
import { Spacing } from '@/constants/theme';
import { bestStars, nextCourseLesson, sectionFinished } from '@/course/path';
import { ROUTE_MAX_SCORE, routeTheme } from '@/daily-route/route';
import { SHOW_OPENINGS } from '@/constants/features';
import { lessonTarget } from '@/learning/lesson';
import { nextLesson } from '@/learning/next-lesson';
import { practiceDates } from '@/progress/activity';
import { useProgressStore } from '@/progress/store';
import { useLocalDate } from '@/hooks/use-local-date';
import { activityStreak } from '@/utils/date-key';
import { getGreeting } from '@/utils/greeting';
import { reviewQueue } from '@/workout/review';
import { ROUND_SIZE } from '@/workout/session';

/** What the next opening step asks of the player, as the row's detail and spoken label. */
const LESSON_STEPS = {
  resume: { detail: 'You left it part-way', action: 'Restart lesson' },
  review: { detail: 'Play it again from memory', action: 'Review lesson' },
  apply: { detail: 'Try the idea in a new position', action: 'Try a new position' },
  learn: { detail: 'Watch the moves, then play them', action: 'Start lesson' },
} as const;

export default function HomeScreen() {
  const today = useLocalDate();
  const hydrated = useProgressStore((state) => state.hydrated);
  const session = useProgressStore((state) => state.currentSession);
  const attempts = useProgressStore((state) => state.attempts);
  const completions = useProgressStore((state) => state.completions);
  const lessons = useProgressStore((state) => state.lessonProgress);
  const selectLesson = useProgressStore((state) => state.selectLesson);
  const startLesson = useProgressStore((state) => state.startLesson);
  const start = useProgressStore((state) => state.startPractice);
  const level = useProgressStore((state) => state.level);
  const rating = useProgressStore((state) => state.rating);
  const routeRuns = useProgressStore((state) => state.routeRuns);
  const course = useProgressStore((state) => state.courseProgress);
  const gameResults = useProgressStore((state) => state.gameResults);
  const sprintRuns = useProgressStore((state) => state.sprintRuns);
  const positionWins = useProgressStore((state) => state.positionWins);
  const startCourse = useProgressStore((state) => state.startCourse);
  const best = bestStars(course.results);
  const nextCourse = nextCourseLesson(best);
  // Until the rules are learned, the next lesson leads Home; afterwards it is a row.
  const learnFirst = Boolean(nextCourse) && !sectionFinished(courseLessons[0].section.id, best);
  const resumingCourse = nextCourse && course.current?.lessonId === nextCourse.lesson.id;
  function openCourse() {
    if (nextCourse && startCourse(nextCourse.lesson.id))
      router.push({ pathname: '/course/[id]', params: { id: nextCourse.lesson.id } });
  }
  const unfinished = session && session.phase !== 'complete';
  const doneToday = completions.some(
    (completion) => completion.dateKey === today && completion.mode !== 'route',
  );
  const routeToday = routeRuns.find((run) => run.dateKey === today);
  const routeActive = session?.mode === 'route' && session.phase !== 'complete';
  const reviews = reviewQueue(attempts, today).length;
  const streak = activityStreak(
    practiceDates({
      completions,
      lessons: lessons.attempts,
      courseResults: course.results,
      gameResults,
      sprintRuns,
      positionWins,
    }),
    today,
  );
  const step = nextLesson(lessons, today);
  const target = step ? lessonTarget(step.guideId, step.kind, step.targetId) : undefined;
  const lessonStep = step ? LESSON_STEPS[step.reason] : undefined;
  function openPractice(review = false) {
    if (!review && level === null && !unfinished) {
      router.push({ pathname: '/level', params: { then: 'practice' } });
      return;
    }
    if (start(review ? 'review' : 'daily')) router.push('/workout');
  }
  function openLesson() {
    if (!step || !hydrated) return;
    if (step.reason === 'learn') selectLesson(step.guideId, step.kind, step.targetId);
    else startLesson(step.guideId, step.kind, step.targetId, step.reason === 'review');
    router.push({ pathname: '/lesson/[id]', params: { id: step.guideId } });
  }
  return (
    <Screen edges={['top', 'left', 'right']}>
      <View style={styles.topBar}>
        <View style={styles.brand}>
          <BrandMark size={34} />
          <ThemedText type="headline">ChessPal</ThemedText>
        </View>
        <View style={styles.topActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Practice streak: ${streak} ${streak === 1 ? 'day' : 'days'}`}
            hitSlop={Spacing.two}
            onPress={() => router.push('/streak')}>
            <BumpOnRise value={streak}>
              <Pill
                icon="flame"
                tone={streak ? 'accent' : 'muted'}
                label={`${streak} ${streak === 1 ? 'day' : 'days'}`}
              />
            </BumpOnRise>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={Spacing.two}
            onPress={() => router.push('/settings')}>
            <Icon name="settings" size={22} color="textSecondary" />
          </Pressable>
        </View>
      </View>
      <ThemedText type="display" accessibilityRole="header" style={styles.greeting}>
        {getGreeting(new Date().getHours())}.
      </ThemedText>

      {hydrated && learnFirst && nextCourse && (
        <Card variant="hero">
          <Pill tone="onHero" icon="graduation-cap" label={nextCourse.unit.title} />
          <View style={styles.heroText}>
            <ThemedText type="title" themeColor="onHero">
              {nextCourse.lesson.title}
            </ThemedText>
            <ThemedText themeColor="onHeroSecondary">
              Lesson {nextCourse.index + 1} of {courseLessons.length}
            </ThemedText>
          </View>
          <Button
            variant="accent"
            icon="play"
            label={resumingCourse ? 'Continue learning' : 'Start learning'}
            onPress={openCourse}
          />
        </Card>
      )}

      {/* A plain card while the Learn lesson leads, so Home has one hero. */}
      <Card variant={learnFirst ? 'surface' : 'hero'}>
        <Pill
          tone={learnFirst ? 'accent' : 'onHero'}
          icon="puzzle"
          label={rating ? `${levelName(level)} · ${rating.value}` : levelName(level)}
        />
        <View style={styles.heroText}>
          <ThemedText
            type={learnFirst ? 'headline' : 'title'}
            themeColor={learnFirst ? 'text' : 'onHero'}>
            {unfinished
              ? 'Pick up where you left off'
              : doneToday
                ? 'Done for today!'
                : attempts.length
                  ? `${ROUND_SIZE} puzzles for today`
                  : 'Your first puzzles'}
          </ThemedText>
          <ThemedText themeColor={learnFirst ? 'textSecondary' : 'onHeroSecondary'}>
            {unfinished
              ? `${session.results.length} of ${session.puzzleIds.length} done.`
              : doneToday
                ? 'Play more whenever you like.'
                : 'Find the best move in each one.'}
          </ThemedText>
        </View>
        {unfinished && (
          <ProgressBar
            value={session.results.length / session.puzzleIds.length}
            track={learnFirst ? 'surfaceMuted' : 'heroOverlay'}
            fill={learnFirst ? 'accentFill' : 'heroAccent'}
          />
        )}
        <Button
          variant={learnFirst ? 'secondary' : 'accent'}
          icon={hydrated ? 'play' : undefined}
          disabled={!hydrated}
          label={
            !hydrated
              ? 'Loading…'
              : unfinished
                ? 'Resume puzzles'
                : doneToday
                  ? 'Play more puzzles'
                  : 'Start puzzles'
          }
          onPress={() => openPractice()}
        />
      </Card>

      {!unfinished && reviews > 0 && (
        <ListRow
          icon="rotate-ccw"
          title={`Review ${reviews} puzzle${reviews === 1 ? '' : 's'}`}
          detail="Try earlier puzzles again"
          onPress={() => openPractice(true)}
        />
      )}

      {hydrated && !learnFirst && nextCourse && (
        <>
          <SectionTitle>Learn</SectionTitle>
          <ListRow
            icon="graduation-cap"
            title={nextCourse.lesson.title}
            detail={`${nextCourse.unit.title} · lesson ${nextCourse.index + 1}`}
            accessibilityLabel={resumingCourse ? 'Continue learning' : 'Start learning'}
            onPress={openCourse}
          />
        </>
      )}

      {hydrated && !learnFirst && (
        <>
          <SectionTitle>Play</SectionTitle>
          <ListRow
            icon="swords"
            title="Play the computer"
            detail="A full game at your strength"
            onPress={() => router.navigate('/play')}
          />
        </>
      )}

      <SectionTitle>Daily challenge</SectionTitle>
      <ListRow
        icon="mountain"
        title={routeToday ? `${routeToday.score} points today` : skillById[routeTheme(today)].name}
        detail={
          routeToday
            ? 'New challenge tomorrow'
            : routeActive
              ? 'In progress. Tap to continue.'
              : `5 puzzles · score up to ${ROUTE_MAX_SCORE}`
        }
        accessibilityLabel={
          routeToday
            ? "See today's challenge"
            : routeActive
              ? 'Resume daily challenge'
              : 'Open daily challenge'
        }
        onPress={() => router.push('/daily-route')}
      />

      {hydrated && SHOW_OPENINGS && (
        <>
          <SectionTitle>Openings</SectionTitle>
          {step && target && lessonStep ? (
            <ListRow
              icon="book-open"
              title={guides.find((guide) => guide.id === step.guideId)!.title}
              detail={lessonStep.detail}
              accessibilityLabel={lessonStep.action}
              onPress={openLesson}
            />
          ) : (
            <ListRow
              icon="book-open"
              title="All lessons tried"
              detail="Replay any opening to keep it fresh"
              onPress={() => router.navigate('/openings')}
            />
          )}
        </>
      )}

      <SectionTitle>This week</SectionTitle>
      <Card>
        <ActivityBar />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.one },
  greeting: { paddingTop: Spacing.two },
  heroText: { gap: Spacing.two, paddingRight: Spacing.five },
});
