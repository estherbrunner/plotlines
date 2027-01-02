# Decisions

The main decisions, collected from the Git history and from talks up to 2026-12-30. Open tasks are in `BACKLOG.md`, the goals in `VISION.md`.

- **Replaced** marks what was built and later given up. It stands with the decision that took its place.
- "Inferred" marks a reason nobody wrote down at the time. Correct it if you remember better.
- "None recorded" means that no alternative is known, not that there was none.
- Sources are commits, tasks (T) and early questions (D). Closed tasks are in the history of `BACKLOG.md`: `git log -S'T100' -- BACKLOG.md`. "Talk" means that there is no commit for it.

When and how to add or change an entry: see Decisions in `WORKFLOW.md`.

## Game and role

### The player is the mayor, not the planner

- **Date:** 2026-12-21, refined 2026-12-24
- **Decision:** The player sets rules, taxes and the budget and approves projects. Ministers propose streets, public buildings and parks. Everything private is decided by simulated people, owners and firms. The mayor is a benevolent dictator without elections.
- **Reason:** The city has to emerge, and the player still has to matter (goals 1 and 2 in `VISION.md`).
- **Rejected:** Drawing streets and junctions as in Cities: Skylines; zoning by hand as in SimCity.
- **Source:** Talk; `f1e36a0`

### Nine departments, never more

- **Date:** 2026-12-24
- **Decision:** All proposals, rules and money belong to one of nine ministers.
- **Reason:** Inferred: a fixed number keeps the budget readable however large the city gets.
- **Rejected:** None recorded.
- **Source:** `f931269`

### No game over

- **Date:** 2026-12-24
- **Decision:** A city that cannot pay cuts its services, and the game goes on.
- **Reason:** Inferred: failing slowly and seeing why teaches more than an end screen.
- **Rejected:** Ending the game when the money runs out.
- **Source:** Talk; `845e7b4`

### Crises are rare but dangerous

- **Date:** 2026-12-24, not built (T7)
- **Decision:** About one a decade. A city with a reserve gets through, one without faces years of cuts.
- **Reason:** A reserve has to be worth something. Crises come from the model or from causes one can understand, such as exports, interest or weather.
- **Rejected:** Events timed to hit the player.
- **Source:** Talk; `f931269`

### Economy first, graphics later

- **Date:** 2026-12-21
- **Decision:** A market test on a flat map came first, then the economy, then 3D.
- **Reason:** First to be found out: whether so many individual decisions are fast enough and whether the economy is stable.
- **Rejected:** Starting with terrain and 3D.
- **Source:** Talk

## People and economy

### Every person is simulated

- **Date:** 2026-12-21
- **Decision:** Each person, household, home and firm decides for itself. Nothing is lumped together.
- **Reason:** Measured in the market test: 1.7 s for a year with 101,463 people, so speed is no obstacle.
- **Rejected:** Groups of households or buildings that act as one.
- **Source:** Talk; `npm run pace`

### An open city

- **Date:** 2026-12-21
- **Decision:** Land, rents, wages and local prices emerge. Currency, interest and export prices come from outside.
- **Reason:** Shocks from outside, and a reason to produce locally.
- **Rejected:** None recorded.
- **Source:** Talk

### A month is condensed to a week

- **Date:** 2026-12-21
- **Decision:** A year has 84 days.
- **Reason:** Weekday and weekend traffic stay visible while decades go by.
- **Rejected:** None recorded.
- **Source:** Talk

### Dampers against boom and bust

- **Date:** 2026-12-22
- **Decision:** Hiring and dismissing cost money, owners react at different speeds, unemployment support and pensions exist, city services do not shrink in a slump.
- **Reason:** The first cities swung wildly. Unemployment in the worst year fell from 26% to 9%. Some cycles are natural and stay.
- **Rejected:** None recorded.
- **Source:** `201f818`

### Essential services are public, the rest is private

- **Date:** 2026-12-22
- **Decision:** Police, fire, schools, hospitals, water, power, waste and sewage belong to the city. Restaurants, childcare and hotels are private.
- **Reason:** Good services need taxes that people are willing to pay, and that is the trade-off for the player.
- **Rejected:** Private competitors to public services; left for later.
- **Source:** `8545741`

### People resent a tax above 19%

