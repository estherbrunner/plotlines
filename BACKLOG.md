# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- T32 Several jams at once: the transport minister proposes to widen the worst jam, the few worst, or all that are worth the money, at most one per 10,000 people. After 40 years 3 to 6% of the streets are jammed instead of 6 to 19%, and drivers lose 10 to 15% of their time instead of 15 to 41% (three lands, three runs each). The cities are about as large as before. The coastal ones have a few more empty homes, 5 to 6% instead of 1 to 4%.
- T33 Buses: a depot (letter O) and lines with stops where busy streets cross; purple in the Traffic layer, yellow signs in 3D. New rules: "Bus pass" (30 a month, or free) and "Buses" (how many run). Try it in a city of more than 80,000 people, with free passes and "Commuting by car" at 100 or 200. Pictures: `inbox/T33-map.png`, `T33-near.png`, `T33-far.png`.
  Measured first, with twelve lines added to grown cities: at a fare and without a car charge 1 to 4% ride and as many drive as before, because ways to work take 7 to 9 minutes. With free passes and a car charge of 100, 8 to 30% ride, and where most ride, driving falls from 42% to 19%. So a city left alone with the usual rules builds none within 40 years, and is the same as without buses.
- T47 A city in a lake (report `2026-12-25-070734`): the 3D view showed the land of city 5 while city 4 was running, because it read the city number from the field below the map. Nobody had built in the water, and the rugged valley had the same cause. It now always shows the land of the running city.
- T42, T44, T45 Schools (report `2026-12-25-064207`): primary (1) and secondary schools (2) count pupils, are sized for the next five years, and grow up to three storeys high in dense areas. Vocational schools (V) make learning a trade up to 40% quicker. Research needs a university (U); until then firms import what they need to know. Look at: a dense city after year 100, whether small schools still sit side by side, and whether vocational schools and a university come at a sensible time. Pictures: `inbox/T45-map.png`, `T45-university.png`.
  After 40 years (three lands, three runs each) 0 to 3 small schools stand in a cluster instead of 4 to 11, and well-being is higher (hilly .50 to .59 instead of .39 to .48). Flat cities are smaller, 34,000 to 37,000 people instead of 43,000, and have a third fewer research firms; coastal ones are larger. After 100 years seven of nine cities are larger than before, the other two 1 to 2% smaller.

## Cluster: The coast (changes the economy, new baseline)

- [ ] T48 A protected shore (report `2026-12-25-072859`, city 5, year 167): factories, shops and streets stand on the beach, some streets end in the sea. Plots keep only 4 m from any water, sea and brook alike, and nobody looks at how high the ground lies above the tide. So: no plots or streets on low ground by the sea, except harbours and bridges if they ever come; rivers and lakes keep a narrower bank. Coastal cities lose land, so compare their size. Touches `map.ts` and `streets.ts`, like T15 and T20.

## Cluster: Traffic (changes the economy, new baseline)

Measured in six cities after 45 years (flat 1 and coast 3, three runs each). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere: most jammed streets were never widened. Lorries make a quarter of the kilometres of work and freight traffic, but only 1 to 6% of the time lost in jams; the rest are people driving to work. Shopping trips are not counted.

- [ ] T34 Railway: a line and a station that carry freight instead of lorries and bring visitors. Good for exports and tourism; little help against jams, see above.
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride.

## Cluster: Growth and industry (changes the economy, new baseline)

Findings of 2026-12-24: too much industry still after T29; larger cities are polluted everywhere; without higher taxes the city cannot afford land.

- [ ] T37 Only if factories close the city in: a zone for industry in one direction only, and rules that make cleaner technology mandatory. Esther wants to try without first.
- [ ] T38 Cleaner plants for the city itself. In a test city after 40 years, before T31, its two power plants, landfill and sewage ponds caused 67% of all fumes and factories 6%, because it could only afford the cheapest and dirtiest class.
- [ ] T41 Very long games: report `2026-12-24-191501`, year 355, shows a city that broke down. 63,000 people among homes for 227,000, wages of 32,000, no export firm left, and 725 facilities whose repairs cost 1,500 m a month. Find out what came first. T40 removes the needless repairs, but perhaps not the cause. Outside banks paid for most repairs by writing off debt, see T49; what first pushed the city into debt is still open.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T35 Land prices: in two cities left alone, money was what stopped the city from buying in 9% and 34% of the quarters after year 20; mostly it waited because a quarter of its land was still free. At 24% income tax money never stopped it. Whether cheaper land, or a price not tied to land value, makes cities larger is open: one run each was inconclusive.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Street network (changes the economy, new baseline)

