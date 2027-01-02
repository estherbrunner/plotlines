# Backlog

Milestone 1, Trustworthy, is reached (Esther, 2026-12-28): cities on all kinds of land survive up to 100 years, by now twelve in `npm run verify full`, and changes can be checked. Now milestone 2, Playable. Topics are in priority order, and so are the tasks within them.

## Decisions

None open. Those made are in `DECISIONS.md`.

## Ready to test

- [ ] T84, step 3c, with the placement rules of T63: power, water, waste and sewage plants, bus depots and landmarks look like what they are, so their letter signs are gone.
  - Each of the twelve plants has a shape of its own: water tower, filter basins, cooling tower and coal heap, gas turbines, panels and batteries, landfill, incinerator, settling ponds, digesters. So have all eight landmarks. Buildings stand on level ground of their own, the land between them keeps its slope.
  - Places: water near a river or lake, in clean air, about 600 m from dirty plants and not below a sewage outfall. Sewage at a river, low, below every intake. Coal and gas near cooling water, coal and waste near a main street, a landfill 200 m from water, the heating plant near homes. All of this counts in the choice, nothing is forbidden. A pipe to far water costs extra, and the proposal says how long it is.
  - At the founding, sewage went into the river above the water intake in two of four test lands; now in none of six.
  - Sizes: well 0.25 ha, waterworks 1 and 2 ha; coal 4, gas 2, solar 6 ha; ponds 5, sewage works 1.6, biological 2.5 ha; waste as before (5, 2, 3). Existing plants keep their plot. The lake waterworks is now the large waterworks.
  - Solar: 6 ha of panels are far too few for a city. The plant is mostly batteries, for what the roofs of the city collect.
  - A desert without any river: the city has its well anyway and grew to 15,000 people in 12 years.
  - Cities saved before open again; their plants get the new look where they stand.
  - Fumes: a first version drew dirty plants to the river and the main streets in the city, and the air got 10% worse. Now whoever lives within 1 km counts against a place. A few plants still stand closer in than before: 30% are not in the outskirts after 25 years, 15% before.
  - Measured over twelve starts and 25 years: people −2%, wellbeing −0.01 and fumes +5%, all within chance. All twelve test cities pass 100 years, with 2% fewer people in sum and a wellbeing of 0.60 instead of 0.62 on average; one run each, so this may be chance.
  - Merged with T124 (2027-01-02): all six cities pass 25 years, and six of twelve pass 100 years. The other six (gentle, hilly, mountains, coast, budgets, amounts) were stopped unfinished. Wellbeing is lower than before in 9 of these 12 runs; Esther expects that from larger plants, which disturb more people and take land from other buildings, and accepts it. Not measured.
  - Look at: `npm run buildings`, the last three rows; a new city with a river, where its plants stand. Pictures: `inbox/T84-3c-…`.
- [ ] T122 Fewer, larger parks that serve more people, and long parks along the water (Esther, 2026-12-30 and 2027-01-02, `inbox/2026-12-30-151355-…`).
  - Every park has room for twice as many people on the same land. A neighbourhood park reaches 720 m and a city park 1,200 m, before all of them 450 m. With more land a park becomes one of the next class.
  - Only pocket parks close when others can stand in for them, at most one every three months.
  - Long parks on the strip between plots and water, with a path, trees, benches and playgrounds, and a boardwalk at the beach. They are near for everybody at the junctions they pass. Every four years the minister looks for a bank where one would please people.
  - New plots keep 8 m from the water instead of 4 m, so that a path fits in.
  - Quick check: all six cities pass 25 years. Against `main` they have one park instead of two, 2% more people in sum and a wellbeing of 0.42 instead of 0.40 on average, which may be chance; on average parks serve people a little less well (0.72 instead of 0.79). No long check: the effects on the economy are too limited for that (Esther, 2027-01-02).
  - Long parks: none of these small, young cities built one within 25 years. City 29 with 62,000 people, left to itself, built a riverside walk within four years. A beach promenade was seen only in the pattern book.
  - Saved cities open again.
  - Look at: a city with a river or coast, proposals for a "Riverside walk" or "Beach promenade"; whether larger cities end up with fewer parks; `npm run buildings`, the rows with walks.
  - Left out: streets with trees and benches that count as parks, with T113. Walks that go on under bridges, and past places where old plots reach the water.