- **Date:** 2026-12-22
- **Decision:** Every point above the rate of other cities hurts more than the last.
- **Reason:** Without it, a tax of 26 to 32% solved every problem.
- **Rejected:** None recorded.
- **Source:** `5f63b5d`

### Nine tastes that children inherit

- **Date:** 2026-12-23
- **Decision:** Each taste comes from one parent with a chance of 60%, and forms freely otherwise.
- **Reason:** A mix of cultures emerges, different in each city.
- **Rejected:** Averaging both parents, which makes everybody alike.
- **Source:** `bdf5d82`

### Households decide whether to own a car

- **Date:** 2026-12-24
- **Decision:** Whoever owns one pays only fuel, charge and time per trip.
- **Reason:** Only 2% of workers drove, because everybody lived near work and a car had to pay off by the commute alone. Afterwards about 30%.
- **Rejected:** Jobs that differ more (2% drive), at most three floors (5%), cars at half price (9%), all three (16%).
- **Source:** `47edaf5`, D7

### Fewer factories with more workers

- **Date:** 2026-12-24
- **Decision:** 30 m² per worker instead of 60, higher fixed costs, 20 jobs at the start.
- **Reason:** A city of 56,000 had 388 factories.
- **Rejected:** Even larger factories: one of two test cities lost half its people within 50 years.
- **Source:** `3ca022d`, T29

### Fumes bother people, not only trees

- **Date:** 2026-12-24, tuned 2026-12-26
- **Decision:** Residents, shops and offices avoid bad air. Later good surroundings were given more weight, trees most of all, and fumes thin out within 180 m instead of 250.
- **Reason:** Factories stood all around the cities, and nobody minded.
- **Rejected:** An industrial zone on one side of the city (again on 2026-12-28, T37).
- **Source:** `3d9002f`, `35c37b1`

### Offices, crime and courts

- **Date:** 2026-12-27
- **Decision:** Office firms serve other firms and clients outside. Crime follows from poverty, unemployment and weak police. Courts need judges, and those need a university.
- **Reason:** Inferred: more kinds of work as the city grows, and visible consequences when the city saves on staff.
- **Rejected:** None recorded.
- **Source:** `c886364`, `1bbd9c9`, `0a94d09`

### Mixed buildings and real hotels

- **Date:** 2026-12-30
- **Decision:** Shops may use the ground floor of flats and offices. Hotels have buildings of their own that grow with their guests.
- **Reason:** Hotels could hardly be found and looked like flats above shops.
- **Rejected:** None recorded.
- **Source:** `3e620a9`, `b717def`

### No hidden limit to the number of people

- **Date:** 2026-12-30
- **Decision:** The tables grow with the city.
- **Reason:** At 919,600 people nobody could move in any more, and a city of that size collapsed.
- **Rejected:** None recorded.
- **Source:** `24dec54`, T119

## Money of the city

### The budget is tight

- **Date:** 2026-12-22
- **Decision:** Public costs follow local wages, facilities wear out, every extension is dearer than the last.
- **Reason:** A constant high surplus left nothing to decide.
- **Rejected:** None recorded.
- **Source:** `8de1569`

### Expectations rise with wealth

- **Date:** 2026-12-23
- **Decision:** Richer people want more staff and room per head.
- **Reason:** There should always be more worth paying for than there is money.
- **Rejected:** None recorded.
- **Source:** `f241074`

### Land has to pay off within 50 years

- **Date:** 2026-12-23
- **Decision:** The city buys a tile if it pays for itself within that time; the player can change it.
- **Reason:** With 25 years, cities stopped growing at about year 120 and piled up reserves.
- **Rejected:** 25 years.
- **Source:** `bdf5d82`

### Banks check before they lend

- **Date:** 2026-12-25
- **Decision:** Loans depend on what the budget leaves over. A failing service gets more.
- **Reason:** Debt above a year's income used to be written off, so outside banks paid for repairs without limit. Worn out and in debt together, a city lost 98% of its people.
- **Rejected:** The overdraft with write-off (**replaced**); repairs capped at a quarter of income; a third of income kept for the most urgent renewal; borrowing for new buildings when the city decides by itself, because well-being fell (**relaxed on 2026-12-29**, see small loans).
- **Source:** `f46b670`, T41, T49

### Banks have capital of their own

