# 0018: Finish the win, playing out a won position

Date: 2026-12-08. Status: accepted; the computer's speed in these positions on a real Android phone still to be checked.

## Context

Beginners often reach a winning position and then fail to checkmate: they stalemate, repeat moves or let the opponent's king run. Puzzles teach the last move; nothing in the app trained the long part before it. The owner asked for a mode that starts from a position the player is already winning and makes them play it out, like the endgame practice on [Lichess](https://lichess.org/practice). Games against the computer ([decision 0015](0015-play-the-computer.md)) and the game review ([decision 0016](0016-game-review.md)) already supply the board, the engine and the review, so only a starting position was missing.

## Decision

- **20 hand-picked positions** in `content/won-positions.json`, in three groups: Extra queen (6), Extra rook (6) and Extra piece (8). The player is always the side to move; in 4 of them that is Black, so the board flips. Each has a title and a one-line tip ("Win their pawns, then bring your king up to help").
- **Every position is checked by Stockfish,** with `npm run content:verify-won-positions`: at depth 20 the player must be at least 6 pawns ahead (600 centipawns, hundredths of a pawn), and there must be no forced mate in 3 or fewer, since a short mate is a puzzle, not a position to finish. The score and date are stored with each position. The app never runs Stockfish; it is only a content check.
- **Always against the strongest computer** (strength 5: js-chess-engine level 3, no randomness), so the win has to be earned. It played its moves in at most 54 ms on a laptop.
- **Only checkmate counts as a win.** Resigning, stalemate, too few pieces, 50 moves or a repetition all end with "Not yet" and the reason, with Try again to restart the same position. Undo, Resign and "Leave this game?" work as in a normal game, and Review game works from the position, with move numbers taken from it.
- **Saved data:** each checkmate win (position, date), the latest 200, kept apart from game results, so these easy-to-win games do not inflate the record at Expert. A failed try is not saved. A win counts as a practice day. Older saves start with no wins.
- **Screens:** a "Finish the win" row on the Play tab ("N of 20 won", or "Win from a winning position" before the first win) opens `src/app/finish-the-win.tsx`, which lists the positions by group with a tick on each one won. A position opens the usual `src/app/game.tsx` with a `position` link; the header reads "Finish the win · you play White" with the tip below. The logic is `newPositionGame` in `src/play/game.ts` and `src/play/position-wins.ts`.

## Consequences

- The computer cannot resign, so a won position takes as long as the checkmate does; a player who does not know the technique may play many moves.
- A draw is a "Not yet" with its reason, which is the lesson: a stalemate or repetition throws the win away.
- Once a position is won, the tick stays; there is no record of how many tries or moves it took.
- Positions are fixed. A player who finishes all 20 has nothing new until more are added.

## Alternatives considered

- **Picking the computer's strength:** a weaker computer gives pieces away, and the position stops teaching how to finish.
- **Stars for fewer moves or no undo:** more to explain; left for later.
- **Counting these games in game results:** they would show as easy wins at Expert, so they are kept apart.
- **Random or generated positions:** harder to check for quality and to describe with a tip; hand-picked positions with a Stockfish check are simpler.
