# Workflow

For Claude Code, Claude Cowork and Esther alike. `VISION.md` says where we are going, `inbox/` holds raw findings, `BACKLOG.md` holds the ordered work.

## Adding a finding or a direction

- Put it into `inbox/` as a line in `notes.md` or as a file of its own. No format, no priority needed. City number, year and settings help to replay it.
- The Report button in the game does all of this at once, with a picture and what it takes to replay it.
- Other screenshots go into the same folder. Refer to them by file name, or let the file name say it all: `bridge floats above river.png`.
- A finding told in a chat goes there too, unless it is to be done right away.
- A new direction goes into `VISION.md` once Esther has agreed to it. Then reorder the backlog.
- `inbox/` is not in git, so it can be written to at any time. Only the session working on a task edits `BACKLOG.md`.

## One round ("next")

1. **Sort the inbox.** Merge duplicates and move findings into clusters of related tasks in `BACKLOG.md`, with what they depend on. Remove sorted lines. Keep a screenshot until its task is closed.
2. **Pick.** Broken things first (crashes, collapsing cities), then what blocks the current milestone, then what serves the highest goal. A prerequisite takes the priority of what needs it. Small findings wait for work on their cluster.
3. **Conflicts.** If a task serves one goal at the expense of another, put it under Decisions with a recommendation, and pick an independent task.
4. **Build** on a branch in a worktree of its own, because Vite reloads the city Esther is testing. Mark the task as taken.
5. **Verify** what the task touches: economy, graphics or both. Compare with the state before.
   - Economy: `npm run verify`, and `npm run verify full` for economy clusters. If the change is intended, add `save` and commit `verify.json` with the task, so the diff shows what moved.
   - Claims about size, land use or money need `npm run compare`: chance alone moves a single city by up to a fifth.
   - Graphics only: `npm run verify` must say "economy unchanged".
   - If a value the simulation keeps gets another meaning, raise `FORMAT` in `src/save.ts`, or saved cities go on as nonsense. New fields are noticed without that. Tell Esther before merging when saved cities will not open any more.
6. **Hand over.** One commit per task, merged into local `main`. Add to Ready to test: what to look at, with which settings, and before and after pictures if it is visible. Esther pushes.

A task closes when Esther confirms it, or with the milestone test if nothing was reported. Stop when three tasks wait for a test, or only decisions are left.
