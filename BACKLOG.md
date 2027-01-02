# Backlog

Milestone 1, Trustworthy, is reached (Esther, 2026-12-28): cities on all kinds of land survive up to 100 years, by now twelve in `npm run verify full`, and changes can be checked. Now milestone 2, Playable. Topics are in priority order, and so are the tasks within them.

## Decisions

None open. Those made are in `DECISIONS.md`.

## Ready to test

- [ ] T84, step 3c, with the placement rules of T63: power, water, waste and sewage plants, bus depots and landmarks look like what they are, so their letter signs are gone. In the separate branch `utility-plants`, not merged.
  - Each of the twelve plants has a shape of its own: water tower, filter basins, cooling tower and coal heap, gas turbines, panels and batteries, landfill, incinerator, settling ponds, digesters. So have all eight landmarks. Buildings stand on level ground of their own, the land between them keeps its slope.
  - Places: water near a river or lake, in clean air, about 600 m from dirty plants and not below a sewage outfall. Sewage at a river, low, below every intake. Coal and gas near cooling water, coal and waste near a main street, a landfill 200 m from water, the heating plant near homes. All of this counts in the choice, nothing is forbidden. A pipe to far water costs extra, and the proposal says how long it is.
  - At the founding, sewage went into the river above the water intake in two of four test lands; now in none of six.
  - Sizes: well 0.25 ha, waterworks 1 and 2 ha; coal 4, gas 2, solar 6 ha; ponds 5, sewage works 1.6, biological 2.5 ha; waste as before (5, 2, 3). Existing plants keep their plot. The lake waterworks is now the large waterworks.
  - Solar: 6 ha of panels are far too few for a city. The plant is mostly batteries, for what the roofs of the city collect.
  - A desert without any river: the city has its well anyway and grew to 15,000 people in 12 years.
  - Cities saved before open again; their plants get the new look where they stand.
  - Fumes: a first version drew dirty plants to the river and the main streets in the city, and the air got 10% worse. Now whoever lives within 1 km counts against a place. A few plants still stand closer in than before: 30% are not in the outskirts after 25 years, 15% before.
  - Measured over twelve starts and 25 years: people −2%, wellbeing −0.01 and fumes +5%, all within chance. All twelve test cities pass 100 years, with 2% fewer people in sum and a wellbeing of 0.60 instead of 0.62 on average; one run each, so this may be chance.
  - Look at: `npm run buildings`, the last three rows; a new city with a river, where its plants stand. Pictures: `inbox/T84-3c-…`.
- [ ] T124: no gaps between plots, and nobody has to take the whole rest of a block. Seven reports of 2027-01-01, city 29, `inbox/2027-01-01-…`; T123 works in principle, its streets now look credible (Esther).
  - Gaps (month 649): every four years each owner buys the land up to the next plots, where it is too narrow for a plot of its own. Between two rows of plots each takes half of up to 60 m. Nobody takes land that would give their plot a strip narrower than 6 m, a deep step or more than six corners, so small scraps can remain.
  - The last buyer (months 1290, 1464): took everything nobody else wanted, in one case 7,360 m² with 35 corners. Now only the land behind their front, at most 55 m deep. Neighbours take the rest in time. Plots already sold in saved cities keep their shape, and so do their buildings.
  - Joined plots may no longer wrap around a neighbour.
  - Lane across a side street (month 981): the lane was there first. Now a new side street cuts it, and what nobody needs is given up. Saved cities are put right within two years. The narrow house had no street because a neighbour owned a strip half a metre wide in front of it; such strips are no longer made.
  - A lane up to 32 m long that serves one plot only becomes part of that plot, if its shape allows. Did not happen in the test runs so far.
  - Hotel (month 888): it stood at a side street that is a dead end, which looks like a lane. Hotels now need a street that leads on. Shops and restaurants may still be at a dead end.
  - Courtyard building (month 1290): could not be replayed exactly. A side street there instead of a lane was not built as a rule of its own; less deep plots leave more room for one.
  - Town hall (month 290): wings are attached, and the building keeps behind the building line.
  - Lane through the park (month 319): paving of bent lanes covered land beside them.
  - Measured in three new cities after 18 years: private plots with more than eight corners 34 before and 13 now on average, hollow plots 22 and 13, places narrower than 6 m 46 and 37. No overlaps.
  - Twelve cities after 60 years: population, wellbeing, commute and debt as before, within chance (61,000 people instead of 59,000). All long checks passed; the twelve cities there are 3% larger in sum.
  - Look at: gaps in a city older than four years; the last plots in a block; the town hall.
