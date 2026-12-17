# 0021: Live coaching in games against the computer

Date: 2026-12-09. Status: accepted; speed and the warning haptic still to be checked on a real Android phone.

## Context

The game review ([decision 0016](0016-game-review.md)) shows a player's biggest mistakes after the game, when the computer has already punished them. Coaching apps for beginners stop the player right after a bad move and offer a take-back instead: [Lucas Chess's tutor](https://lichess.org/@/mullerrj/blog/learning-from-mistakes-when-they-happen-with-lucas-chess/he1cgG3P), [ChessImprover](https://apps.apple.com/za/app/id522314512), Chess.com's [Dr. Wolf](https://www.popsci.com/technology/artificial-intelligence-chess-program/) and [Blunderproof](https://addons.mozilla.org/en-US/firefox/addon/blunderproof/). Lichess does not ([forum](https://lichess.org/forum/general-chess-discussion/play-computer-with-instant-evaluations-and-takebacks)). The project rule still holds: the app never calls a move a mistake without proof from the rules.

## Decision

- **Three warnings, checked before the computer replies,** using the game review's own checks, so each is a fact chess.js proves:
  - Allows mate: the computer can checkmate next move and another move would have stopped it. "This lets the computer checkmate you."
  - Free piece: the computer can take a knight, bishop, rook or queen and nothing can take back, and another move would have left nothing that valuable free. "Your queen on d3 can be taken for free." The square turns red.
  - Missed mate: the player had a checkmate in one and played something else. "You had a checkmate. Look again." The mating move is not shown.
- **One warning at a time,** in that order. None shows when the player's move ends the game. Pawns are ignored, as in the review. A missed free piece is left to the review: warning about it would fire too often.
- **A coach card** replaces the status line and the Undo and Resign buttons, with a light haptic and no sound ([decision 0006](0006-sound-effects.md)). The computer waits for an answer:
  - Take back removes the player's move. It is not counted as an Undo.
  - Play on lets the computer reply. The same free-piece or missed-mate warning is not repeated in that game; a move that allows mate is warned about every time.
- **On by default,** with a "Coach" switch on the Play tab saved in settings. Older saves get it switched on. Finish the win uses the same switch.
- **Records are unchanged:** wins after a warning count for the record and milestones, as wins after Undo do. Nothing about the game is saved.
- **Code:** `coachWarning` in `src/play/coach.ts`, piece values shared with the review in `src/play/material.ts`, `takeBack` in `src/play/game.ts` and the card in `src/app/game.tsx`.

## Consequences

- The checks take a few milliseconds on a laptop (99% of moves within 12 ms, the slowest 31 ms over 200 random games), inside the pause before the computer replies. Speed on a phone is still to be checked.
- "Free" means nothing can take back. A defended queen attacked by a pawn is not flagged, since that needs an exchange count, which neither the review nor the coach does.
- Navigation tests start with the coach off, so tests about other screens are not interrupted.

## Alternatives considered

- **A note after the computer's reply:** less interruption, but the mistake is already punished.
- **Off by default:** beginners would not find it.
- **Not counting coached wins:** the coach never plays a move for the player, and Undo already counts.
