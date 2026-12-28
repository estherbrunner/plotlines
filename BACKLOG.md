# Backlog

Milestone 1, Trustworthy, is reached (Esther, 2026-12-28): ten cities on all kinds of land survive up to 100 years, and changes can be checked. Now milestone 2, Playable. Topics are in priority order, and so are the tasks within them.

## Decisions

None open.

## Ready to test

- [ ] T91 Enough land for public buildings. Before, any of them could shrink to one ordinary plot when no large site was near.
  - Each now gets at least a quarter of the land it would really take in the centre, 35% further out and half on the outskirts; plants always half. A university hospital has at least 1.25 to 2.5 hectares. Prisons, courts and landmarks follow the same rule.
  - Where there is no room, ministers look further out or propose another size. Only an essential service that finds no site at all still squeezes in. Parks may be smaller.
  - All ten cities pass 100 years. They have fewer, larger schools, and spread within the usual range.
  - Look at, in a new city: whether hospitals, universities and schools look large enough; whether they still stand near those who need them.

- [ ] T94 Steep streets and terraces, the three cases Esther reported. Pictures: `inbox/T94-*.png`.
  - Homes high above their street stand about a floor lower and up to 3.6 m further back. The garage and entrance are in front, with a terrace on top. The back of the ground floor lies in the hillside; where it lies deep, the garden is reached from upstairs. Homes in a row there are wide enough for a garage each.
  - Flats in sections: the strip of grass beside the way into the garage is level now, with one or two parking spaces.
  - Flats, offices and hotels that look onto the roof of their wing have a terrace there, and no balconies collide in the corner.
  - Look at: homes and flats on steep streets, and wings from behind.

- [ ] T98 Buildings flicker between coarse and detailed while the view moves (Esther, 2026-12-28). Blocks near the limit of 200 m switched back and forth, and a block where something was built showed its coarse version for a moment. Details now stay up to 260 m, and the old block stays until the new one is complete.
  - Look at: panning and zooming close to the ground while time runs.

- [ ] T99 Long wings step down (Esther, `inbox/2026-12-28-165439-…`). Pictures: `inbox/T99-*.png`.
  - Wings of flats, offices and hotels longer than 20 m consist of stretches of about 14 m, each a floor or more lower than the one before, with a terrace on its roof. The end keeps two floors, or one behind low buildings.
  - Where the ground falls to the back, the wing follows it down with whole floors instead of standing on a high foundation.
  - Terraces on wings have doors down to their floor. Before, the low wall around the roof hid the lower half of them, and glass offices had none.
  - Look at: deep plots on the outskirts, from behind.

## Next

1. T96: room for lorries beside factories (small).
2. T84, step 3b: realistic schools, hospitals and other public buildings.
3. T52: autosave.
4. T11: the rest of the budget day.
5. T71: larger and cleaner facilities sooner, and more to decide early.
6. T93: homes above shops, with T95: no huge gardens behind offices, and T97: hotels in buildings of their own.

T92 (trees) fits in whenever a small graphics task does.

## Buildings and looks (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2 is done, confirmed by Esther on 2026-12-28.
  - Step 3: patterns for the rest, in parts that can be tested one by one. Until then they stay plain.
    - 3a, offices, research, shops and hotels, is done: Esther recognises offices and shops, and stepped blocks convince (2026-12-28). Hotels are drawn but hardly ever appear, see T97.
    - 3b: schools, universities, hospitals, police, fire stations, courts and prisons.
    - 3c: plants for power, water, waste and sewage, bus depots, parks and landmarks.
- [ ] T96 Lorries must get through beside a factory (`inbox/2026-12-28-162304-…`, city 1, year 87). When the docks are at the back, the strip of asphalt along the hall can be far too narrow. Leave at least 4.5 m on that side by moving the hall over or making it narrower; where that is impossible, put the docks at the street.
- [ ] T92 Trees of one kind. In the woods and on open land they are smooth balls and cones up to 25 m high, in gardens leafy ones of about 6 m (`inbox/2026-12-28-144407-…`). Esther prefers the garden trees, but wants to keep the trees that are typical of each climate zone. Draw the wild ones with leaves in the same way, one shape per typical tree (broad crowns, firs, cypresses, palms), at sizes that go with the houses, and let gardens use some of them. Watch the speed: there are many more of them, so from afar they stay simple, in the same colours and outlines. Some also stand in the street (`inbox/2026-12-28-145255-…`).
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. The scripts that made the pictures for T84 are a start.
- [ ] T9 Visual clues in the city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. After T84, step 2, because the clues sit on the new walls and roofs.
- [ ] T24 Several buildings on one plot. Changes the economy.

## Safe running cities

- [ ] T52 Autosave of the running city in the browser, one city. A reload no longer ends it, and neither does a merge that leaves the saved state readable. If a merge does change it, say so and offer a new city instead of loading nonsense.
- [ ] T3 Replay a report: bring a city to the reported month and camera. It has to run in the browser: replays there are exact, but Node rounds exp, sin and the like differently and ends up with another city. A browser update can do the same to old reports, so compare the fingerprint and say so. With T52, a report could carry the saved city instead. A start: `inbox/tools/rec.mjs` replays a report in the browser's worker and keeps what it sent, `play.mjs` shows it again within seconds; all nine reports of 2026-12-28 came out exactly.

