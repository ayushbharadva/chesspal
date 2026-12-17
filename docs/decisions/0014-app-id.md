# 0014: Name-independent app ID

Date: 2026-11-29. Status: accepted. Supersedes the identifier line of [0002](0002-chesspal-name.md).

## Context

The app ID (Android package, iOS bundle identifier) can never change once a build is on Google Play. The app was already renamed once (Rookie Reps to ChessPal) and may be renamed again.

## Decision

- Android package and iOS bundle identifier: `com.ayushbharadva.chess`.
- The display name, store title and icon stay free to change; they do not need a new ID.
- The Expo slug and project (`chesspal`), URL scheme (`chesspal`) and storage key (`chesspal-progress`) stay as they are. They are internal and can change later without a new store listing.

## Consequences

- EAS creates a new Android signing key for the new package on the next build. The `com.ayushbharadva.chesspal` key on expo.dev is unused.
- Builds with the new ID install as a separate app, so earlier test installs keep their own progress.
- A later chess app needs a more specific ID (for example `com.ayushbharadva.chesspuzzles`).
