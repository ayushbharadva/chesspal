# 0020: Milestones, goals with tiers for practice and skill

Date: 2026-12-09. Status: accepted; the celebration haptic still to be checked on a real Android phone.

## Context

Players can see their streak and rating, but nothing marks steady progress across the app or sets the next goal. Studies of badges in learning apps find they raise engagement by making progress visible and goals clear, while badges that reward app use alone do not help learning ([NSF](https://par.nsf.gov/biblio/10290885-do-badges-increase-student-engagement-motivation), [arXiv](https://arxiv.org/pdf/2512.08551), [Uni Frankfurt](https://publikationen.ub.uni-frankfurt.de/files/79036/1-s2.0-S2772503023000324-main.pdf)). Chess.com's achievements and Duolingo's tiered achievements are the familiar models ([Chess.com](https://support.chess.com/en/articles/8618496-what-are-achievements), [Duolingo](https://blog.duolingo.com/achievement-badges)).

## Decision

- **Ten milestones with 40 tiers,** each measured from progress the app already saves; none rewards opening the app:
  - Puzzle solver: 10, 50, 100, 250, 500 and 1000 puzzles solved without help.
  - Streak: a best streak of 3, 7, 14, 30, 60 and 100 days.
  - Puzzle rating: 700, 1000, 1300 and 1600, where each level above Beginner starts. It counts only after 20 rated puzzles, so a level picked at the start earns nothing.
  - Learn: each course section finished.
  - Beat the computer: a win at each strength, Beginner to Expert. Finish the win games do not count.
  - Puzzle sprint: 10, 20 and 30 solved in a timed sprint; No timer runs do not count.
  - Finish the win: checkmate from 1, 10 and all 20 won positions, each counted once.
  - Daily challenge: finished on 1, 7 and 30 days.
  - Square trainer: 10, 20 and 30 squares in one round.
  - Skills: 1, 4 and all 8 skills mastered at one level.
- **Earned tiers are saved for good** as `earnedMilestones`, with the date earned. Games, sprints, won positions and square-trainer scores are trimmed to the latest ones, so working milestones out again each time could take one away.
- **Older saves earn theirs quietly.** At every launch the app saves any tier already reached without a celebration, so existing players are not shown weeks-old milestones. A saved milestone or tier that no longer exists is dropped rather than failing the save.
- **A celebration screen after the practice that earns one:** a puzzle round, daily challenge, sprint, game, won position, Learn lesson or square-trainer round. It lists every tier earned at once, with a success haptic and no sound ([decision 0006](0006-sound-effects.md)). When the day's streak screen is due too, it comes first and its Continue leads to the milestones.
- **Where they show:** a Milestones row on Progress ("12 of 40 earned") opens a list, earned first, with each next goal and, where it makes sense, a bar such as "32 / 50". Streak, rating, Learn and computer milestones show only the goal: a best streak, a rating or a strength does not add up like a count.
- **Code:** the definitions in `src/milestones/milestones.ts`, the measures in `src/milestones/measure.ts`, saving in the store's `awardMilestones`, `src/hooks/use-celebrations.ts` on finish screens and `src/hooks/use-milestone-sync.ts` in the root layout.

## Consequences

- A milestone added later is earned quietly at the next launch by players who already reached it.
- Changing a goal does not take away a tier already saved.
- Navigation tests start with every tier earned, as they start with the day's streak celebrated, so other tests are not interrupted.

## Alternatives considered

- **About 40 one-off badges:** busier to browse and no next goal once one is earned.
- **A banner on each finish screen:** less interruption, but easy to miss and needs changes to six screens.
- **Working milestones out again each time:** no saved data, but trimmed history could take one away.
- **Perfect daily challenge as a tier:** each milestone has one measure, so the daily challenge counts days instead.