- [ ] T129 The game on a website (Esther, 2027-01-02): `npm run site` puts the game alone into `site/`, with hashed names, cache rules for Apache and LiteSpeed (`.htaccess`) and the font from the own server.
  - Served by a local Apache from a subfolder, compression, cache times and types are right, nothing comes from elsewhere, and a new city plays.
  - Copies compressed in advance were dropped: on estherbrunner.ch browsers saved the page as a file, because LiteSpeed sent them without their type. It compresses well by itself.
  - Look at: the game on the website. Other servers than Apache need the same rules in their own settings. Founding a city takes about 30 seconds, while the page still says "Growing forests…".
- [ ] T113 and T43 Realistic streets and traffic, and buses for more than the way to work (Esther, 2026-12-29 to 2027-01-02). Together with T92.
  - Streets in 3D have lanes, kerbs, pavements, cycle and bus lanes, parked cars, trees, crossings, signals and roundabouts, and reach the gardens at any width. Entrances to garages, yards and lanes stay free of trees and parked cars.
  - Junctions decide how much traffic gets through: right before left, main street first, roundabouts, signals. Cycling is a third way to get around.
  - Main streets: building line at 14 m, and a third widening for a bus lane that the minister proposes for the sake of bus riders. With it the line moves to 17 m. The fourth widening is not built.
  - People also travel to shops, friends, restaurants, landmarks and school, by bus too, with single tickets. A new secondary school can come with a longer bus line, or one led past it.
  - Saved cities open again: a city saved by `main` after one year opened in the game page and played on into its fourth year, and one of 25 years got wider streets, also in 3D while it ran.
  - All twelve test cities pass 100 years, with streets, plants and parks together. Against the old baseline they have 2% more people in sum and a wellbeing of 0.55 instead of 0.60 on average; one run each, and the old baseline is older than the plants, the parks and tidied plots too, so this does not show what the streets do.
  - Small starts (5,000 people) differ a lot from run to run. Three of them after 100 years, with the streets against `main` without them: 40,000 instead of 28,000, 72,000 instead of 86,000 and 25,000 instead of 49,000 people, together 16% fewer. None collapsed, but that is too few runs to tell an effect from chance.
  - `verify.json` has a new baseline, quick and full, with streets and parks.
  - Look at: a main street close by, a roundabout and signals in a larger city; proposals to widen streets, for bus lanes, and for a secondary school with a bus line. Pictures: `inbox/T113-…`.
  - Left: no cars drive in the city yet, only on the test page (`streets.html`). Right at a junction the kerb is not lowered in front of an entrance. Roads to other towns are plain bands (T107).
- [ ] T92 Trees of one kind: wild trees have leaves like those in gardens, and heights that go with the houses. Graphics only, the economy does not know the kinds.
  - Each climate has its own: firs, oaks and birches in the north, stone pines and cypresses around the Mediterranean, umbrella acacias on the savanna, palms by water where it is warm, tall trees with layered crowns in the rainforest.
  - Heights: oaks 13 m instead of 21, firs 11 to 16 instead of 14 to 24, rainforest 24 instead of 34, each up to a third more or less.
  - Gardens, parks and streets have some of them too: firs and birches, cypresses and pines, or palms.
  - Speed: as many triangles as before or fewer, the graphics card as fast as before; the processor needs about 30% longer per picture (measured while the computer was busy).
  - Look at: the edge of a city near the woods, and `npm run land` in other climates. Pictures: `inbox/T92-…`.

## Next

1. T113, what is left: cars, lorries and buses that drive in the city view, see the list under T113.

## Buildings and looks (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2 is done, confirmed by Esther on 2026-12-28.
  - Step 3: patterns for the rest, in parts that can be tested one by one. Until then they stay plain.
    - 3a, offices, research, shops and hotels, is done: Esther recognises offices and shops, and stepped blocks convince (2026-12-28). Hotels are recognisable too (Esther, 2026-12-30).
    - 3b, schools, universities, hospitals, police, fire stations, courts and prisons, is done: Esther finds them quite recognisable (2026-12-29).
    - 3c: plants for power, water, waste and sewage, bus depots and landmarks are ready to test; parks are done with T108.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. The scripts that made the pictures for T84 are a start.
