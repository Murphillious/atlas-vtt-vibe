# Atlas Vibe: decisions

Atlas Vibe is Ryan's fork of Atlas VTT for the Vibe touch board (`Murphillious/atlas-vtt-vibe`,
branch `vibe`). Upstream Atlas is merged into it release by release. This file is the ledger of
what has been decided for the fork: rules every change to it must keep, whoever makes it. It is
loaded with `CLAUDE.md` in every session.

`AGENTS.md` is upstream's and describes Atlas. This file and `vibe/adr/` are the fork's own;
upstream never touches them, so they never conflict in a merge.

## How this file works

- **Closed decisions** (the table below) are settled. Do not re-derive them, argue them again or
  propose alternatives unless Ryan re-opens one in his own words. To change one, write a new ADR
  in `vibe/adr/` that supersedes the old one, then change the row.
- **ADRs** (`vibe/adr/adr-<topic>.md`) hold the detail a decision points to: why, what exactly is
  required, where the code is, which tests guard it. A decision that needs no more than its row
  has no ADR.

**When sources disagree**, highest authority first:

1. Closed decisions, below.
2. The ADRs in `vibe/adr/`.
3. Everything else: `AGENTS.md`, existing code, comments, the changelog.

If code contradicts a closed decision, the decision wins: change the code, not the decision. If a
decision itself looks wrong, or a merge cannot keep one, **stop and ask Ryan**. Never quietly
re-decide.

## Upstream merges

A merge of an upstream release is where decisions get lost: upstream rewrites an area, the merge
takes upstream's side, and the fork's behaviour is gone without a failing test (this is how the
board's drag rulers went missing in the 0.25.0 merge; see V-20270102a).

After every upstream merge, before the build goes to any vault:

1. Go through the table row by row and confirm each decision still holds in the merged code.
2. Run the tests each ADR names under "Guarded by".
3. Say in the merge's report which decisions were checked and how. One that could not be kept is
   reported to Ryan before anything is installed.

A decision should have a test that fails when it is broken. Where it has none, the ADR says so.

## Adding a decision

- IDs are dated: `V-YYYYMMDD<letter>` (`V-20270102a`, then `b`, `c` for more on the same day).
  Sessions working side by side can each take an ID without asking each other. Never renumber.
- Append the row at the bottom of the table. Write the ADR in the same change where the decision
  is architectural or needs more than its row.
- Only Ryan decides. A session records what he said, in his terms, and marks its own reading of
  it as its own in the ADR.

**At the end of a session**, on request: review what was decided, and for each decision give the
ready-to-paste row and, where it needs one, a draft ADR.

## Closed decisions

| ID | Date | Decision |
|---|---|---|
| V-20270102a | 2027-01-02 | **A token moved on the board always shows its distance ruler.** Every token dragged on the player window or its stream, by a finger or the mouse, draws the drag ruler from where it was picked up to where it is, on the board and on the GM's map, one ruler per dragged token. It does not depend on the GM's "drag distance" setting. Players and the GM both move tokens on the touch screen. ADR: `vibe/adr/adr-board-drag-ruler.md`. |
