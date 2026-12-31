# Workflow

For Claude Code, Claude Cowork and Esther alike. `VISION.md` says where we are going, `inbox/` holds raw findings, `BACKLOG.md` holds the ordered work, `DECISIONS.md` says what was decided and why.

## Adding a finding or a direction

- Put it into `inbox/` as a line in `notes.md` or as a file of its own. No format, no priority needed. City number, year and settings help to replay it.
- The Report button in the game does all of this at once, with a picture and what it takes to replay it.
- Other screenshots go into the same folder. Refer to them by file name, or let the file name say it all: `bridge floats above river.png`.
- A finding told in a chat goes there too, unless it is to be done right away.
- A new direction goes into `VISION.md` once Esther has agreed to it. Then reorder the backlog.
- `inbox/` is not in git, so it can be written to at any time. Only the session working on a task edits `BACKLOG.md`.

## Decisions

**Look there first.** When you are unsure whether something is intentional, or why it was decided that way, read its topic in `DECISIONS.md` before you change it or ask. Follow the commit or task under Source if that is not enough. A reason marked "Inferred" is a guess, so do not rely on it alone. If a task would go against a decision, or bring back something under Rejected, put it under Decisions in `BACKLOG.md` (step 3 below).

**Add an entry** when a choice between real alternatives shapes the game, the model or the way of working, or when something was tried and left out. Bug fixes, tuning of figures and small details do not need one.

- When: in the commit that builds the decision, or as soon as Esther decides, if it is built later. Then say "not built" and name the task.
- How: under its topic, with the five lines Date, Decision, Reason, Rejected and Source. Name the task under Source, because a commit cannot contain its own hash. Write down the reason Esther gave or what was measured; mark a guess with "Inferred".
- Reversed: change the entry instead of adding a second one. Add the new date, and move the old decision to Rejected, marked **replaced**, with what was wrong with it.
- Confirmed or dropped: when the task closes, remove "being tested" or "not built", and correct the entry if the test changed it.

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
6. **Hand over.** One commit per task, with its entry in `DECISIONS.md` if it decided something, merged into local `main`. Once the checks have passed and before merging, bring `DECISIONS.md`, `ARCHITECTURE.md` and `README.md` up to date where the change affects them. Add to Ready to test: what to look at, with which settings, and before and after pictures if it is visible. Esther pushes.

A task closes when Esther confirms it, or with the milestone test if nothing was reported. Stop when three tasks wait for a test, or only decisions are left.
