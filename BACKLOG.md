# Backlog

Milestone 1, Trustworthy, is reached (Esther, 2026-12-28): ten cities on all kinds of land survive up to 100 years, and changes can be checked. Now milestone 2, Playable. Topics are in priority order, and so are the tasks within them.

## Decisions

None open.

## Ready to test

- [ ] T93 Homes above shops, and shops in the lower floors of office buildings.
  - A developer may put small premises on the ground floor of flats or offices, where that earns more than the same use on every floor. Passers-by are worth most to the ground floor, and homes above it hear a quarter less of the street.
  - Owners also turn the ground floor of existing buildings into shops where it pays. Whoever lived there moves out and looks for another home; empty flats go first. So shops appear along busy streets in cities that run already.
  - Shops, restaurants, childcare, offices, research and builders move in. Workshops may not, below homes. A new city starts with shops in the old centre.
  - The map marks shops on the ground floor with a stripe along the street. In 3D they have shop windows and awnings, and a click says for example “12 two-room flats above 2 small business units”.
  - Measured in three test cities: after 25 years, 34 to 46% of the buildings with several floors on busy streets in and around the centre have shops below, before there were none. After 30 years the cities have about 5% fewer people than before, less polluted air and slightly more office jobs. Over 100 years all twelve cities of the full check pass, with 5% more people in all. Single cities differ by up to a third either way; “worn debt”, which starts year 30 in debt, falls most, from 57,000 to 37,000.
  - Found on the way: the city could clear a plot for a large public building while a private house was still going up there. The house was then finished inside the school, and the rent its residents paid vanished. The city now waits or looks for another place.
  - Look at: busy streets in and around the centre; whether there are enough shops, or too many.
- [ ] T95 No huge gardens behind offices, shops and homes, and T97 hotels in buildings of their own.
  - The gardens came from former factories, whose plots reach 60 to 115 m back. The simulation let an office cover more than half of such a plot, but it is drawn along the street with one wing at most. Now it counts as large as it is drawn.
  - So the owner sells what lies further back: as plots along the other street, or as open land if there is none yet, where a new street may come. When a factory makes way for something else, and also behind buildings that stand already, bit by bit, mostly from 115 to 63 m. Plots that others enclose on all sides stay as they are.
  - A hotel has a whole building, and a click says “Hotel”. A new city starts with a small inn. When guests need the room, investors reopen an empty hotel, enlarge one or build another where guests like to stay.
  - The number of guests has not changed, so there are few: one or two in a city of 60,000. Before, up to 81 tiny ones shared buildings with others; in a running city nearly all of them close within a year.
  - Measured: after 28 to 32 years offices and shops on such deep plots are gone, and at most one home per city is left on one. After 30 years the cities are about a tenth smaller in two of three lands, after 100 years all twelve cities of the full check pass with as many people in all. Single cities differ by up to a fifth either way. In the gentle land people are less content after 30 years (0.37–0.47 instead of 0.50–0.64), not in the other two; after 100 years there is no difference.
  - Look at: the land behind offices and flats that replaced factories; whether hotels can be found and look right.
- [ ] T109 Several buildings of a service at once in a very large city.
  - Where even one and a half of the largest projects would not close the gap, a minister proposes a bundle, for example “6 police headquarters”, each in the district that lacks most after those before it. One building, half of the bundle and all of it can be chosen, or saved up for. The map shows every place.
  - A bundle has at most a quarter as many buildings as the city has of that service, and no more than 12. So it starts with eight of a kind, and smaller cities work as before.
  - Single projects of other services are paid for first. For a bundle the city borrows only while it owes less than three months of income.
  - Found on the way: ministers proposed large plots on which the city had built already. Such a proposal is impossible, and where every option was, it vanished without a word. That is probably why secondary schools had no proposal in Esther's city; not checked there.
  - Measured in four stand-ins for a very large city, with facilities a quarter as large and people suddenly expecting twice as much: after five years services work at 73% instead of 67% on average.
  - Over 100 years all twelve cities of the full check pass, with as many people in all as before. One small gentle city (gentle 6) ends about 12% smaller, in all six runs with slightly different numbers of founders. That comes from no longer proposing built-up plots, not from the bundles, which never appear there; why it costs that city people is not known.
  - Esther, 2026-12-29 (`inbox/2026-12-29-192501-…`, city 7, year 222, 830,000 people): much better, supply follows demand. In cities started before, fire stations crowd together in some places and are missing in others, and this is not put right within a few years; that is acceptable. She tests it once more in a new city.
  - Look at: police, fire stations and primary schools in the city of almost a million over some ten years; whether secondary schools are proposed now; how long the city takes to prepare the proposals in autumn.

## Next

1. T112: a building line, so that streets can be widened later. Before T100, which hands out the land next to the streets.
2. T100: no awkward gaps between plots.
3. T114: a town hall.
4. T113: realistic streets and traffic, a new topic (Esther, 2026-12-29). Perhaps after T92.

T92 (trees) fits in whenever a small graphics task does.