## Budget and ministers

Done when: the same land, played twice for 50 years with different priorities, gives two clearly different cities, no budget was a formality, and the cause of every surprise can be found. Reasons and findings: https://claude.ai/artifact/TaXTCmLreU1hDmwjENyZMW

Decided on 2026-12-24:
- The game stops every New Year with a prepared budget that one click accepts. In between only an alarm stops it.
- A city that cannot pay cuts services; the game goes on.
- Banks have capital of their own and borrow the rest outside at the world's interest rate. They lend only if they expect loan and interest back. Bad loans eat their capital, and they lend less to everybody.
- Crises are rare but dangerous, about one a decade. A city with a reserve gets through.
- One running city is saved automatically.

- [ ] T11 The rest of the budget day. The page, the projects, 5% for urgent matters and an amount for each department are done and liked. In steps:
  1. Ministers spend their amount by themselves, renewals included, and cut service when it runs out.
  2. The pace: a year lasts 3 seconds at 4 months a second, too short between two budgets.
  3. An automatic mayor for `verify` goes through the same budget.
  4. Bars in the departments table, which Esther misses since its lines open in place (T5).
- [ ] T71 Larger and cleaner facilities sooner, and more to decide in the first ten years (with the former T38 and T50). Esther finds the first growth slow because upgrades come late. Cities stay dirty because at first they can only afford the cheapest class: in a test city after 40 years its own plants caused 67% of all fumes, factories 6% (measured before T31). Left alone, three test cities approved at most one project a year in years 6 to 10. Against it: in years 7 to 15 there is hardly any money, so either loans become normal for upgrades that pay for themselves, or something else has to wait. Measure first, on today's version, when upgrades are proposed and when they would pay.
- [ ] T6 Forecasts: demand per department, cost and return of each proposal, and the city's finances.
- [ ] T75 The bill for neglect. After years of too little staff, Esther set a city of 500,000 back to 100%. The worst service came only then: it borrowed 6 billion for worn-out facilities, and the interest almost broke it. That this is dear is right, but the budget should show it coming: what the backlog of renewals would cost by now, next to what a cut saves. Check whether everything is renewed at once, so that works close many facilities in the same years. Repairs work better since T85, so measure again first. With T6.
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

The street pattern stays as it is (Esther, 2026-12-28). Widening works: of 348 jammed streets, 27 were still jammed a year later and 43 after five years. But they then carry about 65% more cars, and jams appear elsewhere, mostly in the centre and in new industrial zones. Most time in jams is lost by people driving to work, only 1 to 6% by lorries. Shopping trips are not counted.

- [ ] T87 The transport minister looks ahead: widen streets before new homes, offices and industry fill them, not only for public buildings (T85), and propose a missing stretch of a main street where through traffic jams the centre (the former T17). Private buildings one by one hardly ever overload a street; many together do. Count through traffic apart from traffic that starts or ends in a place, and show the player where it comes from and goes to (the former T19).
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.
- [ ] T93 Homes above shops. Esther finds none, not even in the centre along busy streets (`inbox/2026-12-28-145255-…`), and there are none: a developer builds either homes or business premises. After 25 years a test city has 725 buildings with homes only, 277 with work only and none with both. Let a developer put business premises on the ground floor of flats where they earn more than homes there, as on a busy street. Then shops, restaurants, childcare and small offices can move in. The drawing already knows flats above a shop. Changes the economy; does part of T83, step 2.
- [ ] T95 Offices, research and shops need no huge garden (`inbox/2026-12-28-161925-…`, city 1, year 74). When a developer has merged plots through to the other street and the building needs only the front, they split the land and sell the part facing the other street, where someone else can build. Changes the economy; fits with T93, because both change what developers do with a plot.
- [ ] T97 Hotels one can find. Esther saw none in a city with 1,800 hotel nights a month. A hotel in the simulation has at most 12 employees and 360 m², and rents one unit among workshops, shops and offices. The city draws a hotel only where at least a third of the firms in a building are hotels. In three test cities after 30 years, 3 of 20 buildings with hotels would show one. Let a hotel take a whole building, or build one, and grow with its guests. Changes the economy; fits with T93 and T95.
- [ ] T83, step 2: fewer homes along main streets, where 50 to 60% of residents live and noise spoils the surroundings. Shops and offices bid more for plots there, the streets stay. Low priority.
- [ ] T86 Main streets of a city that run side by side for some hundred metres, less than 40 m apart, as in cities 9 and 11 at the usual settings. Overland roads no longer do (T85). Low priority.

## Later

- [ ] T76 Other connections to the outside world, as Esther suggests: rail (the former T34), highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. Rail is good for exports and tourism, but little help against jams.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