Report `2026-12-24-121711`. Figures from a rerun in Node, which gives a similar city, not the same.

- [ ] T15 A plan with fewer dead ends, and a ring of main streets that links the roads to the neighbouring cities. 14% of the junctions planned on the city's land are dead ends, and half of those built after 80 years were planned that way. Touches `streets.ts`.
- [ ] T20 Broken plots: 2 of 5,104 in mountains 2 have sides that cross. Touches `map.ts`. Together with T15.
- [ ] T16 Build order: close gaps and finish main streets before opening more side streets. The other half of the dead ends are streets whose next piece was never built: 301 planned streets on city land are missing, although the city keeps buying land. Touches `streetworks` in `sim.ts`. Needs T15.
- [ ] T17 Ring road as a proposal of the transport minister, in parts: a tangential stretch where traffic that only passes through jams the centre. Counts through traffic apart from traffic that starts or ends there. 82% of all traffic runs on the roads to the neighbouring cities, which meet in the centre. Needs T15.

## Milestone 2, Playable

Reasons and findings: https://claude.ai/artifact/TaXTCmLreU1hDmwjENyZMW

Done when: the same land, played twice for 50 years with different priorities, gives two clearly different cities, no budget was a formality, and the cause of every surprise can be found.

Decided on 2026-12-24:
- The game stops every New Year with a prepared budget that one click accepts. In between only an alarm stops it.
- A city that cannot pay cuts services; the game goes on.
- Banks have capital of their own and borrow the rest outside at the world's interest rate. They lend only if they expect loan and interest back. Bad loans eat their capital, and they lend less to everybody.
- Crises are rare but dangerous, about one a decade. A city with a reserve gets through.
- One running city is saved automatically.

### 0. City loans, before the budget

- [ ] T49 Bank loans for the city, with a term and a credit check against what the budget leaves over. They replace the overdraft and the write-off above twelve months' income. Needs T41, or done together with it: in report `2026-12-24-191501` outside banks paid for most repairs through that write-off, and wages exploded. The same debt forced on a small test city led to the same collapse within 16 years. What first pushed the city into debt is still open.

### 1. First budget

- [ ] T5 Accounts per department: income, running costs, renewals and investments, instead of one share (`funded`) for all. Savings (T39) become the reserve of the finance department. Needs T49.
- [ ] T11a Budget day: choose investments, set each department's amount in money, next to what keeps today's service. An automatic mayor for `verify` goes through the same budget. Budgets go into the journal, so that reports can be replayed. The many kinds of facility and their proposals, with T45 also four kinds of school, have to become a manageable number of decisions, for example as programmes. Needs T5.
- [ ] T11b Ministers spend their amount by themselves, renewals included, and cut service when it runs out. Needs T11a.
- [ ] T11c The pace: a year lasts 3 seconds at 4 months a second, too short between two budgets. Needs T11a.
- [ ] T50 Something to decide from the start. Left alone, three test cities approved at most one project a year in years 6 to 10 (measured before T39). Needs T11a.
- [ ] T51 Administration has an effect. Today it only costs money, so cutting it is free. Needs T5.
- [ ] T52 Autosave of the running city in the browser. Needs T11a.

### 2. Looking ahead

- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances. Needs T11a.

### 3. Ministers disagree

- [ ] T12 Who is for and against a proposal, and why, from the model's figures. Needs T6.

### 4. Crises

- [ ] T53 Bank loans to owners, developers and firms, judged by expected rent or profit. Today owners always get 70%, and founders without a job 20,000 without interest. Needs T49.
- [ ] T7 Crises: export prices and interest first, drawn from the city number so that replays stay exact; alarms; money outside the yearly budget. Left alone, the test cities grow with hardly a setback, so this needs work on the economy too. A lead: with even larger factories, tried for T29, one of two cities lost half its people within 50 years and ran out of money. Needs T6 and T53.

### 5. Playtest

- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T7, T9 and T12.

### Alongside: 3D

- [ ] T8 3D as the main view, on flat land too, with the data layers on the flat map as a tool. Pointing at an option of a proposal shows its site. Can start any time, but not together with T3 or T4.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. Needs T4, T8.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
- [ ] T24 Several buildings on one plot.
- [ ] T26 Merge plots back to back too, and split large ones again. Today plots merge along one street only, and for good.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T54 Insurance, together with crime and damage. Neither exists in the model yet.