- [ ] T123: streets and lanes are laid only where they open land, and given up where nobody needs them.
  - Planning (Esther, 2026-12-31): new side streets and lanes should give as much land as possible that can be sold in pieces large enough to build on. At the founding, 30 of 127 side streets in cities 1 and 29 served no plot that had no other street, and about half of the lanes. A new side street now has to open at least 700 m² in one piece beside it, or be three times as short as the way there is. The founding offers the same amount of land with 37% fewer side streets, and 6 of them serve nobody alone.
  - Not done: larger pieces where factories may stand. At 2,500 m² only 17 side streets were left, and cities without side streets grew less before (T120, second findings). Halls join plots and reach back into open land instead.
  - Cleanup: every two years the city looks at each side street and lane. It gives one up if every plot there has another street, no building faces it, no land is left to sell there, at most 60 cars a day use it, and the way round is no longer than 500 m. The plots along one side reach over it, with their own sides drawn on, and pay for the land; parks get it for nothing. Buildings stay where they are.
  - It stays if the neighbours could only take it with a step in their plot, or if a public building other than a park would have to take it. A footpath instead of the street (Esther's first idea) was not needed so far.
  - Measured in cities 10 to 40 years old, founded before this: 2 to 5 streets and 1 to 5 lanes given up in two years. No overlaps, no plot without a street.
  - Cities saved before 2026-12-31 open again: they were refused since T120 step 3, because the check compared the plots at the founding. Now it compares the land only.
  - A loaded city could take a slightly different course than the one saved, as it still took some plots for courtyards that were none. No longer.
  - Measured over twelve starts and 60 years: 4% fewer people, within chance (0.9 standard errors). All twelve test cities pass 100 years, with 3% more people on average. A first version crashed in one of the starts after 38 years, because an empty plot stayed linked to a street given up; now a street stays unless every plot there can use another one.
  - Look at: whether new cities have enough side streets; whether blocks are still too deep anywhere; gardens where a street was.
- [ ] T120, step 3: owners sell land their building does not need. Seems to work, rare but it happens; Esther goes on testing (2026-12-31).
  - Whoever has just bought a building may sell land beside or behind it: as a plot of its own, to a neighbour, or back to the city. The building stays where it is, at least 3 m from the new border.
  - That alone was rare, 2 of 525 sales. So whoever wants to build next door may now buy just the spare part, instead of the neighbour's whole plot with the house on it.
  - Measured in cities 29 and 1: 7 and 13 plots split in 20 years; it was 10 and 16 before nobody wanted L-shaped plots any more. No building moves or stands outside its plot, and no plots overlap.
  - Measured with the fifth to seventh findings below: no difference beyond chance over twelve starts and 60 years (people +6%, 1.2 standard errors). All twelve test cities pass 100 years, with 4% fewer people on average. The weakest one, which starts with 5000 people, reaches 27,000 instead of 49,000 and loses 30% of its people at its worst, 18% before.
  - Look at: hedges that move while the house stays; whether it happens often enough.
- [ ] T120, step 2: the running city divides its blocks by the plot rules. Much better, some fine-tuning may follow (Esther, 2026-12-31).
  - Buyers cut their plot from what is left of the block, the last one takes what nobody else could use and pays for it, and dead-end lanes open the land inside. Hedges and gardens follow the new outlines. Whoever wants to build larger may now also buy the plot behind.
  - Cities saved before this cannot be opened any more.
  - A lane costs the city nothing so far, and traffic is counted on the street it leaves.
  - Measured over twelve starts: 17% fewer people after 30 years (5.9 standard errors), 13% after 45, 10% after 60 (2.2 standard errors); wellbeing equal or better, shorter ways to work, less debt. There are about 30% fewer, larger plots at the start, so fewer owners build at a time, and the city lays fewer new streets. Founding a city takes about 10 s instead of 6 s.
  - First finding (Esther, 2026-12-30, `inbox/T120-ponds-along-road.png`, `T120-landfill-along-road.png`): settling ponds, landfill and coal plant stood in a row along the street. The founders had filled every plot with houses first and then cleared a row of them, half a hectare instead of three to five. Now power plants, waste and sewage get one large plot behind those at the street, with a drive nine metres wide. Existing works stay where they are until they are replaced. Not yet for prisons. Twelve starts: no fewer people after 60 years.
  - Second findings (Esther, 2026-12-31, `inbox/T120-not-facing-street.png`). The shapes of the plots are fine.
    - Behind other plots, reached by a lane only: homes, offices, workshops, building firms, small factories, water, power, waste, sewage and bus depots. Not shops, restaurants, doctors, hotels, large factories, or public buildings and parks. Whoever is there already may stay.
    - A building faces a main street before a side street, and that before a lane. Before, 29 of 749 in one test city faced another street than their plot belonged to, so their distance to the street was wrong too.
    - Side streets had nearly disappeared: 8 to 10 km after 60 years instead of 26 to 32. Blocks were sold through at once and counted as land that needs no street. Now founders divide large blocks, only strips along the streets are sold while a side street still fits through, planners keep its way free, and the city pays for the strip it takes, not for whole plots. Lanes come only where no side street fits.
    - The strips kept for side streets belong to the city (Esther, 2026-12-31): nobody can buy them, and they show as red strips in the Analysis map. If the city needs the place for a large facility, that land costs nothing and the side street is given up; it sells the rest of the strip, also where no side street fits any more.
    - No plot reaches into water any more, and none overlaps another.
  - Third finding (Esther, 2026-12-31, city 29, year 250, `inbox/2026-12-31-093551-…`): the land inside blocks was never developed, and every plot had the usual depth, so no large factory was built.
    - Inside blocks: that city ran without the side streets above. In cities 29 and 1, a quarter of the land within 600 m of the centre still belonged to nobody after 45 years; now it is 5 to 6%.
    - Depth: until T120, whoever planned a hall could buy open land up to 115 m back from the street. Step 2 lost that, and sold only strips 36 m deep. Halls can reach back again, and about a third of all buyers go further back than the usual depth where there is open land behind. Large halls after 40 years: 22 and 10; before T120 29 and 12, with step 2 only 2 and 2.
    - Measured with both findings: over twelve starts 15% more people after 60 years (4.4 standard errors), wellbeing equal by then (lower after 30 years, 1.8 standard errors), ways to work 4% longer. After 100 years the twelve test cities have 15% more people on average.
    - The city could lay out a large plot on top of one it had built on, where their sides lay exactly on each other. No longer.
  - Fourth finding (Esther, 2026-12-31, city 29, year 19, `inbox/2026-12-31-124249-…`), reproduced exactly: a block of flats with a restaurant on the ground floor stood in a courtyard, its access looked broken, and it stood right at the border.
    - Its plot reached the street with a strip ten metres wide, so it counted as standing at the street. Now a building that begins more than 12 m behind the front of its plot counts as behind others, with the same rules as at a lane. Homes, offices and bus depots there are fine, restaurants, doctors and parks are not (Esther, 2026-12-31).
    - Such a strip is now an asphalt drive like the lanes, from the street to the building.
    - Every wall stands at least 3 m from the land of a neighbour, also in public buildings. Roof edges reach out further, and garages and sheds may be nearer. A plot too small for that stays empty until a neighbour buys it: 7 of 684 after 18 years.
    - Measured: no difference beyond chance over twelve starts and 60 years (people −5%, 1.0 standard error). After 100 years the twelve test cities have 3% fewer people on average.
    - Shops already in courtyards of saved cities stay until they close. Buildings there move away from the border at once.
  - Fifth finding (Esther, 2026-12-31, city 29, year 27, `inbox/2026-12-31-143533-…`), reproduced exactly: the drive to a courtyard ran through the neighbour's garden, and the building there still stood right on the border.
    - The drive left the street at a right angle, but the strip of land to the courtyard was oblique. Now it follows the strip.
    - The building stood 3.25 m from the border, which looks like nothing beside a block 120 m long. Behind others, private buildings now keep up to 6 m. Elsewhere, 20 to 25 of about 620 buildings stood only 2.4 m away at their front; no longer.
  - Sixth finding (Esther, 2026-12-31, city 29, year 94, `inbox/2026-12-31-145601-…`): plots reach back at varying depths and have more than four corners. Most steps came from joining neighbours of unequal depth. Now all buyers of a strip go equally far back, joined plots are filled up from open land or not joined, and scraps no longer make an L. Clear steps after 45 years: 15.5% of the private plots before, 7.5% now. Existing plots in saved cities keep their shape.
  - Seventh finding (Esther, 2026-12-31): strips kept for side streets reached across the street they start from and cut notches into the plots opposite. They began 12 m behind the middle of the street; now they begin at the middle. Plots with a notch towards the street after ten years in three cities: 7% before, about 1% now. Notches in saved cities stay.
  - Found by the long checks (2026-12-31): one test city's land price rose to 107 million after 75 years and the city got trillions. Plots taken off the map for a planned side street could still be given scraps of land, so they grew from nothing and their price was divided by almost nothing. The bug came with the side streets, so cities saved since then may have it. Now plots taken off the map get nothing.
  - Look at: side streets in a new city and as it grows; large halls at the outskirts; what stands at lanes, and which way it faces; the shapes of plots as the city grows; lanes; very large gardens or yards where one owner took the rest of a block; whether growth feels too slow.

## Next

1. T120: plots cut from the block as they are bought. Replaces the jagged outlines of T100, which works in principle and is closed (Esther, 2026-12-30). All three steps are done and wait for a test.
2. T123: side streets hardly anybody uses give way. Works in principle (Esther, 2027-01-01); the awkward plots it left are T124.
3. T122: fewer, larger parks that serve more people.
4. T113: realistic streets and a basic traffic simulation that works for cities up to 200,000 people. First the plot fixes (T124), then this (Esther, 2027-01-01). In the separate branch `streets`.

T92 (trees) fits in whenever a small graphics task does.

## Buildings and looks (graphics only)

- [ ] T84 Realistic buildings in the city. Step 1 is done: a pattern book (`buildings.html`) with a home, flats above a shop and a factory that adapt to plot, slope, street, sun and floors.
  - Step 2 is done, confirmed by Esther on 2026-12-28.
  - Step 3: patterns for the rest, in parts that can be tested one by one. Until then they stay plain.
    - 3a, offices, research, shops and hotels, is done: Esther recognises offices and shops, and stepped blocks convince (2026-12-28). Hotels are recognisable too (Esther, 2026-12-30).
    - 3b, schools, universities, hospitals, police, fire stations, courts and prisons, is done: Esther finds them quite recognisable (2026-12-29).
    - 3c: plants for power, water, waste and sewage, bus depots and landmarks are ready to test in the branch `utility-plants`; parks are done with T108.
- [ ] T92 Trees of one kind. In the woods and on open land they are smooth balls and cones up to 25 m high, in gardens leafy ones of about 6 m (`inbox/2026-12-28-144407-…`). Esther prefers the garden trees, but wants to keep the trees that are typical of each climate zone. Draw the wild ones with leaves in the same way, one shape per typical tree (broad crowns, firs, cypresses, palms), at sizes that go with the houses, and let gardens use some of them. Watch the speed: there are many more of them, so from afar they stay simple, in the same colours and outlines. Some also stand in the street (`inbox/2026-12-28-145255-…`).
- [ ] T4 `npm run shots`: pictures of fixed scenes (lands, seasons, near and far, map layers) in a headless browser, before and after side by side. The scripts that made the pictures for T84 are a start.
- [ ] T9 Visual clues in the city: decay, vacancy, wealth, jams, missing services. Start with two or three pictures to choose from. The clues sit on the realistic walls and roofs of T84, which are there now.
- [ ] T24 Several buildings on one plot. Changes the economy.
- [ ] T121 Buildings at corners (Esther, 2026-12-30, city 29, year 139, `inbox/2026-12-30-140014-…`). They may cover more of their plot, and their wings follow the angle between the two streets. Needs patterns that adapt more. The larger share changes the economy. After T120.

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
- [ ] T122 Too many larger parks by now (Esther, 2026-12-30, city 29, year 192, `inbox/2026-12-30-151355-…`, after T115). A park should serve more people and reach further. Later, streets with trees and benches and walks along rivers could count as parks too; with T113. Changes the economy.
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

- [ ] T120 Plots cut from the block as they are bought (Esther, 2026-12-30, `inbox/T120-plots-proposal.png`, `inbox/2026-12-30-165215-…`). Until step 2, plots were cut along a street in advance, and since T100 owners filled the gaps with rays, which left jagged hedges like fingers. Esther's rules:
  - Whoever comes first decides the width and depth of their plot.
  - If that leaves too little for another plot with a house, they have to buy all the land to the next street, behind and at the sides. That rest of the block is part of the price of the plot.
  - Those who come later buy a piece of what is left in the block.
  - Where a building is sold with its plot, the owners may split it and sell parts to neighbours or back to the city.
  - Every plot and all land left over faces a street. Where land inside the block belongs to nobody, room for a dead-end access lane is spared to reach it: as wide as a side street before it is first widened (10 m), never widened, without pavements.
  - Outlines as simple as possible, right angles preferred.
  - Refined after the first test page (Esther, 2026-12-30, `inbox/T120-plots-feedback.png`): buyers prefer four corners, all between 75° and 105°, that meet existing corners or edges. They have to buy land that would otherwise leave a corner below 30° or a neck narrower than 10 m in what remains, up to the next plot.
  - Access lanes follow the edges of existing plots. Whoever does not buy the whole courtyard leaves room for the lane to go on to the rest.
  - Refined again (Esther, 2026-12-30, `inbox/T120-orphan-triangle.png`, `T120-neck.png`, `T120-lane-end.png`): land that would touch the rest only in a point goes with the plot; what remains is nowhere narrower than 20 m, except room kept for a lane; a lane ends where the last other lane leaves it, and a neighbour buys the stub.
  - Step 1 is done, Esther finds the shapes much better (2026-12-30): only drawn, on a test page (`plots.html`), blocks from real cities divided by these rules, for Esther to judge. Step 2, in the simulation instead of the rows of plots and the rays, waits for a test (2026-12-30), and so does step 3, splitting and selling parts (2026-12-31).
  - Still open: whoever cannot pay for the whole rest of a block should choose another size or place.
- [ ] T123 Side streets with no or hardly any traffic are given up (Esther, 2026-12-30, city 29, year 137, `inbox/2026-12-30-172322-…`: a dead end runs into the middle of a park). The park grows, or neighbours buy the land; if nobody wants it, it becomes a footpath to the park. No plot may lose its only street. With T120. Extended to access lanes and to the planning of new streets (Esther, 2026-12-31). Waits for a test.
- [ ] T107 Roads to other towns take credible routes (Esther, `inbox/2026-12-29-132403-…`, city 1, year 209). The road leaving in the south-east follows the coast, turns north through a side valley past three lakes and ends in a tunnel, though the land looks flat enough for a direct way along the coast or past the first lake. Find out where it is meant to lead, and what makes the direct way dearer. Saved cities keep the roads they have, or can no longer be opened: check first.
- [ ] T113 Realistic streets and traffic (Esther, 2026-12-29). A direction for now, to be split into tasks that can be tested one by one. A first order:
  - Streets drawn with lanes, pavements and pedestrian crossings, at widths that match the lanes the simulation counts. The building line keeps the room for them. Before it is widened, a main street leaves a narrow green gap to the front gardens (Esther, 2026-12-30): the street should reach the gardens at any width.
  - Public buildings keep their distance from their own street only, not from a second street at a corner (left over from T112).
  - Junctions: roundabouts, traffic signals, right of way. First drawn, then with an effect on how many cars get through.
  - Cars, lorries and buses that follow lanes and wait at junctions, so that jams can be seen where the simulation has them. Watch the speed in large cities.
  - Trips other than to work: shopping, school, leisure, and buses for them as well. Today buses only carry commuters, and shopping trips are not counted. Changes the economy.
  - Aim (Esther, 2027-01-01): basic traffic that works for cities up to 200,000 people. Highways (T125), trams and metro (T126) are not part of it.
  - Junctions (Esther, 2027-01-01), a starting point to improve on: right before left where side streets meet; the main street first where a side street that was never widened meets it, turning right only if there are several lanes each way; a roundabout where a widened side street meets a main street with up to two lanes each way; signals with more lanes.
  - Cycling is the third way to get around beside cars and walking (Esther, 2027-01-01). Main streets keep their cycle lanes when they are widened, at the expense of car lanes, so that cycling stays an option as traffic grows.
  - Smarter signals and buses should relieve traffic (Esther, 2027-01-01).
  - Roundabouts cut a piece off the corner plots (Esther, 2027-01-01).
  - Belongs together with T87 (looking ahead, through traffic) and T107 (credible roads to other towns).
- [ ] T125 Highways without junctions, with lanes of their own to get on and off, wider than main streets and planned as such from the start (Esther, 2027-01-01). For very large cities. Not to be built before there is a clear concept of how they are planned. Highways to other towns: T76.
- [ ] T126 Trams and metro for very large cities, where cars and buses are no longer enough (Esther, 2027-01-01). After T113.
- [ ] T87 The transport minister looks ahead: widen streets before new homes, offices and industry fill them, not only for public buildings (T85), and propose a missing stretch of a main street where through traffic jams the centre (the former T17). Private buildings one by one hardly ever overload a street; many together do. Count through traffic apart from traffic that starts or ends in a place, and show the player where it comes from and goes to (the former T19).
- [ ] T43 Buses beyond the way to work: shopping, school and visits. Today only commuters ride. Esther's test of T33: at 173,000 people 8 to 13% ride to work, but a city left to itself took about 150 years to build its first lines. More kinds of trips should make them worthwhile earlier.
- [ ] T83, step 2: fewer homes along main streets, where 50 to 60% of residents live and noise spoils the surroundings. Shops and offices bid more for plots there, the streets stay. Low priority.
- [ ] T86 Main streets of a city that run side by side for some hundred metres, less than 40 m apart, as in cities 9 and 11 at the usual settings. Overland roads no longer do (T85). Low priority.

## Later

- [ ] T76 Other connections to the outside world, as Esther suggests: rail (the former T34), highway, airport and harbour. Today everything leaves by road. Not every land allows each of them: a harbour needs a coast or a large river, an airport much flat land and distance from homes because of its noise, rail gentle slopes or expensive tunnels, a highway room for wide curves. So the land shapes which economy suits a city. To explore first: what each carries (freight, commuters, visitors), what it costs, when a city is large enough, what it does to its neighbours, and how to say why one is not possible here. Rail is good for exports and tourism, but little help against jams.
- [ ] T118 The late city that has bought every tile (Esther, 2026-12-30, after T95). A mountainous city of over 500,000 people used the land freed by T95 for dense buildings, and all its industry gave way to homes and shops: no jobs left in export firms, no unemployment, plenty of money, services at 99%. Esther sees it as the end of a playable city, where little is left to do, and the economy becomes less credible. To weigh: what such a city lives on (offices already sell to the outside world), whether zoning should keep land for industry, and what goals are left. Belongs with T13 and T46.
- [ ] T46 The economics of technology: what imported and local know-how cost and bring, what research firms sell and to whom, and what a city gains from its own university. Esther wants this apart from the schools (T45).
- [ ] T13 A richer economy, starting with where food comes from: farming that depends on land and weather.
- [ ] T80, step 3: streets of their own inside a site, private campuses and shopping centres, schools that grow upwards instead of outwards, new prices for new sizes, factories of 10,000 m².
