# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- [ ] T49 Bank loans for the city. Esther on 2026-12-25: loans work and their terms are clear, but the twin's debt grew without end. Fixed: unpaid interest was added to the debt while the payment stayed the same, so a city could owe ever more and still count as paying. Look at: a twin far off no longer flattens your line in the charts; its figure stands in brackets instead.
- [ ] T41 Very long games. Two causes found:
  - Worn out and in debt together was a trap: a city lost 98% of its people within three years. With T49 it recovers: two test cities had 53,500 and 72,500 people 45 years after the same blow. Exports at 60% of the price for ten years cost them people too, but they came back.
  - The game stopped for good when a street opened in a very jammed city. Fixed. It hit two of six cities, in years 130 and 150.
  - What first pushed the city of report `2026-12-24-191501` into debt may have been a jam as in T57; not proven.
- [ ] T15, T16 Streets. Report `2026-12-24-121711`. Needs a new city: running ones keep their plan only until the page reloads. Look at:
  - Main streets lead around the centre, about 950 and 2,000 m out, and stay open where the sea or a mountain is in the way. Do they look natural on your lands, or too round on flat ones?
  - Dead ends: 3 to 5% of the junctions after 40 years, before 9 to 15%. Streets go on to the next one where the land allows it, and the city closes gaps before it opens new sides.
- [ ] T57 A jam no longer kills a small city. Esther's twin of city 1 fell from 9,600 people to 141: its only bridge jammed in year 12, police and fire could not get through, a quarter of the people counted as without service, and over 4,000 left within two years. Widening cost 2.8 m, less than a month's income, but the city was broke and banks lent next to nothing for streets. Such a jam now counts like a failing service: savings and rescue loans are there for it. On the streets of that game (commit feedc93) all eight populations tried died, now eight of eight live. Look at: a jam at a bridge in a poor city, and whether the proposal to widen it offers a loan.
- [ ] T56 Roads to the neighbouring cities lead around lakes. Report `2026-12-25-120252`: the planner saw water only inside the city's region. On 29 lands the longest water crossed is now 307 m, before up to 4.6 km. Look at a new city on the same land (city 1, gentle, continental, coast in the north), zoomed out in 3D.
- [ ] T20 No more broken plots. Nothing to look at.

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

- [ ] T8 3D as the main view, on flat land too, with the data layers on the flat map as a tool. Pointing at an option of a proposal shows its site. Can start any time, but not together with T3 or T4.
- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. Needs T4, T8.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
- [ ] T24 Several buildings on one plot.
- [ ] T26 Merge plots back to back too, and split large ones again. Today plots merge along one street only, and for good.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T54 Insurance, together with crime and damage. Neither exists in the model yet.
