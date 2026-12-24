# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- T27 Zones: height limit and pollution separately for the centre (20 floors, low), the inner ring (8 floors, medium) and the outskirts (no limits). They replace "Height limit" and "Shops and firms only in the centre". In three flat cities after 40 years no factory stands in the centre (without zones 3 to 7), and 60 to 100 workshops instead of 370 to 430; offices, shops and research take their place. The highest building has 10 floors: 20 hardly pay yet. The air in the centre is little better, because fumes drift. Look at the new map layer Zones, and change the rules under Taxes and rules. The city's own plants do not follow the zones yet (T28). Pictures: `inbox/T27-zones.png`, `inbox/T27-use.png`, `inbox/T27-centre.png`.

- T29 Fewer factories with more workers (report `2026-12-24-150332`: 388 factories in a city of 56,000). They need 30 m² per worker instead of 60, have higher fixed costs, and start with 20 jobs. In two flat cities after 50 years: 80 and 117 factories instead of 212 and 169, 40 workers on average instead of 18, the largest 142, and halls on 11 to 13% of the land instead of 17 to 21%. Compare a city after 80 years with the report.

- T30 Map layer Traffic, on the map and in 3D: the wider the line, the more cars; blue flows, yellow is slow, orange and red are jams (over 1.6 and 2.5 times as long as on an empty street). The legend gives the share of workers who drive, of households with a car, and the average way to work. A flat city after 40 years: 36% drive, 69% have a car, 6.9 minutes to work, and about 80 of 450 streets with traffic are slow or jammed, mostly the road in from the west and the streets crossing the centre. Graphics only, economy unchanged. Pictures: `inbox/T30-map.png`, `inbox/T30-3d.png`.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Plots and buildings (changes the economy, new baseline)

Report `2026-12-24-140216`: after 119 years 156 facilities, many of them small, and buildings all about the same size.

- [ ] T28 The city's own power plants, waste and sewage works follow the zones too. Touches the search for sites in `services.ts`.
- [ ] T22 Ministers propose to replace several small facilities by a larger one, and sell or reuse the old plots. Large facilities stand on one large plot instead of a row of small ones. They can merge plots like developers do since T23.

## Cluster: Street network (changes the economy, new baseline)

Report `2026-12-24-121711`. Figures from a rerun in Node, which gives a similar city, not the same.

- [ ] T15 A plan with fewer dead ends, and a ring of main streets that links the roads to the neighbouring cities. 14% of the junctions planned on the city's land are dead ends, and half of those built after 80 years were planned that way. Touches `streets.ts`.
- [ ] T20 Broken plots: 2 of 5,104 in mountains 2 have sides that cross. Touches `map.ts`. Together with T15.
- [ ] T16 Build order: close gaps and finish main streets before opening more side streets. The other half of the dead ends are streets whose next piece was never built: 301 planned streets on city land are missing, although the city keeps buying land. Touches `streetworks` in `sim.ts`. Needs T15.
- [ ] T17 Ring road as a proposal of the transport minister, in parts: a tangential stretch where traffic that only passes through jams the centre. Counts through traffic apart from traffic that starts or ends there. 82% of all traffic runs on the roads to the neighbouring cities, which meet in the centre. Needs T15.

## Milestone 2, Playable (rough, to be split when it starts)

- [ ] T5 Accounts per department: income, running costs, renewals and investments. Today one share (`funded`) cuts all services alike; each department needs its own. Needs T1.
- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances. Needs T5.
- [ ] T11 The yearly budget: choose investments, raise or lower each post, ministers cut service when money runs out. The unattended city used by `verify` must go through the same budget. Includes the pace of play: at the usual 4 months a second, a year lasts 3 seconds. Needs T6.
- [ ] T12 Conflicting advice: who is for and against a proposal, and why. Needs T11.
- [ ] T7 Crises: (a lead: with even larger factories, tried for T29, one of two cities lost half its people within 50 years and ran out of money.) chance events outside, drawn from the city number so that replays stay exact; alarms; money outside the yearly budget. Left alone, all eight test cities of T1 grow with hardly a setback, so this needs work on the economy too. Needs T11.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T8 3D as the main view, with the data layers on the flat map as a tool.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Needs T4, T8.
- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T11.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
- [ ] T24 Several buildings on one plot.
- [ ] T26 Merge plots back to back too, and split large ones again. Today plots merge along one street only, and for good.
