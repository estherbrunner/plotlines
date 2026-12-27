# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- [ ] T72, step 3: crime and prisons. Everybody has a small chance to steal each month, larger for the young, the poor and those out of work, and larger where police are weak, where much is stolen already, where Social security has too few people, and where thieves are let go because cells are full. Victims are neighbours and shops nearby. Cells: none in a police post, 15 in a station, 45 in headquarters. When they no longer do, the ministers ask for a prison (40, 100 or 200 cells) with staff of its own. New Crime layer, chart, and figures under Security in the budget. Measured: about the usual level in a city run normally, with waves up to twice that; three to four times with half the police. Look at: whether crime follows from what you do, whether it has the right weight, and whether prisons come at the right time.

- [ ] T80, step 1: larger plots for public buildings, on branch `public-plots`. Up to 8 neighbouring plots instead of 3, by kind and class: a usual primary school takes 5, a hospital or power plant 8, a police station 2. Where the right place has no room for that, a facility takes fewer plots rather than move far away. Measured against `main` (three lands, three runs, 40 years): 2.3 to 2.8 plots per facility instead of 1.3; in the middle of each range, cities have 14% fewer people on flat land, 12% fewer on hilly land and as many on the coast; well-being is about the same, except on the coast, where it falls from .69 to .60. The baselines are not saved, for they come from another version of Node: `npm run verify save` and `npm run compare save` after merging. Look at: whether schools, hospitals and plants look large enough next to homes.

- [ ] T80, step 2: large sites and land for later, on branch `site-planning`, which contains step 1.
  - The street plan keeps large sites free along the main streets before it lays any side street: 0.8, 2.5 and 5.8 hectares, 40 to 100 of them in the whole region. A facility that would really take about that much goes there if it can, landmarks and prisons too. On such a site it stands in green.
  - Three rules under Proposals and land, all on: large sites are only for public buildings; land is claimed as soon as a minister asks for a building; empty land that is claimed is bought before the building can be paid for, if the purse allows.
  - A claim keeps everyone else from building there. If the proposal is put off, the recommended site stays claimed for ten years, one per kind of building, and the next proposal comes back to it. Buildings on claimed land stay until the city builds. Claims are listed, can be given up, and are marked on the map and in 3D. Land bought and no longer needed is sold.
  - Reserved land costs a quarter of the land around it, for nobody else may build there. A guess, like the ten years.
  - Measured against `main` (three lands, three runs, 40 years): in the middle of each range, 6% fewer people on flat land, 18% fewer on hilly land, 7% more on the coast; well-being .05 to .12 lower. After about 30 years 7 to 8% of the land belongs to public buildings. `npm run verify full`, ten cities up to 100 years, passes: 3% fewer people in all, well-being .55 instead of .52 on average. Left to themselves, cities hardly ever have the money to buy land early.
  - Not yet: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes. Baselines: `npm run verify save` and `npm run compare save` after merging.
  - Look at: whether sites are where you would want them and large enough; whether claims hold back too much building.

- [ ] T82 A skeleton of main roads, and small streets that emerge, on branch `street-skeleton`, which contains T80. Replaces the fixed sites and the rule that keeps them for public buildings.
  - Tiles are 600 × 600 m, the region 6.6 × 6.6 km. Three ring roads and the arterial roads are planned first and run through; smaller main roads divide the rest into blocks, from about 6 hectares in the centre to 30 near the edge. Roads run in long curves at a steady incline and rather along water.
  - Players never see the plan. Main roads are built in pieces; small streets and plots appear when somebody needs land. A public building takes a site as deep as it needs inside a block, and new halls have one storey and reach back into open land, on plots up to 115 m deep (part of T81).
  - When a larger facility replaces smaller ones, their staff move along. Before, it opened nearly empty, and one city of 82,000 went without a hospital for a year and lost a quarter of its people.
  - Measured against `main`: `npm run verify full` passed for ten cities before that last fix; after it two of the ten and `npm run verify` ran again and passed. Before the fix 5% fewer people in all, well-being .50 instead of .52 on average, but .39 instead of .53 on hilly land. The city with a large forced debt recovers worse than on `main`: it falls by 36% and ends with 30,000 instead of 55,000 people.
  - Not yet: `npm run compare`; factories of 10,000 m². Planning a new city's roads takes about 8 seconds on the server. Baselines: `npm run verify save` and `npm run compare save` after merging.
  - Look at: whether the city still feels free to grow where you want; whether small streets look natural; why hilly cities are less happy.

## Cluster: Traffic (changes the economy, new baseline)

Measured in six cities after 45 years (flat 1 and coast 3, three runs each). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere: most jammed streets were never widened. Esther sees the same in two large cities (T74): roads out of the region flow, jams stand in the centre and in new industrial zones where widening has not caught up. Lorries make a quarter of the kilometres of work and freight traffic, but only 1 to 6% of the time lost in jams; the rest are people driving to work. Shopping trips are not counted.

- [ ] T34 Railway: a line and a station that carry freight instead of lorries and bring visitors. Good for exports and tourism; little help against jams, see above.
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.

## Cluster: Growth and industry (changes the economy, new baseline)

Findings of 2026-12-24: too much industry still after T29; larger cities are polluted everywhere; without higher taxes the city cannot afford land.