## Buildings and looks (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2 is done, confirmed by Esther on 2026-12-28.
  - Step 3: patterns for the rest, in parts that can be tested one by one. Until then they stay plain.
    - 3a, offices, research, shops and hotels, is done: Esther recognises offices and shops, and stepped blocks convince (2026-12-28). Hotels are drawn but hardly ever appear, see T97.
    - 3b, schools, universities, hospitals, police, fire stations, courts and prisons, is done: Esther finds them quite recognisable (2026-12-29).
    - 3c: plants for power, water, waste and sewage, bus depots and landmarks; parks are done with T108. Then their letter signs go as well (T103).
- [ ] T92 Trees of one kind. In the woods and on open land they are smooth balls and cones up to 25 m high, in gardens leafy ones of about 6 m (`inbox/2026-12-28-144407-…`). Esther prefers the garden trees, but wants to keep the trees that are typical of each climate zone. Draw the wild ones with leaves in the same way, one shape per typical tree (broad crowns, firs, cypresses, palms), at sizes that go with the houses, and let gardens use some of them. Watch the speed: there are many more of them, so from afar they stay simple, in the same colours and outlines. Some also stand in the street (`inbox/2026-12-28-145255-…`).
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. The scripts that made the pictures for T84 are a start.
- [ ] T9 Visual clues in the city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. After T84, step 2, because the clues sit on the new walls and roofs.
- [ ] T24 Several buildings on one plot. Changes the economy.

## Safe running cities

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. As cities are saved now (T52), a report could carry the saved city instead, about 10 to 40 MB. A start: `inbox/tools/rec.mjs` replays a report in the browser's worker and keeps what it sent, `play.mjs` shows it again within seconds; all nine reports of 2026-12-28 came out exactly.

## Budget and ministers

Done when: the same land, played twice for 50 years with different priorities, gives two clearly different cities, no budget was a formality, and the cause of every surprise can be found. Reasons and findings: https://claude.ai/artifact/TaXTCmLreU1hDmwjENyZMW

Decided on 2026-12-24:
- The game stops every New Year with a prepared budget that one click accepts. In between only an alarm stops it.
- A city that cannot pay cuts services; the game goes on.
- Banks have capital of their own and borrow the rest outside at the world's interest rate. They lend only if they expect loan and interest back. Bad loans eat their capital, and they lend less to everybody.
- Crises are rare but dangerous, about one a decade. A city with a reserve gets through.
- One running city is saved automatically.

- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances.
- [ ] T75 The bill for neglect. After years of too little staff, Esther set a city of 500,000 back to 100%. The worst service came only then: it borrowed 6 billion for worn-out facilities, and the interest almost broke it. That this is dear is right, but the budget should show it coming: what the backlog of renewals would cost by now, next to what a cut saves. Check whether everything is renewed at once, so that works close many facilities in the same years. Repairs work better since T85, so measure again first. With T6.
- [ ] T114 A town hall (Esther, 2026-12-29). The staff of Finance, Planning and Social security have no building; they work nowhere. Give them a town hall that is extended as the staff grows, as courts are, with a pattern of its own in 3D. Decide when building it: what happens while there is too little room, and whether a very large city adds district offices. Changes the economy.
- [ ] T110 Panels per department, better organised and easier to take in (Esther, 2026-12-29, after T106). Waits for Esther: more experience with the game first, then directions.
- [ ] T12 Who is for and against a proposal, and why, from the model's figures; where the interests of departments conflict. Needs T6.
- [ ] T10 Move the automatic decisions out of the player's options, but keep them for tests. Needs T7, T9 and T12. Ends the milestone with a playtest.

## Setbacks and crises (changes the economy, new baseline)

- [ ] T79 Very low support for those out of work empties a young city: with 300 a month instead of 1,300, a test city lost 80% of its people, already before crime existed. Find out why so many depend on it at the start, and soften it, or say so at the slider.
- [ ] T58 The pay spiral in a shrinking city. Public employers raise pay by up to 2% a month while posts stay empty, however little money the city has; private firms hire less instead. In the dying twin of T57 wages rose from 5,100 to 7,900 while jobs were lost, and local costs with them. Holding public pay near private pay saved three of four populations of that city, but once a city shrinks fast, private pay rises too. Tried and left out, because it changes every city.
  - A ghost town needs a floor as well: 200 people on nine tiles, for whom banks give up more than the city's income every month. Facilities have to close, or the game has to say that the city has failed.
- [ ] T53 Bank loans to owners, developers and firms, judged by expected rent or profit. Today owners always get 70%, and founders without a job 20,000 without interest.
- [ ] T72 Fires, the last step of what too little staff does; the others are done and confirmed. Chance decides where, drawn from the city number; firefighters decide how much burns. Check that it cannot start a spiral of less service, fewer people, less money. Hotels do not notice crime yet.
- [ ] T54 Insurance against damage. Needs T72.
- [ ] T7 Crises: export prices and interest first, drawn from the city number so that replays stay exact; alarms; money outside the yearly budget. Left alone, the test cities grow with hardly a setback, so this needs work on the economy too. A lead: with even larger factories, tried for T29, one of two cities lost half its people within 50 years and ran out of money. Needs T6 and T53.

