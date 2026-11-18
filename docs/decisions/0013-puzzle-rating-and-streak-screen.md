# 0013: A puzzle rating that moves the level, and a streak screen

Date: 2026-11-18. Status: accepted.

## Context

After using the app on an iPhone, the owner said it met the MVP but did not make them want to come back. They learn chess on Duolingo and Chess.com, where free plans cap them at about three lessons and three puzzles a day, and they will not pay to learn chess. ChessPal's reason to exist is learning and practice with no limits: no energy, no daily cap, no paywall. A review found two missing pulls: no sign that the player is getting better, and a streak that was easy to miss (a small number in Home's corner).

## Decision

- **One puzzle rating, on the Lichess scale of the bundled puzzles.** Elo with K = 40 for the first 20 rated puzzles, then 20, and a floor of 100. A new rating starts in the middle of the chosen level's band (550, 850, 1150, 1450, 1750).
- **Only first tries are rated**, in any round: practice, skills or the daily challenge. A hint, the answer or a wrong move counts as a miss. Reviews and repeats leave the rating alone, so it cannot be raised by replaying known puzzles. Learn lessons are not rated.
- **The level follows the rating**, using the content pipeline's bands (under 700, 700, 1000, 1300, 1600). A level change from the rating applies to the next round; it does not swap puzzles in the round being played. Choosing a level by hand starts the rating again from that level's middle unless the rating already sits in it; the best rating is kept.
- **Where it shows:** a +/− pill on the feedback card after each rated puzzle, a rating card on Results that counts from the old value to the new one and names a new level, the rating beside the level on Home and Puzzles, and current and best rating on Progress.
- **Results headline matches the score:** "Perfect round!", "Nice work!" for at least half without help, otherwise "Keep going!".
- **A streak screen once a day:** the first finished round or Learn lesson of the day opens a full screen with the streak count, the week and one line of encouragement, with a chime and a success haptic. Home's streak pill reads "3 days" rather than a bare number.
- **Older saves** start at the middle of their saved level with no rated puzzles, and see the streak screen after their next finished practice.

## Consequences

- The rating measures puzzles only. Learn lessons and the square trainer do not move it.
- Skill progress is kept per level, so crossing into a new level shows that level's skill progress, as when the level was changed by hand.
- The streak screen covers Results for its first round of the day; navigation tests mark the day as celebrated unless they test the screen.

## Alternatives considered

- **Glicko-2:** more accurate on few games, but more state and harder to explain. Elo with a larger early K settles a mis-chosen start quickly enough.
- **Rating shown beside manual levels:** a level and a rating that disagree would confuse the player.
- **Rating every attempt:** reviews would inflate the number.
- **A single capped "Today" session:** rejected because it copies the free-plan limits the owner is leaving.
