# 0017: Puzzle sprint, a timed run of puzzles

Date: 2026-12-08, modes added 2026-12-09. Status: accepted; clock and pauses on a real Android phone still to be checked.

## Context

Puzzle rounds are five careful puzzles with hints, retries and Back one move. The owner asked for a fast, replayable mode that brings players back for a few minutes at a time, like [Chess.com Puzzle Rush](https://www.chess.com/news/view/puzzle-rush-chess-coms-new-addictive-feature) and [Lichess Puzzle Storm](https://lichess.org/page/storm). The 3,200 bundled puzzles, rated 400 to 1899, are enough to build it without new content.

## Decision

- **3 lives, and a length the player picks.** The Start card offers 1, 2, 3 or 5 minutes, or no timer, like Chess.com's 3-minute, 5-minute and Survival modes; 3 minutes is the default and Lichess's length. The pick is saved and the card opens on it next time. With no timer the run ends only on the third miss, or with "You solved them all!" once every puzzle has been used. The 3 lives are Chess.com's rule, simpler than Lichess's "a mistake costs 10 seconds". A wrong move costs a life and the third ends the run; there are no hints, retries or undo.
- **Everyone starts easy.** Puzzle 1 is aimed at a rating of 400 and each next puzzle 35 points higher (about 1100 by puzzle 21, 1870 by puzzle 43), whether the last was solved or missed. Best scores mean the same at every level, and the first minute is a warm-up. A puzzle is picked at random within 50 points of the target, widening by 50 until one fits, and never twice in a run.
- **Moves are checked like any puzzle,** with `checkPuzzleMove`, so any checkmating move counts. The opponent's reply follows after the usual pause.
- **The clock uses real time,** so switching to another app does not pause it. It keeps running during the short pauses after a puzzle: 400 ms after a solve, and 1 second after a miss while an arrow shows the right move.
- **The sprint stands apart from careful practice.** It does not change the puzzle rating (both Rush and Storm are unrated, and guessing against the clock is not a fair measure), does not put missed puzzles into Review, and does not feed strengths and weaknesses.
- **Saved data:** finished runs (mode, score, mistakes, why it ended, date), the latest 100, an all-time best for each mode kept on its own so it outlasts its run, and the mode last picked. Every mode has the same lives and rising puzzles, so a best compares fairly only within its mode. Older saves start with no runs; a save from before modes counts its runs and its single best as 3 minutes, the only length there was, and a save with runs but no best takes the best of its runs. A run in progress is never saved: leaving mid-run asks first, as in a game against the computer.
- **Streak:** a run counts as a practice day once 5 puzzles are solved, so three quick slips do not keep a streak alive.
- **Its own screen,** `src/app/sprint.tsx`, with the rules in `src/sprint/sprint.ts` and saved runs in `src/sprint/records.ts`. The round screen is built around hints, retries and Back one move, which a sprint does not have. It opens from a Puzzles tab row and starts from a Start card, so the clock begins only when the player is ready.
- **See your misses.** The run keeps each missed puzzle, the third miss included, and the end card offers "See your misses (N)" when there are any. Each miss shows its goal, the answer on a still board with a green arrow on the player's moves (the opponent's reply has no arrow, so a second arrow colour cannot be misread; a ring marks where it lands), and the puzzle's explanation; longer puzzles step through with Previous move and Next move. The answer is shown straight away rather than offered as a retry, and the list is not saved, so it is gone once the player leaves or plays again. The code is in `src/components/sprint/sprint-misses.tsx`.
- **`practiceDates` takes one object** with named lists, since sprints would have been its fifth list argument in a row.

## Consequences

- A strong player meets real puzzles only after a minute or so of easy ones.
- Puzzles repeat across runs. Each target rating has about 210 puzzles within 50 points on average (41 at the thinnest), so a regular player will see some again.
- Losing the third life goes straight to the end card, without showing the right move for that puzzle; "See your misses" shows it there.
- A puzzle left unfinished when time runs out is not a miss, so its answer is not shown.

## Alternatives considered

- **Lichess's 10-second penalty and combo time bonus:** more to explain to a beginner.
- **Starting at the player's level:** gets strong players to real puzzles sooner, but makes best scores incomparable; the owner chose the same start for everyone.
- **Putting missed puzzles into Review:** they would teach, but the owner chose to keep the sprint separate from careful practice for now.
- **Trying a missed puzzle again before seeing the answer:** the owner chose to show the answer straight away.
- **Only 1, 2 and 5 minutes:** the owner kept 3 minutes too, so existing bests keep their mode.
