# Backlog

Milestone 1, Trustworthy. Clusters and tasks are in priority order.

## Decisions

None open.

## Ready to test

- [ ] T80, T81, T83 The land and its streets. Cowork's three branches, brought together with offices and courts.
  - T80 Public buildings take plots of a believable size: up to 8 side by side, or a site of 0.45 to 5.8 hectares laid out inside a block when a minister asks. Three rules under Proposals and land, all on: large sites are only for public buildings; land is claimed as soon as a minister asks; empty claimed land is bought early if the purse allows. A claim lasts ten years, is listed and marked on the map and in 3D, and can be given up. Reserved land costs a quarter of the land around it, a guess like the ten years.
  - T81 Halls have one floor and reach back into the open land behind their plot.
  - T83 Only ring roads, arterial roads and main streets are planned. Small streets and plots emerge where land is needed. Tiles are 600 m wide instead of 540.
  - Fixed while merging: woods on land without plots no longer counted for the surroundings; and a university was proposed only while every basic service was good, so a city that started slowly got neither a university nor a court for decades.
  - Look at: whether the streets look like those of a real city; whether schools, hospitals, plants and halls look large enough; whether claims hold back too much building; whether a city should cross its river sooner, for it now finds enough land on its own bank at first.
  - Also fixed: bridges to empty land were never proposed, because their worth was counted in plots, which now appear only with a street; land out of reach counted as free, so a full city bought none; a city left to itself saves for five years at most for a large university and buys the best tile it can pay for; when a larger facility replaces smaller ones, their staff move along (found by Cowork: a city of 82,000 was a year without a hospital).
  - Measured against `main` (three lands, three runs, 40 years, before the staff fix): in the middle of each range, 11% fewer people on gentle land, 6% more on hilly land, 16% fewer on the coast; well-being lower on gentle and hilly land (.55 and .53 instead of .65 and .68), higher on the coast. `npm run verify` passes. That run of ten cities then failed in one: the city with a forced debt fell from 51,000 to 1,200 people.
  - Fixed after that run and after four reports from city 1: repairs did nothing for what was far past its life, so a city in debt wasted its loans; no street ever started at the far end of a new bridge, and the land there still counted as a reserve; land never seemed to pay for itself once the budget only broke even; worn parks, schools and courts, and small new buildings, could hardly be paid from the savings; schools, hospitals and courts now stand among homes; no trees in rivers.
  - Measured after these fixes (three lands, three runs, 40 years): well-being higher on gentle and hilly land (.58 to .66 and .55 to .61), more people on the coast, but more fumes there. All ten cities of up to 100 years pass, the one in debt has 49,000 people. One (gentle 6) loses 24% of its people for a while. After 40 years cities own no more tiles than before.
  - Look at, in a new city: whether land across a new bridge fills up; whether proposals and worn facilities still wait although there are savings; whether the city buys land soon enough; whether schools and courts stand among homes.

## Cluster: Traffic (changes the economy, new baseline)

Measured in six cities after 45 years (flat 1 and coast 3, three runs each). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere: most jammed streets were never widened. Esther sees the same in two large cities (T74): roads out of the region flow, jams stand in the centre and in new industrial zones where widening has not caught up. Lorries make a quarter of the kilometres of work and freight traffic, but only 1 to 6% of the time lost in jams; the rest are people driving to work. Shopping trips are not counted.

- [ ] T34 Railway: a line and a station that carry freight instead of lorries and bring visitors. Good for exports and tourism; little help against jams, see above.
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.

## Cluster: Growth and industry (changes the economy, new baseline)

Findings of 2026-12-24: too much industry still after T29; larger cities are polluted everywhere; without higher taxes the city cannot afford land.