- [ ] T9 Visual clues in the city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. The clues sit on the realistic walls and roofs of T84, which are there now.
- [ ] T24 Several buildings on one plot. Changes the economy.
- [ ] T127 Draw public buildings into plots of any shape (Esther, 2027-01-02). Today each building fills the four corners of its plots, one part per plot, so its plots can hardly get simpler. Together with T121 (corners that are not at right angles) and before roundabouts cut pieces off corner plots (T113), as both need patterns that adapt.
  - Join the plots of a public building when it is built or rebuilt, and draw it on the whole site, with 3 m to the neighbours and behind the building line.
  - Parks first? They have no building, only paths, ponds and playgrounds.
  - Buildings in saved cities keep their look until they are rebuilt.
- [ ] T121 Buildings at corners (Esther, 2026-12-30, city 29, year 139, `inbox/2026-12-30-140014-…`). They may cover more of their plot, and their wings follow the angle between the two streets. Needs patterns that adapt more. The larger share changes the economy. Shares its drawing with T127.

## Safe running cities

- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. As cities are saved now (T52), a report could carry the saved city instead, about 10 to 40 MB. A start: `inbox/tools/rec.mjs` replays a report in the browser's worker and keeps what it sent, `play.mjs` shows it again within seconds; all nine reports of 2026-12-28 came out exactly.

## Budget and ministers

Done when: the same land, played twice for 50 years with different priorities, gives two clearly different cities, no budget was a formality, and the cause of every surprise can be found. Reasons and findings: https://claude.ai/artifact/TaXTCmLreU1hDmwjENyZMW

Decided on 2026-12-24:
- The game stops every New Year with a prepared budget that one click accepts. In between nothing stops it since 2026-12-26: ministers pay for urgent matters, up to 5% of income a year, and what costs more waits. Whether a crisis stops it again is decided with T7.
- A city that cannot pay cuts services; the game goes on.
- Banks have capital of their own and borrow the rest outside at the world's interest rate. They lend only if they expect loan and interest back. Bad loans eat their capital, and they lend less to everybody.
- Crises are rare but dangerous, about one a decade. A city with a reserve gets through.
- One running city is saved automatically. Done with T52.

- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances.
- [ ] T75 The bill for neglect. After years of too little staff, Esther set a city of 500,000 back to 100%. The worst service came only then: it borrowed 6 billion for worn-out facilities, and the interest almost broke it. That this is dear is right, but the budget should show it coming: what the backlog of renewals would cost by now, next to what a cut saves. Check whether everything is renewed at once, so that works close many facilities in the same years. Repairs work better since T85, so measure again first. With T6.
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

- [ ] T63 Water comes from somewhere. New waterworks look for fresh water and a clean place (T84, step 3c), but pollution that comes later does them no harm. If fumes around it get too dense, the city limits pollution within a radius (a rule of the mayor) or builds a new catchment elsewhere. That makes a problem that follows from the player's decisions, as T7 wants. Deserts and other lands without a river near the middle need an oasis or a lake at the founding. Repeat the check of all climates afterwards.
- [ ] T37 A rule that makes cleaner technology mandatory for industry, next to the zones for pollution. No zone for industry on one side of the city (Esther, 2026-12-28). With T63.

## Streets and traffic (changes the economy, new baseline)

The street pattern stays as it is (Esther, 2026-12-28). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere, mostly in the centre and in new industrial zones. Most time in jams is lost by people driving to work, only 1 to 6% by lorries. Shopping trips are not counted.