- **Date:** 2026-12-24, not built (T53)
- **Decision:** They borrow outside at the world's interest rate, and bad loans eat their capital.
- **Reason:** Credit crunches can emerge.
- **Rejected:** None recorded.
- **Source:** Talk; `845e7b4`

### Departments give way by how much the city needs them

- **Date:** 2026-12-25
- **Decision:** When money is short, parks and landmarks lose most, water and hospitals least.
- **Reason:** Inferred: people leave when essential services fail, and their taxes with them.
- **Rejected:** The same cut for all.
- **Source:** `552d5e9`, T5

### A list of up to three savings goals

- **Date:** 2026-12-25
- **Decision:** One after the other, in an order the player can change.
- **Reason:** Choosing a new goal used to replace the last one.
- **Rejected:** A single goal (**replaced**).
- **Source:** `13b5ef2`, T66

### One prepared budget a year

- **Date:** 2026-12-25
- **Decision:** The city stops every New Year. One click accepts what the ministers prepared.
- **Reason:** Decisions come together and can be weighed against each other.
- **Rejected:** A question for each building as it comes up.
- **Source:** `e9c6908`, T11a

### Urgent matters are paid, not announced

- **Date:** 2026-12-26
- **Decision:** Ministers deal with failing services and jams by themselves, up to 5% of income a year. What costs more waits.
- **Reason:** Inferred: interruptions broke the rhythm of the yearly budget.
- **Rejected:** Stopping the game for an alarm (**replaced**; `VISION.md` still wants one for real crises, T7).
- **Source:** `ffae43c`

### Amounts in money for each department

- **Date:** 2026-12-26, extended 2026-12-29
- **Decision:** The player fixes an amount next to what today's service costs. Ministers spend it by themselves, renewals included.
- **Reason:** Inferred: money can be compared across departments, percentages of staff cannot.
- **Rejected:** None recorded.
- **Source:** `f6ca591`, `cd292cb`, T11

### Too few people in Finance blur the figures

- **Date:** 2026-12-26, built 2026-12-27
- **Decision:** Estimates become ranges that contain the truth, and proposals come later.
- **Reason:** It is meant to make the game harder. What bad planning does must still show in the city.
- **Rejected:** Figures that are secretly wrong.
- **Source:** `ab60cc8`, T72

### Small loans for essential services

- **Date:** 2026-12-29
- **Decision:** Ministers recommend them up to three months of income.
- **Reason:** Inferred: waiting for savings left services behind for years.
- **Rejected:** Borrowing only for renewals (**replaced**).
- **Source:** `398ced2`, T71

### Cash flow and budget are one table

- **Date:** 2026-12-29
- **Decision:** Both use the same lines and controls.
- **Reason:** Inferred: two views of the same money had to be learned twice.
- **Rejected:** Two separate pages (**replaced**).
- **Source:** `7cda64d`, T106

### A town hall for office staff

- **Date:** 2026-12-30, confirmed 2026-12-31
- **Decision:** Finance, Planning and Social security need desks.
- **Reason:** These offices used to be free. Cities are 9% smaller after 100 years, which was accepted as plausible.
- **Rejected:** None recorded.
- **Source:** `3d2d48f`, `19d85e1`, T114

## Land, streets and plots

### One land for the simulation and 3D

- **Date:** 2026-12-23
- **Decision:** The simulation reads the terrain: slopes, bridges and tunnels cost money, and a view is worth something.
- **Reason:** The land shapes the city (goal 5).
- **Rejected:** Ferries (built and removed the same day).
- **Source:** `8c47e34`, `8639980`, `d74c4dd`

### Streets follow the land

- **Date:** 2026-12-23
- **Decision:** At most 10% incline, steady between junctions, built as the city needs them.
- **Reason:** On rugged land 40 to 47% of the streets were steeper than 12%.
- **Rejected:** A bent grid (**replaced**).
- **Source:** `d74c4dd`

### Plots end where the land does

- **Date:** 2026-12-23, shore 2026-12-25
- **Decision:** No building in water, on slopes above 30%, on land not bought, or within 60 m of the sea (15 m on a steep shore).
- **Reason:** Buildings stood in rivers, later on beaches.
- **Rejected:** A bank of 4 m for the sea as for brooks (**replaced**).
- **Source:** `e9e4435`, `84a5c55`, `c6251ce`

