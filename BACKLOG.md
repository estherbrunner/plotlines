# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- [ ] T61 Roads out of town cross rivers only where it pays. Reports `2026-12-25-140054` (city 2) and `2026-12-25-140728` (city 3). The planner overlooked narrow rivers, knew of none beyond the city's region, and took bridges for almost free. On 26 lands crossings fell from 246 to 92 and the length over water from 16.1 to 4.8 km, with roads 0.2% longer. Only roads beyond the region changed their ways: inside, bridges tie the banks together, and with fewer of them six cities stayed 11 to 19% smaller after 60 years. City 2 has 1 crossing instead of 5, city 3 has 2 instead of 9. Pictures `T61-*.png`. Needs a new city. Look at the same two lands: does the road follow the river believably?
- [ ] T62 No more cities that fail at their founding. Between two rivers there was sometimes too little land for all workplaces: on 13 of 60 lands, worst in mountains, and in 5 of them more than a quarter had no work after ten months. Such a city now starts with a bridge. Report `2026-12-25-200500`: city 7 got one of 330 m, because it was nearest to the centre. Now the city weighs length against distance: 84 m there, with as much land; of 60 lands two others changed (120 to 66 m; 126 m to 24 and 126 m). Needs a new city. Look at city 7 or 11, mountainous, continental, no coast.

- [ ] T67 Ministers count what is planned. Approved buildings count from the day you approve them, for their places and for the people they will reach. While the city saves up for a service, its minister asks for nothing else, unless the service is failing and the money is more than two years away; the proposal then says so, and what you choose replaces the project on the list. Two proposals for the same service: approving one withdraws the other. For three cities over 30 years, proposals for something already on the savings list fell from 114 to 12. Try it: save up for a hospital or a school, and approve one that is asked for. Does the minister keep quiet long enough, and not too long?

- [ ] T68 Roads over a mountain as they would really be. Reports `2026-12-25-201019` (city 7), `2026-12-25-201743`, `2026-12-25-202025` (city 11) `2026-12-25-202747` and `2026-12-25-202901` (city 26, where a fork was broken because the two roads lay at different heights). Roads beyond the region climbed far too steeply; cuts and dams made up for it, 458 m deep in city 26, and bends were smoothed away. Now they keep to 10% with wide hairpin bends. Where even that needs deep cuts, the road follows the valley and goes on in a tunnel to the neighbouring city, as in city 26 and to the south of city 7. On 28 roads tried nothing is cut deeper than 7 m. The ground beside them slopes evenly, no tree stands on them, and they no longer sink into the ground from afar. The economy is unchanged. Needs a new city. Pictures `T68-*.png`.

## Cluster: Traffic (changes the economy, new baseline)

Measured in six cities after 45 years (flat 1 and coast 3, three runs each). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere: most jammed streets were never widened. Lorries make a quarter of the kilometres of work and freight traffic, but only 1 to 6% of the time lost in jams; the rest are people driving to work. Shopping trips are not counted.

- [ ] T34 Railway: a line and a station that carry freight instead of lorries and bring visitors. Good for exports and tourism; little help against jams, see above.
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.

## Cluster: Growth and industry (changes the economy, new baseline)

Findings of 2026-12-24: too much industry still after T29; larger cities are polluted everywhere; without higher taxes the city cannot afford land.

- [ ] T37 Only if factories close the city in: a zone for industry in one direction only, and rules that make cleaner technology mandatory. Esther wants to try without first.
- [ ] T38 Cleaner plants for the city itself. In a test city after 40 years, before T31, its two power plants, landfill and sewage ponds caused 67% of all fumes and factories 6%, because it could only afford the cheapest and dirtiest class.
- [ ] T58 The pay spiral in a shrinking city. Public employers raise pay by up to 2% a month while posts stay empty, however little money the city has; private firms hire less instead. In the dying twin of T57 wages rose from 5,100 to 7,900 while jobs were lost, in a city emptied by the highest income tax ninefold, and local costs with them. Holding public pay near private pay saved three of four populations of that city even without the cure of T57, but once a city shrinks fast, private pay rises too. Tried and left out, because it changes every city.
  - A ghost town needs a floor as well: 200 people on nine tiles, for whom banks give up more than the city's income every month. Facilities have to close, or the game has to say that the city has failed.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T35 Land prices, fine-tuning only. That land gets too dear for large cities is intended: it keeps them to a size that runs in a browser on an average computer of 2025. Esther finds it no longer a big issue. In report `2026-12-25-070734` (349,000 people, 39 quarters) a quarter cost 360 to 490 m, about two months' income, but would have paid for itself only after 94 to 99 years.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Street network (changes the economy, new baseline)