- [ ] T107 Roads to other towns take credible routes (Esther, `inbox/2026-12-29-132403-…`, city 1, year 209). The road leaving in the south-east follows the coast, turns north through a side valley past three lakes and ends in a tunnel, though the land looks flat enough for a direct way along the coast or past the first lake. Find out where it is meant to lead, and what makes the direct way dearer. Saved cities keep the roads they have, or can no longer be opened: check first.
- [ ] T113 Realistic streets and traffic (Esther, 2026-12-29). A direction for now, to be split into tasks that can be tested one by one. A first order:
  - Streets drawn with lanes, pavements and pedestrian crossings, at widths that match the lanes the simulation counts. The building line keeps the room for them. Before it is widened, a main street leaves a narrow green gap to the front gardens (Esther, 2026-12-30): the street should reach the gardens at any width.
    - Drawn in the city view since 2027-01-02, with kerbs, cycle and bus lanes, parked cars, trees, crossings, signals and roundabouts.
    - Entrances to garages, yards and lanes stay free of trees and parked cars, and asphalt leads over the green gap (2027-01-02).
    - Left: right at a junction the kerb is not lowered in front of an entrance. Roads to other towns are still plain bands (T107).
  - Public buildings keep their distance from their own street only, not from a second street at a corner (left over from T112).
  - Junctions: roundabouts, traffic signals, right of way. First drawn, then with an effect on how many cars get through.
  - Cars, lorries and buses that follow lanes and wait at junctions, so that jams can be seen where the simulation has them. Watch the speed in large cities.
  - Trips other than to work: shopping, school, leisure, and buses for them as well. Today buses only carry commuters, and shopping trips are not counted. Changes the economy.
  - Aim (Esther, 2027-01-01): basic traffic that works for cities up to 200,000 people. Highways (T125), trams and metro (T126) are not part of it.
  - Junctions (Esther, 2027-01-01), a starting point to improve on: right before left where side streets meet; the main street first where a side street that was never widened meets it, turning right only if there are several lanes each way; a roundabout where a widened side street meets a main street with up to two lanes each way; signals with more lanes.
  - Cycling is the third way to get around beside cars and walking (Esther, 2027-01-01). Main streets keep their cycle lanes when they are widened, at the expense of car lanes, so that cycling stays an option as traffic grows.
  - Smarter signals and buses should relieve traffic (Esther, 2027-01-01).
  - Widths of main streets (Esther, 2027-01-02, see DECISIONS.md): building line at 14 m from the start, and a 3rd widening to 14 m for a bus lane. The transport minister proposes it for the time bus riders save and the drivers who would change to the bus. Today it is never worth it to the minister, who only counts the time of drivers.
  - Later, for cities of over 200,000 people: a 4th widening to 17 m, for which the building line of a street already moves with its 3rd widening. The proposal includes buying and demolishing the last buildings that stand too near (Esther, 2027-01-02).
  - Roundabouts cut a piece off the corner plots (Esther, 2027-01-01).
  - Belongs together with T87 (looking ahead, through traffic) and T107 (credible roads to other towns).
- [ ] T125 Highways without junctions, with lanes of their own to get on and off, wider than main streets and planned as such from the start (Esther, 2027-01-01). For very large cities. Not to be built before there is a clear concept of how they are planned. Highways to other towns: T76.
- [ ] T126 Trams and metro for very large cities, where cars and buses are no longer enough (Esther, 2027-01-01). After T113.
- [ ] T87 The transport minister looks ahead: widen streets before new homes, offices and industry fill them, not only for public buildings (T85), and propose a missing stretch of a main street where through traffic jams the centre (the former T17). Private buildings one by one hardly ever overload a street; many together do. Count through traffic apart from traffic that starts or ends in a place, and show the player where it comes from and goes to (the former T19).
- [ ] T43 Buses beyond the way to work: shopping, school and visits. To be done alongside T113, because bus lanes cannot be judged realistically without these trips (Esther, 2027-01-02). Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.
- [ ] T83, step 2: fewer homes along main streets, where 50 to 60% of residents live and noise spoils the surroundings. Shops and offices bid more for plots there, the streets stay. Low priority.
- [ ] T86 Main streets of a city that run side by side for some hundred metres, less than 40 m apart, as in cities 9 and 11 at the usual settings. Overland roads no longer do (T85). Low priority.

## Later

- [ ] T76 Other connections to the outside world, as Esther suggests: rail (the former T34), highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. Rail is good for exports and tourism, but little help against jams.
- [ ] T118 The late city that has bought every tile (Esther, 2026-12-30, after T95). A mountainous city of over 500,000 people used the land freed by T95 for dense buildings, and all its industry gave way to homes and shops: no jobs left in export firms, no unemployment, plenty of money, services at 99%. Esther sees it as the end of a playable city, where little is left to do, and the economy becomes less credible. To weigh: what such a city lives on (offices already sell to the outside world), whether zoning should keep land for industry, and what goals are left. Belongs with T13 and T46.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