- [ ] T71 Ministers suggest larger and cleaner facilities sooner. Esther finds the first growth slow because upgrades come late. Together with T38: cleaner plants also improve the surroundings (T70). Against it: in years 7 to 15 the city has hardly any money for projects, so either loans become normal for upgrades that pay for themselves, or something else has to wait. Measure first when upgrades are proposed, and when they would pay.
- [ ] T81 Industry halls on plots of a realistic size, as Esther suspected. Measured on `site-planning` (three cities, year 40): homes, shops and offices are plausible (medians: house 700 m², block of flats 1,400 to 1,600, small commerce 800, large commerce 2,400). Halls are not: 1,600 m² of hall stand on 2,080 m², 4,000 m² on 4,200, always two storeys on half the plot, so floor area equals plot area and no yard is left. Real industry is mostly one storey, with floor area about 70% of the plot and 28 to 40% yard (London, 2018); building plots sold for business in Nuremberg had 0.66 ha on average (2009 to 2018). About 45 m² per worker is plausible and stays. Suggestion: one storey, 40 to 50% covered: 0.35 ha for the 1,600 m² hall, 0.9 ha for 4,000, and a new class of 10,000 m² on 2 to 2.5 ha for the largest factories. The street plan has to set aside industrial sites on flat land at main roads in the outskirts, as T80 does for public buildings, sold to factories only: owners can merge at most 7 plots in a row, about 0.45 ha. Industry would need about twice its land, 50 instead of 27 ha in a city of 40,000. Risk: dearer land for exporters; larger factories, tried for T29, cost one city half its people, so jobs per factory stay as they are at first. Needs T80, step 2.
- [ ] T37 Only if factories close the city in: a zone for industry in one direction only, and rules that make cleaner technology mandatory. Esther wants to try without first. After T70, factories still stand on 12 to 15 of 16 sides after 40 years, though they harm less.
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

- [ ] T11a Budget day. Sketch `T11a-sketch.png`, agreed with Esther: every New Year the city waits with a prepared budget, one click accepts it. Decided: proposals wait for that day unless an essential service is failing; income and land tax can be changed there; every proposal keeps its choice of options and shows where in the city it would stand. In steps:
  1. The page: done. Esther finds the overview and the projects right in detail, and 5% for urgent matters enough.
  2. An amount in money for each department: done, Esther likes the sliders.
  3. An automatic mayor for `verify` goes through the same budget.
  Later: bars in the departments table, which Esther misses since its lines open in place (T5); show where the interests of departments conflict (with T6); fewer, larger decisions, for example as programmes.
- [ ] T11b Ministers spend their amount by themselves, renewals included, and cut service when it runs out. Needs T11a.
- [ ] T11c The pace: a year lasts 3 seconds at 4 months a second, too short between two budgets. Needs T11a.
- [ ] T50 Something to decide from the start. Left alone, three test cities approved at most one project a year in years 6 to 10 (measured before T39). Needs T11a.
- [ ] T72 What too little staff does, by department, as Esther suggests. Already in the model: worn streets slow traffic and hold fewer cars, a poor hospital raises the death rate, poor schools lower skills, a poor vocational school lengthens training, a poor university stops new researchers, and any poor essential service lowers well-being. In steps, each its own task with its own check:
  1. Social security staff, faster wear, landmarks, accidents: done. Esther cut an old, rich city of 500,000 to 50%, later 30%: services, well-being, hotel nights and research suffered at once, private firms only after 25 years, when streets were bad. Recovery took 50 years and was never complete, which is realistic. A cut of 20% in one or two services for a short time does next to nothing.
  2. Finance (T51) and Planning: done. In Esther's test the city with too few staff grew considerably slower than its twin, and the budget became much harder to steer by, as intended. To watch: a flat city had 42 to 131 factories after 40 years in six runs, against 39 to 87 before, probably chance.
  3. Crime and prisons: built, see Ready to test. Hotels do not notice crime yet.
  4. Fires: chance decides where, drawn from the city number; firefighters decide how much burns. Damaged buildings, then insurance (T54).
  Check for every step that it cannot start a spiral of less service, fewer people, less money.
- [ ] T75 The bill for neglect. After years of too little staff, Esther set a city of 500,000 back to 100%. The worst service came only then: it borrowed 6 billion for worn-out facilities, and the interest almost broke it. That this is dear is right, but the budget should show it coming: what the backlog of renewals would cost by now, next to what a cut saves. Check whether everything is renewed at once, so that works close many facilities in the same years, and whether renewing the worst first would spread it. Belongs with T6.
- [ ] T77 Courts and lawyers, as Esther asks. A court with staff of its own (Security, so the city keeps nine departments): too few judges mean long waits, so sentences come late or never. Law firms are private firms in ordinary premises, they need lawyers, a trade that takes a university like research does, and sell to firms, households and the court. Needs T78: law firms are one kind of office.
- [ ] T78 Office jobs. Commercial buildings hold shops, workshops and research today; offices for services to other firms are missing: law, accounting, insurance (T54), planning. Some need a degree. They want the centre, clients nearby and well-trained people, and make no fumes. Risk: a new kind of firm shifts jobs, wages and land use everywhere, so it comes alone, with its own baseline. Would help against too much industry (T37).
- [ ] T79 Very low support for those out of work empties a young city: with 300 a month instead of 1,300, a test city lost 80% of its people, already before crime existed. Find out why so many depend on it at the start, and soften it, or say so at the slider.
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
- [ ] T76 Explore other connections to the outside world, as Esther suggests: rail, highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. The railway is described in T34; decide on both together.
- [ ] T54 Insurance. Needs crime and fires (T72).
