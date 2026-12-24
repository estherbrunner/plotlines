# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

- D1 **Mayor decides everything, or no control of every detail?** Today each proposal is one building. In a large city that means hundreds of questions. Recommendation: ministers propose programmes ("three schools in the north within five years"), and the number of decisions stays about the same as the city grows. Blocks T5.
- D2 **Where may crises come from?** Goal 1 rules out scripted events. Recommendation: from the model itself, and from outside through causes the player can understand, such as export slumps, interest rates and the weather; never timed to hit the player. Blocks T7.
  Found with T1: left alone, all eight test cities grow with hardly a setback. None loses more than 7% of its people, and most end with near-full employment and a well-filled purse. So crises need work on the economy, not only on the display.

## Ready to test

- T1 `npm run verify`. Quick: four cities, 25 years, about 20 seconds. `npm run verify full`: eight cities, up to 100 years, a few minutes. Try it: change a number in `src/sim.ts`, run it, and see which figures move.

## Cluster: Verification

- [ ] T2 Report button in the game. Saves a screenshot, city number, settings, month, camera, layer and all player decisions so far to `inbox/`, with a line of text. Touches `main.ts`, `city-scene.ts`, `vite.config.ts`.
- [ ] T3 Replay a report: bring a city to the reported month and camera. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Milestone 2, Playable (rough, to be split when it starts)

- [ ] T5 Ministers: group today's proposals and rules by the nine departments, each with its own view of what matters. Needs D1.
- [ ] T6 Conflicting advice: show who is for and against a proposal, and why. Needs T5.
- [ ] T7 Crises that arise from the model or from outside. Needs D2, T1.
- [ ] T8 3D as the main view, with the data layers on the flat map as a tool.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Needs T4, T8.
- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T5.