### Owners merge plots

- **Date:** 2026-12-24
- **Decision:** Whoever wants to build larger buys the plots next door.
- **Reason:** Large plots then come from firms and owners, not from the plan.
- **Rejected:** Large plots drawn into the street plan.
- **Source:** `d5f4927`, D8

### Three zones with two limits each

- **Date:** 2026-12-24
- **Decision:** Centre, inner ring and outskirts each limit height and pollution.
- **Reason:** Inferred: few rules that grow with the city, instead of areas drawn by hand.
- **Rejected:** One height limit for the whole city; shops only in the centre (**both replaced**).
- **Source:** `975cbf1`

### No land dooms a city

- **Date:** 2026-12-25
- **Decision:** Lands may differ in difficulty, but none may fail from the start.
- **Reason:** Surviving had become almost too easy, yet some cities failed at their founding for lack of land.
- **Rejected:** None recorded.
- **Source:** T62, T64

### A hidden skeleton of main roads

- **Date:** 2026-12-27
- **Decision:** Only main roads are planned, and players never see the plan. Small streets emerge.
- **Reason:** Filling in a finished plan feels like colouring by numbers.
- **Rejected:** A full street plan at the founding (**replaced**); fixed sites kept free for large buildings (built and replaced the same day).
- **Source:** `6c148a6`, `4e9f411`, `bd6793b`, T82

### No flat land

- **Date:** 2026-12-27
- **Decision:** Every city lies in a landscape, and the checks use gentle land.
- **Reason:** Inferred: the land shapes the city (goal 5), and flat land has no shape.
- **Rejected:** Flat land as a test case (**replaced**).
- **Source:** `26cbae2`

### Only bought land is kept free

- **Date:** 2026-12-28
- **Decision:** A proposal no longer keeps others from building. The city buys early what it saves up for.
- **Reason:** Inferred: claims held land back that the city might never use.
- **Rejected:** Claims that last ten years (**replaced after a day**).
- **Source:** `2bf7d19`, T88

### The street pattern stays

- **Date:** 2026-12-28
- **Decision:** Noise on main streets is to be solved by what stands there, not by moving streets.
- **Reason:** The patterns are convincing for grown European cities.
- **Rejected:** Turning smaller main roads into ordinary streets.
- **Source:** T83, T85

### A building line

- **Date:** 2026-12-30
- **Decision:** Nobody builds within 8 m of the middle of a side street or 14 m of a main street (13 m until 2027-01-02, see below). The city buys the strip a widening needs.
- **Reason:** Streets can be widened without tearing down houses.
- **Rejected:** None recorded.
- **Source:** `322bbcb`, T112

### Main streets are widened up to four times, and the last time moves the building line

- **Date:** 2027-01-02, being tested; the 4th widening is not built (T113)
- **Decision:** The building line of main streets is 14 m from the middle from the start, instead of 13 m. Widenings, with metres from the middle to the plots: the 1st (9.5 m) adds a lane for turning left, the 2nd (11 m) a second car lane, the 3rd (14 m instead of 12.5 m) a bus lane. In cities of over 200,000 people a 4th (17 m) adds another car lane. For that one the building line of a street moves in to 17 m as soon as it gets its 3rd widening: what stands may stay, what is new or rebuilt keeps behind it, and the street is widened once all buildings along it do. The city may buy and demolish the last ones that stand too near; their price is part of the proposal for the 4th widening. Where a plot gets too shallow or too narrow for that, nobody builds any more until a neighbour buys it. All other main streets keep 14 m. For the 3rd widening the transport minister counts the time bus riders save and how many drivers would change to the bus; without a bus line it is not proposed. Only streets widened twice already get one, and if no bus runs there any more, cars may use the lane.
- **Reason:** Esther: the 3rd widening gets buses out of the way of cars, and the 4th may be expensive and take decades. Measured with the cars on the test page: at 12.5 m the bus lane takes the place of the lane for turning left, and signals let through about 2,800 vehicles an hour instead of 4,400. Most buildings along main streets stand 14 m from the middle already. The line moves with the 3rd widening (Esther) so that many buildings have been replaced by the time the 4th is needed: in three test cities about 40% of the older ones that stood too near were gone after 24 years. With the line at 17.5 m along all main streets, these cities had 3 to 7% fewer people after 24 years; with 14 m the difference went both ways (−14%, +3%, +7%), so no effect beyond chance was seen. One run each, at 37,000 to 51,000 people.
- **Rejected:** Waiting until the owners have rebuilt every building (**replaced** the same day): one old building blocks a whole stretch, and after 24 years only 24 to 35% of the stretches were free. Moving the line only when the 4th widening is decided: the wait would begin when the street is already jammed. 17 m along all main streets from the start: about two thirds of today's buildings stand nearer.
- **Source:** T113; branch `streets`

