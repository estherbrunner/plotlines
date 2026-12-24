# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

- D7 How do people come to drive (T18)? Measured in three cities over 60 years: 2 to 3% drive. Neither guess is the main cause: 30% take a new job and 12% of households move each year, and workers do live nearer to work than chance (7 minutes on foot against 10), but with jobs dealt out at random still only 3 to 5% would drive. The city is too compact: 49,000 people on 3.8 km², so nine in ten live within 16 minutes on foot of their work, while a car counts 260 a month against the commute alone, about 15 minutes each way. Tried for 40 years, one city each: jobs that differ four times as much 2%, at most three floors 5%, car at half price 9%, all three 16%, car for free 33%. Recommended: households decide whether to own a car (family, income, taste, distance to shops and work); whoever has one pays only fuel and parking per trip. Then larger plots (T21) spread the city, and we measure again.
- D8 Do we merge plots now rather than later (T23)? Industry on larger plots (T21) needs either merging, or large plots drawn into the street plan. Recommended: merge now. Then large plots come from firms and owners who buy their neighbours out (goal 1), not from the plan.

## Ready to test

- T25 Tiles next to the city without a price now say why: "no street yet" or "no building land". City 1, hilly, continental, sea to the east, around year 29: the tile west of the city at the river. Pictures: `inbox/T25-map.png`, `inbox/T25-3d.png`.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Who works where (changes the economy, new baseline)

- [ ] T18 More people drive, as decided in D7. Measure the share, the distances and the traffic before and after. Touches `sim.ts`. Before T15 to T17, because the street plan depends on the traffic.

## Cluster: Plots and buildings (changes the economy, new baseline)

Report `2026-12-24-140216`: after 119 years 156 facilities, many of them small, and buildings all about the same size.

- [ ] T21 Buildings differ by use: heavy industry takes large, low buildings on large plots; homes grow either wide or tall; dense business goes up. Today the largest premises have 700 m², room for about 45 people, so no large factory can exist. Needs D8. Touches `sim.ts` (sizes, firms, builders) and the 3D view.
- [ ] T23 Developers buy adjacent plots and merge them. Before T21 if D8 says so.
- [ ] T22 Ministers propose to replace several small facilities by a larger one, and sell or reuse the old plots. Large facilities stand on one large plot instead of a row of small ones. Needs T23 for the plots; the replacement itself does not.

## Cluster: Street network (changes the economy, new baseline)

Report `2026-12-24-121711`. Figures from a rerun in Node, which gives a similar city, not the same.

- [ ] T15 A plan with fewer dead ends, and a ring of main streets that links the roads to the neighbouring cities. 14% of the junctions planned on the city's land are dead ends, and half of those built after 80 years were planned that way. Touches `streets.ts`.
- [ ] T20 Broken plots: 2 of 5,104 in mountains 2 have sides that cross. Touches `map.ts`. Together with T15.
- [ ] T16 Build order: close gaps and finish main streets before opening more side streets. The other half of the dead ends are streets whose next piece was never built: 301 planned streets on city land are missing, although the city keeps buying land. Touches `streetworks` in `sim.ts`. Needs T15.
- [ ] T17 Ring road as a proposal of the transport minister, in parts: a tangential stretch where traffic that only passes through jams the centre. Counts through traffic apart from traffic that starts or ends there. 82% of all traffic runs on the roads to the neighbouring cities, which meet in the centre. Needs T15, T18.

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
- [ ] T24 Several buildings on one plot. Needs T23.
