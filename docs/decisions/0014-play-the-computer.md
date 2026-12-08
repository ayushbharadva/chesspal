# 0014: Play a full game against the computer

Date: 2026-12-08. Status: accepted; speed on a real Android phone still to be checked.

## Context

Closed testing started on 30 November and testers asked for no urgent fixes. The owner asked what would raise the app's level next. ChessPal taught and drilled but never let a player play a whole game, which is the core loop of Duolingo Chess (lessons, then games against its coach). A game against the computer needs an engine in the app, and the app must stay offline, light on a phone and free of licences that would force its source open.

## Decision

- **A Play tab** between Puzzles and Progress: pick one of five strengths, named like the puzzle levels and starting at the player's level, and White, Random or Black. Home offers "Play the computer" once Learn's first section is finished; Progress shows wins, losses and draws.
- **The engine is [js-chess-engine](https://github.com/josefjadrny/js-chess-engine) 2.4.6** (MIT, pure TypeScript, no dependencies, about 600 KB). `src/chess/engine.ts` is the only file that imports it. Every move it suggests is matched against chess.js's legal moves; an illegal suggestion or an engine error falls back to a random legal move, so a game can never stall. Game rules, including draws by repetition, still come only from chess.js.
- **Only engine levels 1 to 3.** On a laptop, levels 4 and 5 took up to 2.8 s and 15 s a move, and the search blocks the JavaScript thread. The five strengths combine levels 1–3 with the engine's `randomness` (picking among moves within that many centipawns of the best). `npm run play:tune` plays neighbouring strengths against each other: each beats the one below in 68–100% of 20 games, with the slowest move about 220 ms on a laptop.
- **A game in progress is never saved.** It lives in the game screen's state: leaving the screen or closing the app discards it, and leaving mid-game asks first. Switching briefly to another app keeps it while Android keeps the app in memory.
- **Undo at every strength** takes back the computer's reply and the player's move. It is off once a game has ended, because the finished game is already recorded. There is no hint button.
- **Only finished games are saved**, as small records (strength, colour, outcome, reason, moves, undos, date), the latest 500, each game once. A game counts as a practice day once the player has made ten moves. Games do not move the puzzle rating.
- **Resigning** asks on the game screen rather than in a pop-up; the result shows in a card under the final board, with Play again and Done.
- **Node 24**, since the engine package declares it; it also runs on Node 22.
- **A temporary development screen**, Settings → Engine speed check, times every move of self-play games. It shows only in development builds and is removed once the speed has been checked on a phone.

## Consequences

- Move speed on Hermes, React Native's JavaScript engine, is unmeasured: it has no just-in-time compiler and phones are slower than laptops. If a strength is too slow, its settings in `src/play/strengths.ts` change; a background thread with `react-native-worklets` is the fallback.
- Strengths are tuned by engine against engine, not against people; testers may find a step too large or too small.
- The engine always promotes its own pawns to a queen; the player still chooses.

## Alternatives considered

- **Stockfish in the app:** far stronger, but GPLv3 would bind the app's source, and it needs native or WebAssembly packaging.
- **The Learn course's simple defender:** made for basic mates and pawn races, too weak for a full game.
- **Engine levels 4 and 5 for Hard and Expert:** too slow on a phone without a background thread.
- **Resuming an unfinished game:** the owner chose to discard it.
- **A hint button and game review:** left for later; review could build on the saved moves if they are kept.
