# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- T1 `npm run verify`. Quick: four cities, 25 years, about 20 seconds. `npm run verify full`: eight cities, up to 100 years, a few minutes. Try it: change a number in `src/sim.ts`, run it, and see which figures move.
- T2 Report button. Restart `npm start`, let a city grow, change a rule, then press Report in the header, once on the map and once in 3D. Look for a picture, a `.json` file and a line in `inbox/notes.md`, and for the city to go on afterwards. The picture shows the map or the 3D view, not the panels and charts around it.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Buildings on their plots (graphics only)

- [ ] T14 (taken, branch `blocks`) Rectangular buildings, square to the street, at the same distance from it. Report `2026-12-24-120148`. Today a block takes the shape of its plot, and its distance to the street grows with the plot's depth. A street widened three times grows 4.5 m to each side, but plots begin 1.5 m from it, so it covers 3 m of the plots. Front distance: at least those 3 m and a margin. On narrow or crooked plots the building may be drawn smaller than the simulation counts it. Touches `city-scene.ts`.

## Cluster: Street network (changes the economy, new baseline)

Report `2026-12-24-121711`. Figures from a rerun in Node, which gives a similar city, not the same.

- [ ] T15 A plan with fewer dead ends, and a ring of main streets that links the roads to the neighbouring cities. 14% of the junctions planned on the city's land are dead ends, and half of those built after 80 years were planned that way. Touches `streets.ts`.
- [ ] T16 Build order: close gaps and finish main streets before opening more side streets. The other half of the dead ends are streets whose next piece was never built: 301 planned streets on city land are missing, although the city keeps buying land. Touches `streetworks` in `sim.ts`. Needs T15.
- [ ] T17 Ring road as a proposal of the transport minister, in parts: a tangential stretch where traffic that only passes through jams the centre. Counts through traffic apart from traffic that starts or ends there. 82% of all traffic runs on the roads to the neighbouring cities, which meet in the centre. Needs T15, T18.

## Cluster: Who works where (changes the economy, new baseline)

- [ ] T18 Find out why only 2% of workers drive in a city of 67,000 without public transport, and make it believable. To check: does everybody find a job within walking distance because jobs and people are too much alike (trades, skills)? Does everybody move next to work, and do they stay when they change jobs? Is a car too dear or walking too cheap? Compare distances between home and work with those after a random allocation. Touches `sim.ts`. Before T15 to T17, because the street plan depends on the traffic.

## Milestone 2, Playable (rough, to be split when it starts)

- [ ] T5 Accounts per department: income, running costs, renewals and investments. Today one share (`funded`) cuts all services alike; each department needs its own. Needs T1.
- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances. Needs T5.
- [ ] T11 The yearly budget: choose investments, raise or lower each post, ministers cut service when money runs out. The unattended city used by `verify` must go through the same budget. Includes the pace of play: at the usual 4 months a second, a year lasts 3 seconds. Needs T6.
- [ ] T12 Conflicting advice: who is for and against a proposal, and why. Needs T11.
- [ ] T7 Crises: chance events outside, drawn from the city number so that replays stay exact; alarms; money outside the yearly budget. Left alone, all eight test cities of T1 grow with hardly a setback, so this needs work on the economy too. Needs T11.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T8 3D as the main view, with the data layers on the flat map as a tool.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Needs T4, T8.
- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T11.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