- [ ] T17 Through traffic: the plan now has main streets around the centre (T15), but the city builds them piece by piece like any other street. The transport minister should propose a missing stretch where traffic that only passes through jams the centre. Counts through traffic apart from traffic that starts or ends there. 82% of all traffic ran on the roads to the neighbouring cities, which meet in the centre; to be measured again with the ring.
- [ ] T55 The transport minister removes streets nobody needs, and the land becomes free again. Report `2026-12-25-110519`: carless dead ends at the outskirts of a city of 444,000 people. Today that would save next to nothing: the street budget is a share of the income, and the need for it counts people and lanes. So upkeep has to depend on the length of the streets first. A street may go only if no plot, bus line or planned street needs it. T15 and T16 leave fewer such streets. Needs T5 for the upkeep.

## Cluster: The land shapes the city (changes the economy, new baseline)

Decided by Esther on 2026-12-25: lands differ in difficulty, but on none may a city be doomed from the start. Cities that grow more slowly than before are fine: reaching 100,000 people and surviving 100 years had become almost too easy.

Checked on 2026-12-25 (T64): 45 cities by themselves for 40 years, one draw each, in all nine climates, from gentle to mountainous. None failed: from 10,000 people they grew to between 23,000 and 50,000, and the deepest fall was 18%. The slowest was mountainous and continental without a coast. Deserts are no harder than other lands today (37,000 to 46,000), because water plays no part.

- [ ] T63 Water comes from somewhere. A water catchment needs fresh water nearby and a fairly clean plot; today a waterworks stands anywhere and pollution does it no harm. If fumes around it get too dense, the city limits pollution within a radius (a rule of the mayor) or builds a new catchment elsewhere. That makes a problem that follows from the player's decisions, as T7 wants. Deserts and other lands without a river near the middle need an oasis or a lake at the founding. Belongs with the pollution rules for zones and with T37. Best after T5 and T11a, so that both ways out have a price in the budget. Repeat the check of all climates afterwards: it must stay true that none dooms a city.

## Milestone 2, Playable

Reasons and findings: https://claude.ai/artifact/TaXTCmLreU1hDmwjENyZMW

Done when: the same land, played twice for 50 years with different priorities, gives two clearly different cities, no budget was a formality, and the cause of every surprise can be found.

Decided on 2026-12-24:
- The game stops every New Year with a prepared budget that one click accepts. In between only an alarm stops it.
- A city that cannot pay cuts services; the game goes on.
- Banks have capital of their own and borrow the rest outside at the world's interest rate. They lend only if they expect loan and interest back. Bad loans eat their capital, and they lend less to everybody.
- Crises are rare but dangerous, about one a decade. A city with a reserve gets through.
- One running city is saved automatically.

### 1. First budget

- [ ] T5 Accounts per department: income, running costs, renewals and investments, instead of one share (`funded`) for all. Savings (T39) become the reserve of the finance department.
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

- [ ] T53 Bank loans to owners, developers and firms, judged by expected rent or profit. Today owners always get 70%, and founders without a job 20,000 without interest.
- [ ] T7 Crises: export prices and interest first, drawn from the city number so that replays stay exact; alarms; money outside the yearly budget. Left alone, the test cities grow with hardly a setback, so this needs work on the economy too. A lead: with even larger factories, tried for T29, one of two cities lost half its people within 50 years and ran out of money. Needs T6 and T53.

### 5. Playtest

- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T7, T9 and T12.

### Alongside: 3D

- [ ] T8 3D on flat land without water too. The rest of this task came with T60. Not together with T3 or T4.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. Needs T4, T8.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
- [ ] T24 Several buildings on one plot.
- [ ] T26 Merge plots back to back too, and split large ones again. Today plots merge along one street only, and for good.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T54 Insurance, together with crime and damage. Neither exists in the model yet.
