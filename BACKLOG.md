# Backlog

Milestone 1, Trustworthy, is reached (Esther, 2026-12-28): ten cities on all kinds of land survive up to 100 years, and changes can be checked. Now milestone 2, Playable. Topics are in priority order, and so are the tasks within them.

## Decisions

None open.

## Ready to test

- [ ] T85 How a city uses its land and money. Follow-up of T80, T81 and T83, which Esther confirmed after several cities: the patterns that emerge are convincing for grown European cities and stay as they are.
  - Merged already: streets at the far end of a new bridge; savings pay for worn parks, schools and courts and for small buildings; repairs work however long something was neglected; schools, hospitals and courts among homes; no trees in rivers.
  - The city buys land sooner if it soon pays for itself. It prefers gaps between what it owns and saves for them for up to four years, instead of growing in long arms where land is cheap.
  - A public building comes with the wider streets it needs, as far as the next main street: part of its price, named in the proposal and marked on the map. Before, a hospital with 1,350 staff in a side street blocked its own way in, and a city of 62,000 lost a quarter of its people.
  - Private investors build only as large as the streets to the next main street allow. Rarely matters: 95% of large private buildings stand on main streets anyway.
  - Overland roads that run side by side become one, and fork later.
  - Look at, in a new city: whether it grows without gaps and arms; whether it buys land soon enough; whether streets around new hospitals and schools flow; whether roads fork where you expect it.
- [ ] T88 Hilly city 1 grows again. Esther found the cause: with the new land there was no bridge near the centre, only one in the industrial area.
  - A town by a river starts with a bridge near its centre.
  - A bridge counts by how much shorter it makes the way to free land. Before, the far bank was worth nothing once any other bridge reached it, however long the detour.
  - Without claims: a minister's proposal no longer keeps others from building on its site. The city buys the land for what it saves up for as soon as it can, and only bought land is kept free. A large site is set aside for an open proposal for half a year at most, unless it is urgent.
  - Proposals left for the next budget are worked out anew before it, with today's figures, prices and sites. Before, they kept the figures of the day they were made.
  - A bug of T85: for a large public building the city sometimes widened the wrong street, and the way to a new hospital jammed until its city lost a quarter of its people. Now it widens the way drivers take.
  - Confirmed by Esther: hilly city 1 now grows as expected. It is still slow at first, which is fine.
  - Still to look at: whether the figures in proposals fit the city; whether a project you save for gets its land in time ("The land is bought" in the list).
- [ ] T89 Fewer, larger courts and prisons. A first court has room for ten years of growth. Later the city extends it up to four times before it builds another one, and that is never a small one. Left to itself, a city that saves in vain for five years still settles for a small one. Look at: how many courts a city has after 50 and 100 years, and whether the first one comes too late.

- [ ] T84, step 2: realistic homes, flats and factories in the city. Pictures: `inbox/T84-city.png`, `T84-near.png`, `T84-use.png`.
  - Homes up to two floors are houses with gardens, higher ones are blocks of flats, with a shop below where there is one. Workshops and factories up to two floors get halls and yards. Shops, offices, hotels and public buildings stay plain, in the colour of stone, until step 3.
  - Use is a layer like the others under Analysis. "None", or a click on "Showing Use ×", brings the normal view back.
  - Shadows up to 900 m from the camera, details up to 200 m. You can zoom in much closer than before.
  - T90 is fixed with it: trees no longer stand inside buildings. A building site could also be drawn where its plot no longer was.
  - The page no longer keeps every mesh it ever drew: after 25 years it takes 218 MB instead of 347.
  - Esther is impressed, and reported nine glitches, fixed on 2026-12-28:
    - Row houses step down a slope, each with its own ground floor and roof.
    - Dormers are closed from below, and shadows start where they should: they were 1.6 m off. Sunlit panes are lit through the openings.
    - The camera stops at walls, slides along them and passes over roofs.
    - Walls that hold back a yard no longer flicker. Stairs have no kerbs across them. No balconies in the hillside.
    - Factories cut into a hillside no longer sink into it when seen from more than 900 m away.
    - Flats: the wing stands opposite the drive, and only as far back as the ground does not bury it. Where a yard would need walls of more than 1.7 m, cars park below the building, behind a gate at the street.
  - Pictures: `inbox/T84-fixed-rows.png`, `T84-fixed-roofs.png`, `T84-fixed-garage.png`.
  - Look at: the same things in a city of yours, and whether it stays smooth in a large city while time runs.

## Next

1. T91: enough land for public buildings.
2. T52: autosave.
3. T11: the rest of the budget day.
4. T71: larger and cleaner facilities sooner, and more to decide early.

## Buildings and looks (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2 is ready to test, see above.
  - Step 3: patterns for offices, shops, hotels, research, schools, hospitals, plants and the other public buildings. Until then they stay plain.
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. The scripts that made the pictures for T84 are a start.
- [ ] T9 Visual clues in the city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. After T84, step 2, because the clues sit on the new walls and roofs.
- [ ] T24 Several buildings on one plot. Changes the economy.

## Public buildings (changes the economy, new baseline)

- [ ] T91 Enough land for public buildings. In Esther's hilly city 1, year 113, a university stands on tiny plots (`inbox/2026-12-28-131758-…`). Large sites are only preferred: if land in the right place is dear or built up, a building shrinks to four, two or even one ordinary plot, whatever its size. The same city proposed a large primary school on 295 m² and a university hospital on 2,151 m². Set a least area for each size of facility, lower where it may be built higher, and look further out rather than going below it.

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
- [ ] T83, step 2: fewer homes along main streets, where 50 to 60% of residents live and noise spoils the surroundings. Shops and offices bid more for plots there, the streets stay. Low priority.
- [ ] T86 Main streets of a city that run side by side for some hundred metres, less than 40 m apart, as in cities 9 and 11 at the usual settings. Overland roads no longer do (T85). Low priority.

## Later

- [ ] T76 Other connections to the outside world, as Esther suggests: rail (the former T34), highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. Rail is good for exports and tourism, but little help against jams.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
