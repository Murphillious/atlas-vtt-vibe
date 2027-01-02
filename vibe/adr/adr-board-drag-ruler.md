# ADR: a token moved on the board always shows its distance ruler

- **Status:** Accepted
- **Date:** 2027-01-02
- **Decided by:** Ryan
- **Decision ID:** V-20270102a

## Context

At the table, players and the GM both move tokens with their fingers on the Vibe touch board,
which shows the player window. The GM also moves tokens with the mouse on the map in Obsidian.
A GM's drag draws the drag ruler: a line from where the token started with the distance moved,
which the board shows too, since its picture is the map's.

Vibe's first "Touch moves tokens" (`fa55449c2`, 2026-11-23) drew the same ruler for every token
dragged on the player window. Upstream then shipped its own way of moving tokens on the player
window (`playerMoves/PlayerTokenMoves`), and the merge of Atlas 0.25.0 into vibe (`22b1c83d3`)
took it and dropped Vibe's ruler code with the code it replaced. Upstream hands the way of such
a drag only to players connected online (`FloorShare`), so on the board nothing was drawn. No
test failed. It was found in a live game on 2027-01-01: a token moved by touch showed no
distance, one moved by the GM's mouse did.

## Decision

Ryan: "drawing a ruler should always be enabled for token movement on the board. Both players
and the DM will often use the touch screen to move tokens."

1. Every token dragged on the player window, or on the stream of it the board's page shows, by a
   finger or the mouse, draws the drag ruler while it is dragged: from the place the token was
   taken from to the place it is at now, measured as the GM's own drag is (snapping, the
   diagonal rule, difficult terrain, movement steps).
2. It is drawn on the map itself, so the board and the GM's view both show it.
3. Several tokens dragged at once each have a ruler of their own.
5. It reads the token's speed as the GM's drag does, so the line changes colour where the move
   passes into the next step (in D&D 5e: Move up to the speed, Dash up to twice it). It never
   stops the token. A token with a statblock has its speed read when the drag takes it: the GM's
   drag asks for it, and nothing did for a finger's (found on the board, 2027-01-02).
4. It is always drawn. The GM's setting for drag distances ("always", "in fights", "never")
   governs the GM's own drags only.

What is unchanged: players never see the ruler of a token they do not see (a hidden token, one
out of sight under dynamic lighting), as with the GM's ruler.

### This session's reading, not Ryan's words

- "Always" is read as independent of the drag distance setting (point 4). If the GM should be
  able to switch the board's rulers off with that setting after all, that re-opens this decision.
- A drag on the board has no keyboard, so it has no waypoints (Space): its ruler is one straight
  measurement from start to where the token is.

## Where it lives

- `src/app/pixi/token-renderer/TokenDragRulers.ts`: every drag ruler of a map, the GM's and the
  window's. It reads the window's drags (`windowDragWays`, `playerMoves/heldOnWindow.ts`) at
  every store change and once more after it.
- `src/app/pixi/token-renderer/TableDragRulers.ts`: one `DragRuler` per token dragged on the
  window.
- `src/app/pixi/TokenRenderer.ts`: makes the rulers; a window ruler is made with
  `shown` always true and without key waypoints.

## Guarded by

- `tests/unit/tokenDragRulers.test.ts`: a token dragged on the window is measured with drag
  distances switched off, one ruler per token, gone when the drag ends.
- `tests/unit/tableDragRulers.test.ts`: the measuring itself, and what players may see.

Not covered by a test: that the rulers are reached from a real finger on the glass through
`PlayerTokenMoves`. After an upstream merge that touches `playerMoves/` or
`pixi/token-renderer/DragRuler*`, drag a token on the player window and look.
