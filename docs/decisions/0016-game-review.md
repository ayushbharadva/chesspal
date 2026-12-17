# 0016: Review a finished game against the computer

Date: 2026-12-08. Status: accepted; speed on a real Android phone still to be checked.

## Context

Play the computer ([decision 0015](0015-play-the-computer.md)) lets a player finish a game but tells them nothing about it. Beginners lose most games to a few plain mistakes, such as a piece left undefended or a checkmate in one walked into or missed, and seeing those is how they improve. The project rule is that the app never claims a move is right or wrong without validation, and the computer only looks two or three moves ahead, so its opinion of a move can be wrong.

## Decision

- **Only facts chess.js can prove.** `src/play/review.ts` replays the game and, for the player's moves only, looks for six moments:

  | Moment            | When                                                                                                                                                                                        | Line                                                        |
  | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | Allowed checkmate | After the move the computer had a mate in one, and another move would have left it none                                                                                                     | "This let the computer checkmate you."                      |
  | Missed checkmate  | Before the move the player had a mate in one and did not play one                                                                                                                           | "You had checkmate: Queen to h7."                           |
  | Lost piece        | The computer's next move took a piece worth 3 or more, nothing of the player's could take back, and the player's move had taken less                                                        | "Your bishop on f7 was taken, and nothing could take back." |
  | Missed free piece | A piece worth 3 or more could be taken with nothing able to take back, taking it left no mate in one and nothing as valuable to lose, and the move took less                                | "The knight on d4 was free to take."                        |
  | Checkmate (good)  | The move checkmated                                                                                                                                                                         | "Checkmate! Well played."                                   |
  | Won piece (good)  | The move took a piece worth 3 or more that nothing could take back, the same checks as a missed free piece, and not right after the computer took a piece worth 3 or more (that is a trade) | "You won a knight for free."                                |

- **Never wrong, sometimes silent.** "Nothing could take back" counts any attacker, even a pinned piece, so a doubtful case says nothing rather than something false. Pawns are not counted, so the review does not nag about them. Subtler mistakes are missed; for beginners these six decide most games.
- **What is shown:** one moment per move (a mistake over a good moment, then the most serious), the same missed piece or mate not repeated on the next move, the three most serious mistakes (allowed mate, missed mate, then by piece value) in game order, then the best good moment last so the review ends well. With no mistakes it says "No big mistakes found. Nice game."
- **Each moment** shows a still board facing the player, an arrow and a marked square: red for a mistake, green for a good moment. The arrow is red when it is the computer's move that hurt the player, and green when it is a move the player made or could have made.
- **Right after the game only.** "Review game" sits on the result card once the player has moved; Back to result returns to it. Moves are not saved, so leaving the screen ends the chance to review, in line with decision 0015's choice not to keep games in progress.
- **Speed:** new helpers in `src/chess` (`matingMoves`, `freeCaptures`, `canAvoidMateInOne`, and `PIECE_VALUES`, now shared with the Learn defender) read chess.js's short move names, where a mate already ends in "#", before trying any move, which is about ten times faster than listing full move details. A 115-half-move game reviews in about 100 ms on a laptop. The review runs one frame after "Looking over your game…" shows.

## Consequences

- Speed on Hermes, React Native's JavaScript engine, is unmeasured; the device checklist covers it. If a long game is too slow, the review can run in a background thread or skip the moves before the first capture.
- A game decided by slow positional play may get no mistakes at all.
- Reviewing older games would need their moves saved, which changes the saved data.

## Alternatives considered

- **Engine scores for every move:** the in-app engine is too shallow to judge moves reliably and would break the validation rule; a stronger engine is ruled out by decision 0015.
- **Saving the last game's moves for a later review from Progress:** the owner chose review right after the game only, for now.
- **Mistakes only, without a good moment:** the owner chose to include one, so a beginner who lost still sees something they did well.