### Streets in 3D show the lanes the simulation counts

- **Date:** 2027-01-02, being tested (T113)
- **Decision:** The city view draws roadway, lanes, cycle lanes, parking between trees, pavements and junctions from the same widths as the test page. Pavements reach the gardens at any width. Street trees are the leafy garden ones. Roundabouts take no land from corner plots: they are as large as the corner allows, 15 to 34 m across.
- **Reason:** Esther wants streets that look credible at the widths the city pays for, and prefers the garden trees (T92). Roundabouts of the full size would cover gardens the simulation still counts as private (Claude's choice).
- **Rejected:** Painting lanes onto a flat ribbon: no kerbs, and lines blur close by. Lifting streets as whole cells with distance, like buildings: steps where two cells meet.
- **Source:** T113; branch `streets`

### Wild trees look like garden trees, and each climate keeps its own

- **Date:** 2026-12-28 (Esther's wish), built 2027-01-02, being tested (T92)
- **Decision:** All trees have loose leaves and the same colours. Nine kinds grow wild, by climate and place. They are about a third lower than before. Gardens, parks and streets mix in the kinds of their climate. Leaves are drawn up to about 300 m away, all of them only up to 45 m.
- **Reason:** Esther likes the garden trees better but wants each climate to keep its typical trees. Smooth balls 25 m high dwarfed the houses. Kinds, heights and distances are Claude's choice.
- **Rejected:** Smooth balls and cones (**replaced**): they clashed with the garden trees. Leaves on all trees: there are 200,000 around a city.
- **Source:** T92; branch `streets`

### Plots are cut from the block as they are bought

- **Date:** 2026-12-30, confirmed by Esther on 2027-01-01
- **Decision:** The first buyer decides width and depth. The last one takes what nobody else could use behind their own front (see No land is left between plots). Dead-end lanes open the land inside.
- **Reason:** Plots cut in advance left gaps. Selling the gaps to the neighbours (T100) left hedges like fingers. Price: 17% fewer people after 30 years, 10% after 60, and older saved cities no longer open.
- **Rejected:** Rows of plots cut in advance; leftover strips for the neighbours (**both replaced**, the second on the day it was built).
- **Source:** `1b6184f`, `be5ec44`, `9839bea`, T120

### Side streets through large blocks, on land the city keeps

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** Where a side street fits through a block, only strips along the streets are sold, and planners keep its way free. That land belongs to the city. It gives it up if a large facility needs the place, and sells the rest. The strip begins at the middle of the street it leaves and never cuts into the plots opposite.
- **Reason:** Blocks were sold through at once, side streets nearly disappeared, and a quarter of the land near the centre belonged to nobody after 45 years. Now it is 5 to 6%, and cities have 15% more people after 60 years.
- **Rejected:** Selling whole blocks at once (**replaced**); dead-end lanes where a street would fit.
- **Source:** `6deabf3`, T120

### Streets exist to open land that can be built on

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** A new side street has to open at least 700 m² in one piece, or shorten a way to a third. Side streets and lanes on which no plot, no building and hardly any traffic depends are given up, and the plots along one side buy the land.
- **Reason:** Esther: side streets and lanes should give as much land as possible that is large enough for the buildings the city wants there; giving them up is the cleanup after plots were joined, or after wrong planning. A quarter of the founders' side streets served no plot without another street. The numbers (700 m², 60 cars a day, 500 m round, every two years) are Claude's.
- **Rejected:** Larger pieces where factories may stand: too few side streets were left. Giving up streets that a building faces: it would stand with its front to a garden.
- **Source:** T123

### Buyers go as deep as they need

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** A factory may reach up to 115 m back into open land. Along about a third of the strips all buyers go deeper than usual, and equally far.
- **Reason:** With strips 36 m deep hardly any large factory was built.
- **Rejected:** One usual depth for all (**replaced**). A depth of their own for every third buyer (**replaced**): it left steps in the land beside and behind them.
- **Source:** `6deabf3`, T120

### Plots have four corners where possible

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** Buyers avoid corners that point inwards. Neighbours of unequal depth are joined only if open land behind fills the step. Scraps that would make a plot L-shaped stay with nobody.
- **Reason:** Esther asked for simple shapes. In city 29, 15.5% of the private plots had a clear step after 45 years, now 7.5%.
- **Rejected:** Forbidding steps altogether: the last buyer still has to take what nobody else could use.
- **Source:** T120

### No land is left between plots

- **Date:** 2027-01-01, confirmed by Esther on 2027-01-02
- **Decision:** Where land between two rows of plots is too narrow for another one, the owners have to buy it, up to the edge of the plots opposite. The last buyer in a block takes only the land behind their own front, at most 55 m deep.
- **Reason:** The gaps were too small to be sold (Esther). Taking the whole rest gave plots with up to 35 corners, and buildings that faced the wrong way.
- **Rejected:** One buyer for all that is left of a block, **replaced**. Filling every scrap: plots would get steps and thin strips.
- **Source:** T124; reports of 2027-01-01

### Plots are tidied up when their owners plan to build or renew

- **Date:** 2027-01-01, confirmed by Esther on 2027-01-02
- **Decision:** Owners then buy land of nobody next door, and give away what makes their plot odd. Two neighbours may draw a new, straight border between their buildings, and share the gap between them. Nobody's plot may get a worse shape in such a deal without at least as much gained next door, buildings stay where they are, and each pays for what they get at the price of open land. The city does the same every four years around public buildings, which keep their place and size (Esther, 2027-01-01). Plots of one public building count as one piece of land there (Esther, 2027-01-02).
- **Reason:** Plots get simpler over time (Esther). Most gaps lay between two plots of which neither could take them alone.
- **Rejected:** Putting the part that is cut off up for sale until a neighbour plans to build, as Esther first suggested: it would be a new gap for years. It changes hands at once (Claude's choice). Leaving public buildings out, as at first: half of the gaps beside them stayed. Joining the plots of a public building for good: it is drawn one part per plot and would change its look; that waits for T127.
- **Source:** T124

### Nothing the public has to find stands in a courtyard

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** A building counts as behind others if only a lane leads to it, or if it begins more than 12 m behind the front of its plot, with a drive of its own. There may be homes, offices, workshops, small factories, utilities and bus depots, but no shops, restaurants, doctors, hotels, parks or public services. A building faces a main street before a side street, and that before a lane.
- **Reason:** Inferred: visitors have to find such places from the street.
- **Rejected:** None recorded.
- **Source:** `6deabf3`, T120

### Three metres to the neighbours

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** Every wall stands at least 3 m from the land of a neighbour, also in public buildings. Private buildings behind others keep up to 6 m if their plot is large enough. Roof edges may reach out further; garages and sheds may stand nearer (confirmed by Esther, 2026-12-31). Where a plot is too narrow, nobody builds until a neighbour buys it.
- **Reason:** A block of flats stood right at the border. That some owners need larger plots is intended. Measured over twelve starts, cities do not get smaller beyond chance.
- **Rejected:** Leaving 60 cm (**replaced**). The 6 m are Claude's choice, not yet confirmed: a long block 3 m behind a hedge still looked as if it stood on the border.
- **Source:** T120

### Owners sell land their building does not need

- **Date:** 2026-12-31, confirmed by Esther on 2027-01-01
- **Decision:** Whoever buys a building may sell the land beside or behind it, if it is worth more to somebody else: as a plot of its own, to a neighbour, or back to the city where the land behind is still open. Whoever wants to build next door may also buy just such a part. The building stays where it is, at least 3 m from the new border, and 10 m from one behind it.
- **Reason:** Those who come first take large plots, and houses on them use about a third of what they could. The rule of selling parts is Esther's; that somebody who builds next door may ask for a part at any time is Claude's addition, because sales alone led to 2 splits in 525.
- **Rejected:** Splitting only when a building is sold (too rare).
- **Source:** T120

## Traffic

### Jams come first

- **Date:** 2026-12-24 and 2026-12-25
- **Decision:** The minister works on several jams at once. One that strangles the city counts like a failing service, with savings and rescue loans.
- **Reason:** A small city died because it could not pay 2.8 million to widen its only bridge.
- **Rejected:** One jam at a time (**replaced**).
- **Source:** `b5c1c68`, `e0bdaab`, T57

### Main streets around the centre

- **Date:** 2026-12-25
- **Decision:** They are part of the plan.
- **Reason:** 82% of traffic went to the roads out of town, straight through the centre.
- **Rejected:** A ring road as a proposal of its own.
- **Source:** `309f767`, D6, T17

### Buses

- **Date:** 2026-12-25
- **Decision:** A depot, lines, and people who choose between walking, bus and car.
- **Reason:** Inferred: widening streets alone does not keep up with a growing city.
- **Rejected:** Rail for now: it helps exports and tourism, but hardly against jams (T76).
- **Source:** `97ecad7`

### Trips other than to work, by bus too

- **Date:** 2027-01-02, being tested
- **Decision:** Households also travel to shops, friends (once a week), restaurants and landmarks, and pupils to their secondary school, on foot, by bike, by bus or by car. A month stands for one week of trips. Pupils pay half a bus pass, single tickets cost a tenth of it, and whoever has a pass travels free. Shops, restaurants and secondary schools are drawn to bus stops. With a new secondary school, the city may be offered a line made longer or led past it, as part of the same proposal.
- **Reason:** Esther: bus lanes cannot be judged realistically without these trips, and lines should be worthwhile earlier. A tenth, because a month of one week has ten ways to work. Claude's choices: how often people go to restaurants and landmarks; only the rush decides how often buses run; a line to a school is judged by everybody along the new stretch, because pupils alone hardly ever pay for it.
- **Rejected:** Single tickets at a fortieth of the pass (**replaced** before it was built): that counted four weeks a month.
- **Source:** T43; branch `streets`

## Public buildings

### A larger building replaces several small ones

- **Date:** 2026-12-24, extended 2026-12-29 and 2026-12-30
- **Decision:** If that costs less over fifteen years. It may stand where one of them stood. Whatever is less than half full closes if the others have room.
- **Reason:** Cities filled up with small stations that covered little, and with schools nobody attended.
- **Rejected:** Closing only what is less than a fifth full (**replaced**).
- **Source:** `3d9002f`, `ac538b0`, `398ced2`, `b5f3865`, T105, T117

### Four kinds of schools, counted by pupils

- **Date:** 2026-12-25
- **Decision:** Primary, secondary and vocational schools and a university. In dense districts they grow upwards.
- **Reason:** Schools used to serve residents, whether or not there were children.
- **Rejected:** Schools counted by residents (**replaced**).
- **Source:** `903beec`, T44

### Enough land for public buildings

- **Date:** 2026-12-27, tightened 2026-12-28
- **Decision:** More plots per building, and a least area for each size. The city looks further out rather than going below it.
- **Reason:** Hospitals and universities stood on plots for a single house.
- **Rejected:** Realistic sizes expressed as numbers of ordinary plots: cities collapsed; shrinking a building until it fits (**replaced**).
- **Source:** `6e0f7d0`, `f4ff35d`, T80, T91

### Several at once in large cities

- **Date:** 2026-12-29
- **Decision:** Up to six parks, and bundles of other buildings where one is not enough.
- **Reason:** With one proposal per service and year, large cities fell behind.
- **Rejected:** One at a time (**replaced**).
- **Source:** `9e19961`, `1820f2d`, T108, T109

### Fewer, larger parks, and universities near people

- **Date:** 2026-12-30
- **Decision:** How many people a park serves depends on its land. Lonely places count against a university or hospital.
- **Reason:** Cities were full of pocket parks, and a university stood behind the industry.
- **Rejected:** None recorded.
- **Source:** `b5f3865`, T115, T116

### Large parks reach further, and long ones follow the water

- **Date:** 2027-01-02, being tested
- **Decision:** A park has room for twice as many people as before, and the larger its class, the further people walk to it: 450, 720 and 1,200 m. Long parks lie along rivers, creeks, lakes and the beach, on land nobody owns, and count as near at every junction they pass. New plots keep 8 m from the water (Claude's choice).
- **Reason:** With one reach for all, a growing city could only add more parks (Esther, city 29). The strip along the water was too narrow to build on and lay idle.
- **Rejected:** Buying private plots to close gaps in a walk: a walk ends there for now. Closing larger parks that are half empty: only pocket parks close.
- **Source:** T122

### Dirty plants behind the houses

- **Date:** 2026-12-30, confirmed by Esther on 2027-01-01
- **Decision:** Power, waste and sewage plants get one large plot inside a block, with a drive.
- **Reason:** They stood in a row along the street, on half a hectare instead of three to five.
- **Rejected:** None recorded.
- **Source:** `8a0074e`, T120

### Plants stand where they get what they need

- **Date:** 2027-01-02, being tested
- **Decision:** Waterworks look for fresh water and clean air, sewage works for a river below every intake, coal and gas plants for cooling water, coal and waste for a main street. People within 1 km count against a dirty plant. A place without it costs more, for a pipe, or counts as worse. Only the distance to the water costs money, at most 60% of the plant.
- **Reason:** Plants stood anywhere, in two of four test lands with the sewage above the water intake.
- **Rejected:** Forbidding places that do not fit: a city in a dry land would have no water and die.
- **Source:** T63, T84

## Looks and controls

### 3D fills the window

- **Date:** 2026-12-25
- **Decision:** The flat map with its layers is a tool that opens from the top bar.
- **Reason:** 3D is the main view (`VISION.md`).
- **Rejected:** Map and 3D as equals (**replaced**).
- **Source:** `4e1e604`, T60

### Buildings by rules

- **Date:** 2026-12-27
- **Decision:** Each type is a set of rules in TypeScript that adapts to plot, slope, street, sun and floors. A pattern book shows them.
- **Reason:** Fixed models cannot follow every plot and slope.
- **Rejected:** Models made in Blender; one shape stretched to each plot; a full editor.
- **Source:** `ec6ee89`, `5766f9a`, T84

### Public buildings are known by their shape

- **Date:** 2026-12-29
- **Decision:** Letter signs go as soon as a building has a pattern. The services layer still shows them.
- **Reason:** Visual clues first, text second (goal 3).
- **Rejected:** Letters on every public building (**replaced**).
- **Source:** `4b77a47`, T103

## Way of working

### TypeScript, Web Platform, repeatable

- **Date:** 2026-12-21
- **Decision:** No framework. The same city number and decisions give the same city in the same browser.
- **Reason:** Findings can be replayed and changes compared.
- **Rejected:** None recorded.
- **Source:** Talk

### Vision, workflow, backlog

- **Date:** 2026-12-24
- **Decision:** Goals are in order, findings go to `inbox/`, tasks to `BACKLOG.md`.
- **Reason:** Inferred: several sessions work on the same game and need the same order of priorities.
- **Rejected:** None recorded.
- **Source:** `f1e36a0`

### Checks against a saved baseline and against chance

- **Date:** 2026-12-24, corrected 2026-12-30
- **Decision:** `verify` shows what a change altered, `compare` whether it is more than chance. Comparisons now start with different cities.
- **Reason:** A tiny change leads to another city: chance alone moves one by up to a fifth. A change to the start was once mistaken for an effect.
- **Rejected:** Judging by a single city; runs that share the same start (**both replaced**).
- **Source:** `f1e36a0`, `3d9002f`, `72db615`

### One city is saved automatically

- **Date:** 2026-12-24, built 2026-12-29
- **Decision:** In the browser, every 20 seconds. Named saves come with the milestone Complete.
- **Reason:** Inferred: enough for long test games.
- **Rejected:** Named saves now.
- **Source:** `30bce76`, T52

## Tried and left out

### Public pay held near private pay

- **Date:** 2026-12-25
- **Decision:** Not built. Public employers go on raising pay while posts stay empty.
- **Reason:** It saved three of four populations of a shrinking city, but it changes every city, and once a city shrinks fast, private pay rises too.
- **Rejected:** A limit on public pay
- **Source:** T58

## Not decided yet

- How a city that has bought all its land stays worth playing (T118).
- What a buyer does who cannot pay for the rest of a block (T120).
- How the panels of the departments are organised (T110).
