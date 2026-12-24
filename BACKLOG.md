# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- T39 Savings: 8% of income is set aside each month for large projects (slider under "What else the city pays for"). A project the city cannot afford yet has a button "Save up for"; the city then builds it by itself once the money is there. Without a goal the savings pay for renewals, large facilities and land; when an essential service fails, for that service alone. This is what T22 lacked: left alone, cities now replace small hospitals by large ones within 25 to 50 years. Size of the cities is the same as before.
- T40 Unused facilities (reports `2026-12-24-191501`, `2026-12-24-200253`): the city closes those that hardly anybody uses and sells the land, one of each kind every three months, if the others have room and are near enough. And it no longer asks for new ones that would help hardly anybody: that is where they came from. The report of year 199 shows room for 385,000 people in a city of 200,000, and a proposal for one more police post for 137 people.

## Cluster: Traffic (changes the economy, new baseline)

Measured in six cities after 45 years (flat 1 and coast 3, three runs each). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere: most jammed streets were never widened. Lorries make a quarter of the kilometres of work and freight traffic, but only 1 to 6% of the time lost in jams; the rest are people driving to work. Shopping trips are not counted.

- [ ] T32 The transport minister works on several jams at once. Today there is one proposal at a time for the whole city, and up to 18 months' wait after each. Touches `widen` in `services.ts`.
- [ ] T33 Buses: a depot, and stops where busy streets cross. Residents choose between walking, bus and car by time and fare; a bus carries many people in the space of a few cars but stands in the same jams. First work out on existing cities how many drivers would change, because ways to work are short (7 to 8 minutes) and about two thirds walk. Trams later.
- [ ] T34 Railway: a line and a station that carry freight instead of lorries and bring visitors. Good for exports and tourism; little help against jams, see above. After T33.

## Cluster: Growth and industry (changes the economy, new baseline)

Findings of 2026-12-24: too much industry still after T29; larger cities are polluted everywhere; without higher taxes the city cannot afford land.

- [ ] T37 Only if factories close the city in: a zone for industry in one direction only, and rules that make cleaner technology mandatory. Esther wants to try without first.
- [ ] T38 Cleaner plants for the city itself. In a test city after 40 years, before T31, its two power plants, landfill and sewage ponds caused 67% of all fumes and factories 6%, because it could only afford the cheapest and dirtiest class.
- [ ] T41 Very long games: report `2026-12-24-191501`, year 355, shows a city that broke down. 63,000 people among homes for 227,000, wages of 32,000, no export firm left, and 725 facilities whose repairs cost 1,500 m a month. Find out what came first. T40 removes the needless repairs, but perhaps not the cause.
- [ ] T35 Land prices: in two cities left alone, money was what stopped the city from buying in 9% and 34% of the quarters after year 20; mostly it waited because a quarter of its land was still free. At 24% income tax money never stopped it. Whether cheaper land, or a price not tied to land value, makes cities larger is open: one run each was inconclusive.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Plots and buildings (changes the economy, new baseline)

Report `2026-12-24-140216`: after 119 years 156 facilities, many of them small, and buildings all about the same size.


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
