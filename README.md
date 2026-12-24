# ChessPal

[![CI](https://github.com/ayushbharadva/chesspal/actions/workflows/ci.yml/badge.svg)](https://github.com/ayushbharadva/chesspal/actions/workflows/ci.yml)

Offline chess practice and opening guides for beginners who already know the rules. Formerly Rookie Reps ([why the name changed](docs/decisions/0002-chesspal-name.md)).

**[Get ChessPal on Google Play](https://play.google.com/store/apps/details?id=com.ayushbharadva.chess)** (Android)

**Status (December 2026):** live on Google Play. The features below are built and covered by automated tests. There is no iOS release yet, though local iOS builds run on an iPhone. Android device checks are listed in the [checklist](docs/DEVICE-TESTING.md).

## MVP

- **Practice:** 5 puzzles per workout at your level (one easier, three at level, one harder), then keep practicing without a daily limit.
- **Wrong moves explained:** after a wrong move the opponent plays the reply that punishes it and a line says why; go back one move or reset the puzzle.
- **3,200 puzzles:** eight themes (mate in one, back-rank mate, mate in two, hanging pieces, forks, pins, skewers, discovered attacks) at five levels, from Beginner to Expert, with about 80 per theme and level; legal moves, progressive hints, solution replay and explanations.
- **Skills:** a concept card and three rounds per theme (warm-up, at your level, an unlabeled test). Clear a round with four of five solved without help.
- **Strengths and weaknesses:** your strongest theme and the one worth practicing, on Results and Progress; your daily round includes the weaker one.
- **Play the computer:** full games at five strengths, as White, Black or a random colour, with undo; wins, losses and draws show on Progress.
- **Live coaching:** while you play the computer, a coach warns you before you leave a piece free, walk into checkmate or miss one; take the move back or play on. Switch it off on the Play tab.
- **Finish the win:** start from 20 positions where you're already winning and checkmate the strongest computer; each one you finish gets a tick.
- **Puzzle sprint:** solve as many puzzles as you can in 1, 2, 3 or 5 minutes, or with no timer, with 3 lives, starting easy and getting harder; your best score for each length is kept, and you can look over the ones you missed.
- **Game review:** after a game, up to three of your biggest mistakes and your best moment, each on the board with one plain line; only facts the rules prove, never engine guesses.
- **Square trainer:** 30-second rounds of finding squares by name, from either side.
- **Learn:** Italian Game, Caro-Kann Defence and Queen’s Gambit, with three example branches per guide. Follow a demonstration, practice with guidance, then recall without move notes or hints.
- **Apply the idea:** six original exercises use unfamiliar positions. Try the stated goal, see its explanation after answering, and return for delayed recall.
- **Next step:** Home helps you restart an unfinished lesson, return for a due recall, or apply an opening idea in a new position.
- **Progress:** independent and assisted puzzle solves and lesson recalls, practiced guides, activity and streaks. Completed lessons count toward activity alongside workouts. Rounds continue from the puzzle you reached; a puzzle or lesson left part-way starts again from its beginning, keeping any help used.
- **Milestones:** ten goals with levels, such as puzzles solved without help, streaks and wins against the computer; Progress shows what's earned and the next goal, and a screen celebrates each new one.
- **Recall:** scheduled reviews return after a delay, including puzzles previously solved independently. Workouts mix due reviews with fresh practice.
- **Daily challenge:** five themed puzzles a day; twice you pick a normal or a hard puzzle, scored against your own usual score.
- **Sound effects:** quiet wooden sounds for moves, captures, checks and checkmates, plus soft tones for solves and mistakes.
- **Settings:** light, dark or system appearance, three piece sets (Classic, Modern, Wood), and optional haptic feedback and sound effects.
- **Daily reminder:** an optional nudge at a time you pick, only on days you haven't practised; scheduled on your phone, nothing is sent anywhere.
- **Simple navigation:** a short welcome and level question on first launch, then five bottom tabs (Home, Learn, Puzzles, Play, Progress; Openings is hidden for now) with plain wording throughout ([decision 0007](docs/decisions/0007-first-run-tabs-plain-words.md)).
- No account, server, subscription or internet connection needed for learning. Opening references open in your browser.

Current scope: [docs/MVP.md](docs/MVP.md). Puzzle sources and engine checks: [docs/content-pipeline.md](docs/content-pipeline.md).

## Run locally

Use Node 24 or newer (see `.nvmrc`) and an Android emulator or a phone with a matching Expo Go version.

```bash
npm ci
npm start
```

Scan the QR code in Expo Go, or press `a` for an emulator. `npm run android` creates and installs a native development build with an Android SDK and JDK installed. `npm run web` opens a browser preview.

## Verify and build

```bash
npm run check
npx expo export --platform android
```

The check runs TypeScript, ESLint, formatting and Jest, including actual board interactions, complete workouts, all three guides, Home learning recommendations, persisted state and the legality of every bundled puzzle. CI also exports the production Android bundle. Device validation is tracked in [docs/DEVICE-TESTING.md](docs/DEVICE-TESTING.md).

`npm run content:verify` rebuilds puzzle content from a candidate import and verifies learner moves with Stockfish. Stockfish is a development tool; the app bundles only the resulting JSON.

`npm run content:refutations` finds Stockfish's reply to every wrong move in every puzzle for `content/refutations.json`. Rerun it after any change to `content/puzzles.json`; it takes about 3.6 engine-hours, runs one engine per CPU core and resumes after a stop.

`npm run content:verify-openings` checks all opening branches and reruns Stockfish verification of the six transfer exercises without rewriting their metadata. [Opening practice sources](content/OPENING-PRACTICE-SOURCES.md) explains the goal-specific answers and finite-depth checks.

```bash
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile production
```

The EAS profiles produce an installable preview APK and a store AAB respectively. EAS builds require your Expo account and project setup. Publishing to Google Play also requires your developer account, signing credentials and store submission.

Native directories are generated by Expo prebuild and excluded from Git. Progress stays on the device; uninstalling or clearing app data removes it.

## Structure

```text
content/         # bundled puzzles, skill cards and starter guides
src/
  app/           # Expo Router screens
  chess/         # chess.js boundary and legal move adapter
  components/    # board, piece sets, icons and shared UI (cards, buttons, rows)
  constants/     # design tokens: colors, fonts, spacing, elevation
  content/       # typed content access and validation
  daily-route/   # pure daily challenge rules and scoring
  hooks/         # theme, motion, haptics and local-date (midnight refresh) hooks
  learning/      # pure branch, transfer and lesson recall logic
  skills/        # pure skill ladder rules and theme strengths
  vision/        # pure square trainer round rules
  workout/       # pure practice session, level change and spaced review logic
  progress/      # persisted app state (Zustand store)
  sounds/        # sound effect playback
  storage/       # schema validation, save upgrades and serialized local writes
  utils/         # date keys, streaks and greeting
scripts/
  content/       # puzzle import and Stockfish verification
  pieces/        # piece set conversion for SvgXml
  sounds/        # sound effect synthesis
  research/      # optional app analysis for product research
tools/rea/       # development-only dependencies for that analysis
docs/            # current scope, content pipeline, device testing and decisions
licenses/        # notices for bundled third-party artwork and icons
```

Conventions and dependency boundaries: [AGENTS.md](AGENTS.md).

## Product research

The [research report](docs/research/2026-10-21-chess-learning.md) links chess-app references to
specific source evidence and a beginner learning roadmap. [REA workflow](docs/research/README.md)
documents the optional development-only artifact analyzer and its separate Node requirements.