## Land, water and air (changes the economy, new baseline)

Decided on 2026-12-25: lands differ in difficulty, but on none may a city be doomed from the start. Cities that grow more slowly are fine. Checked with 45 cities in all nine climates (T64): none failed, and deserts are no harder than other lands, because water plays no part.

- [ ] T63 Water comes from somewhere. A water catchment needs fresh water nearby and a fairly clean plot; today a waterworks stands anywhere and pollution does it no harm. If fumes around it get too dense, the city limits pollution within a radius (a rule of the mayor) or builds a new catchment elsewhere. That makes a problem that follows from the player's decisions, as T7 wants. Deserts and other lands without a river near the middle need an oasis or a lake at the founding. Repeat the check of all climates afterwards.
- [ ] T37 A rule that makes cleaner technology mandatory for industry, next to the zones for pollution. No zone for industry on one side of the city (Esther, 2026-12-28). With T63.

## Streets and traffic (changes the economy, new baseline)

- [ ] T107 Roads to other towns take credible routes (Esther, `inbox/2026-12-29-132403-…`, city 1, year 209). The road leaving in the south-east follows the coast, turns north through a side valley past three lakes and ends in a tunnel, though the land looks flat enough for a direct way along the coast or past the first lake. Find out where it is meant to lead, and what makes the direct way dearer. Saved cities keep the roads they have, or can no longer be opened: check first.
The street pattern stays as it is (Esther, 2026-12-28). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere, mostly in the centre and in new industrial zones. Most time in jams is lost by people driving to work, only 1 to 6% by lorries. Shopping trips are not counted.

- [ ] T112 A building line (Esther, 2026-12-29). The city may want to widen a street, so houses keep a minimum distance from its middle, which can differ between main streets, arterial or tangential, and side streets.
  - Decided on 2026-12-29: 8 m along side streets, room for one or two widenings, and 13 m along main streets of every kind, room for all three. Tests will tell.
  - Today: a side street is 10 m wide and a main street 16 m, pavements included. Plots begin 6.5 m and 9.5 m from the middle. Each of up to three widenings adds 1.5 m on both sides, so a fully widened street reaches 9.5 m and 12.5 m: 3 m into the plots.
  - Owners may own and use the strip in front of the line as a front garden, forecourt or parking, but not build there. When the city widens the street it buys the part it needs, so widening costs land as well. T100 gives leftovers up to the street to owners on the same terms.
  - It holds for new buildings. Those that stand there already stay until they are replaced; until then the street cannot be widened there, or the city has to buy the house. Decide which when building it.
  - Changes the economy: less room to build, dearer widenings. Compare the density of the centre before and after.
- [ ] T113 Realistic streets and traffic (Esther, 2026-12-29). A direction for now, to be split into tasks that can be tested one by one. A first order:
  - Streets drawn with lanes, pavements and pedestrian crossings, at widths that match the lanes the simulation counts. Needs T112.
  - Junctions: roundabouts, traffic signals, right of way. First drawn, then with an effect on how many cars get through.
  - Cars, lorries and buses that follow lanes and wait at junctions, so that jams can be seen where the simulation has them. Watch the speed in large cities.
  - Trips other than to work: shopping, school, leisure, and buses for them as well. Today buses only carry commuters, and shopping trips are not counted. Changes the economy.
  - Belongs together with T87 (looking ahead, through traffic) and T107 (credible roads to other towns).
- [ ] T87 The transport minister looks ahead: widen streets before new homes, offices and industry fill them, not only for public buildings (T85), and propose a missing stretch of a main street where through traffic jams the centre (the former T17). Private buildings one by one hardly ever overload a street; many together do. Count through traffic apart from traffic that starts or ends in a place, and show the player where it comes from and goes to (the former T19).
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.
- [ ] T100 No awkward gaps between plots (`inbox/2026-12-28-173336-…`, city 1, year 94). Every plot has four corners, so between plots, and between a plot and a bending street, strips and wedges are left that belong to nobody and fill with trees. Owners buy such leftovers next to their plot, up to the street or the neighbour, so that a plot can have more than four corners. Gardens, hedges and fences follow the new outline, buildings stay as they are. Leave alone what is large enough for a plot of its own, and what a street needs. Changes the economy (price of the land, land tax, trees); fits with T95, because both are about owners trading pieces of land. Needs the building line (T112): what lies in front of it may be owned, but not built on.
- [ ] T83, step 2: fewer homes along main streets, where 50 to 60% of residents live and noise spoils the surroundings. Shops and offices bid more for plots there, the streets stay. Low priority.
- [ ] T86 Main streets of a city that run side by side for some hundred metres, less than 40 m apart, as in cities 9 and 11 at the usual settings. Overland roads no longer do (T85). Low priority.

## Later

- [ ] T76 Other connections to the outside world, as Esther suggests: rail (the former T34), highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. Rail is good for exports and tourism, but little help against jams.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