- [ ] T71 Ministers suggest larger and cleaner facilities sooner. Esther finds the first growth slow because upgrades come late. Together with T38: cleaner plants also improve the surroundings (T70). Against it: in years 7 to 15 the city has hardly any money for projects, so either loans become normal for upgrades that pay for themselves, or something else has to wait. Measure first when upgrades are proposed, and when they would pay.
- [ ] T37 Only if factories close the city in: a zone for industry in one direction only, and rules that make cleaner technology mandatory. Esther wants to try without first. After T70, factories still stand on 12 to 15 of 16 sides after 40 years, though they harm less.
- [ ] T38 Cleaner plants for the city itself. In a test city after 40 years, before T31, its two power plants, landfill and sewage ponds caused 67% of all fumes and factories 6%, because it could only afford the cheapest and dirtiest class.
- [ ] T58 The pay spiral in a shrinking city. Public employers raise pay by up to 2% a month while posts stay empty, however little money the city has; private firms hire less instead. In the dying twin of T57 wages rose from 5,100 to 7,900 while jobs were lost, in a city emptied by the highest income tax ninefold, and local costs with them. Holding public pay near private pay saved three of four populations of that city even without the cure of T57, but once a city shrinks fast, private pay rises too. Tried and left out, because it changes every city.
  - A ghost town needs a floor as well: 200 people on nine tiles, for whom banks give up more than the city's income every month. Facilities have to close, or the game has to say that the city has failed.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T35 Land prices, fine-tuning only. That land gets too dear for large cities is intended: it keeps them to a size that runs in a browser on an average computer of 2025. Esther finds it no longer a big issue. In report `2026-12-25-070734` (349,000 people, 39 quarters) a quarter cost 360 to 490 m, about two months' income, but would have paid for itself only after 94 to 99 years.

## Cluster: Buildings (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2: homes, flats and factories in the city, with details only near the camera. Decided by Esther: Use becomes a layer like the others. While it is active, buildings are coloured by use; without a layer, the normal view shows them with walls, windows and roofs.
  - Step 3: patterns for offices, shops, hotels, research, schools, hospitals, plants and the other public buildings. Until then they stay plain.
  - Needs T80, T81 and T83, because buildings adapt to their plots.

## Cluster: Verification

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. Needs T2.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. Only for tasks that touch graphics, and only the scenes concerned. Needs the camera control of T3.

## Cluster: Street network (changes the economy, new baseline)

- [ ] T83, step 2: fewer homes along main streets. Since the street skeleton about 60% of residents live on a main street, before it was 27 to 37%, so noise is why fewer homes have good surroundings. Small blocks are bounded by main streets on all sides. Either the smaller main streets become ordinary ones, or shops and offices bid more for plots along them. First hear from Esther how it plays.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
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
  3. Crime and prisons: done. Esther: works as expected, prisons get proposed and built, and a city recovers from much crime within a few years. Hotels do not notice crime yet.
  4. Fires: chance decides where, drawn from the city number; firefighters decide how much burns. Damaged buildings, then insurance (T54).
  Check for every step that it cannot start a spiral of less service, fewer people, less money.
- [ ] T75 The bill for neglect. After years of too little staff, Esther set a city of 500,000 back to 100%. The worst service came only then: it borrowed 6 billion for worn-out facilities, and the interest almost broke it. That this is dear is right, but the budget should show it coming: what the backlog of renewals would cost by now, next to what a cut saves. Check whether everything is renewed at once, so that works close many facilities in the same years, and whether renewing the worst first would spread it. Belongs with T6.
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

- [ ] T9 Visual clues on the stylised city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. Needs T4.

## Later

- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather. After the departments and the budget.
- [ ] T24 Several buildings on one plot.
- [ ] T26 Merge plots back to back too, and split large ones again. Today plots merge along one street only, and for good.
- [ ] T19 Traffic analysis for the planner: where traffic comes from and goes to, what only passes through, where time is lost. Needs T17.
- [ ] T76 Explore other connections to the outside world, as Esther suggests: rail, highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. The railway is described in T34; decide on both together.
- [ ] T54 Insurance. Needs crime and fires (T72).
