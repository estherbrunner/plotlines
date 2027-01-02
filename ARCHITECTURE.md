# Architecture

How the code is built and how its parts affect each other. `README.md` explains the game and lists the files, `VISION.md` the goals, `DECISIONS.md` what was decided and what was rejected.

As of commit `8a0074e` (2026-12-30). Functions are named rather than lines, because lines move.

## In one minute

- **One object is the city.** `Sim` in `src/sim.ts` holds every person, household, home, firm and plot. `step()` moves it on by one month.
- **It runs in a Web Worker.** The page sends commands and gets typed arrays back. It never touches the simulation.
- **Nobody is lumped together.** The state is typed arrays, one per property, not objects. This is why the code reads `this.hCash[h]` rather than `household.cash`.
- **Same input, same city.** Chance is a hash of (city, actor, month, purpose), so runs can be replayed and compared.
- **Land, streets and money form a loop.** How plots are cut decides how many streets get built. See [From a plot to a street](#from-a-plot-to-a-street) before you change either.

## The parts

```mermaid
flowchart LR
  subgraph page [Page]
    main[main.ts<br>controls, 2D map]
    scene[city-scene.ts<br>3D city]
  end
  subgraph w1 [City worker]
    worker[worker.ts] --> sim[sim.ts<br>state, market, money, growth]
    sim <--> services[services.ts<br>public buildings]
    sim <--> small[air, crime, court, buses, bank]
    sim --> map[map.ts<br>plots and streets on the ground]
    sim --> traffic[traffic.ts]
    map --> streets[streets.ts<br>where streets can go]
    map --> parcels[parcels.ts, blocks.ts<br>how land is divided]
  end
  subgraph w2 [Land worker]
    land[land-worker.ts] --> terrain2[terrain.ts]
  end
  sim --> terrain[ground.ts, terrain.ts]
  main <-- messages --> worker
  main --> scene
  scene <-- messages --> land
  worker --> db[(IndexedDB)]
```

| Layer | Files | Knows about |
| --- | --- | --- |
| Land | `terrain`, `climate`, `noise`, `ground`, `water` | nothing above it |
| Geometry | `blocks`, `parcels`, `line`, `footprint`, `yard`, `streets` | the land; no money, no people |
| Map | `map` | geometry; stores plots, streets and junctions |
| City | `sim`, `services`, `air`, `crime`, `court`, `buses`, `bank` | everything below, and each other |
| Reports | `info`, `mayor`, `worker` | the city, mostly read-only |
| Page | `main`, `city-scene`, `city-buildings`, `city-streets`, `land-*`, `patterns`, `pave`, `lanes`, `kit`, `civic`, `works`, `landmarks`, `shapes`, `park`, `trees` | messages and constants |

The two lower layers are clean: they can be used without a city, as `plots.html` does. The city layer is not layered. `Services` and the smaller classes each get the whole `Sim` and read and write its tables directly.

## Technical choices

Where nobody wrote down a reason, the one below is read from the code.

| Choice | Why | What it costs |
| --- | --- | --- |
| Typed arrays for all state | 100,000 people have to fit in cache-friendly memory and be copied to the page quickly | An index means nothing by itself, and nothing stops a wrong one |
| Linked lists by index (`hHead` → `pNext`, `bFirst` → `uNext`) | Members of a household and homes on a plot without allocating arrays | Order depends on history |
| Ids are used again (`pFree`, `uFree`, `map.free`) | Tables stay short | Whoever stores an id has to notice that it now belongs to somebody else. People, households and firms have a `uid` for this, plots do not |
| Chance by hash (`rng.ts`) | A new rule does not change everybody else's luck | Each use needs its own purpose number |
| Decisions sample, they do not search | A household looks at some homes, not all: fast, and people do not all rush to the same place | Results need several runs to judge |
| One worker per city, no shared memory | Simple. The comparison city is a second worker | Views are copied each time |
| TypeScript that Node runs as it is | The same source in the browser, in `verify` and in experiments, without a build | No enums or parameter properties |
| No framework, Three.js only for 3D | Web Platform first; the simulation has no dependencies | `main.ts` renders with template strings and has to escape by hand |
| Saving by walking the object graph (`save.ts`) | No code per field | Field names, private ones too, are the file format. Renaming one makes saved cities unreadable |
| Checks by whole runs (`verify`, `compare`) | Emergent behaviour cannot be asserted function by function | Slow, and they show that something changed, not where |

## The state

Prefix, then property. All tables live in `Sim`, except those of the ground, which are in `CityMap`.

| Prefix | One row is | Examples |
| --- | --- | --- |
| `p` | a person | `pAge`, `pFirm`, `pHh` (household), `pTaste` |
| `h` | a household | `hCash`, `hUnit` (home), `hHead` (first member) |
| `u` | a home or business unit | `uRent`, `uHh`, `uFirm`, `uPlot` |
| `f` | a firm, also each public employer | `fSector`, `fWage`, `fL` (work done), `fHeads` |
| `b` | the building on plot `p` | `bCls` (-1: empty), `bLand` (value), `bPub`, `bHeld`, `bBusy` |
| `map.` | a plot, link or junction | `area`, `shapes`, `poly`, `plink`; `from`, `to`; `nx`, `ny` |

Three things to know:

- **Links come in pairs.** Street `s` is links `2s` and `2s + 1`, one per direction. `e ^ 1` is the way back, `e >> 1` the street.
- **A plot has two shapes.** `map.shapes` is its true land. `map.poly` is four corners inside it, where a building fits. From those, `buildable` and `apart` in `line.ts` take off the building line and the distance to the neighbours (`CityMap.clear`, 3 to 6 m); the simulation (`CityMap.space4`) and the 3D view both use them, so change them together.
- **A plot's status is spread out.** `ready` (has a street, land is bought), `bCls`, `bBusy`, `bPub`, `bHeld`, `map.site`, `map.into`, and `Services.meant`, `trial` and `bought` have to be read together. `fixed()`, `kept()`, `owned()` and `eyed()` each combine some of them.
- **A building follows from its plot, unless `bodies` says otherwise.** Where it stands is worked out from the plot's outline each time. When a plot loses land, `hold()` first writes down the place in `Sim.bodies`, so that the building does not move; whatever is built there next deletes it.

## One month

`Sim.step()`, in this order. Each phase sees what earlier ones have changed.

1. **Neighbourhood** (`fields`): what is near each junction.
2. **Family** (`demography`): birth, ageing, death, moving out.
3. **Traffic** (`traffics`): car trips of typical days on the shortest routes: to work, and where `outing` sends households (shops, friends, restaurants, landmarks). Those who take the bus there are counted for their line (`carry`) and pay in step `pay`. Jams make the next routes slower.
4. **Services** (`Services.step`): coverage, wear, air; every third month ministers make proposals; then they decide or wait for the mayor.
5. **Firms** (`firms`): wages, prices, wanted staff, new firms.
6. **Jobs** (`childcare`, `training`, `startups`, `jobs`).
7. **Homes** (`housing`): moving within the city, in and out.
8. **Crime** and courts.
9. **Money** (`pay`): wages, tax, rent, shopping, profits, and the city's books.
10. **Building** (`land`, `streetworks`, `expansion`): private building, new streets, new tiles. Then plots are divided again where land became free.
11. **Books and statistics**.

## Money

Money is never created. What crosses the border of the city goes through `fromOutside()`, and `money()` adds up all purses, so that `verify` can check that nothing appears or vanishes.

The city has a purse (`cityCash`), savings (`fund`) and loans (`bank`). `accounts` only records who spent what. Builders are paid from `pool`. A payment is therefore several lines in a row, for example purse, pool and books. If one is missing, `verify` reports it.

## From a plot to a street

The chain that makes a change to plots show up in the street network.

```mermaid
flowchart TD
  A[blocks.ts: buyers divide a block<br>until nothing is left] -->|size and number of plots| B[foundStreets: lay streets<br>until there is enough land]
  A -->|no unsold land inside| C[sprout: a side street has to<br>open at least 700 m² of unsold land]
  B --> D[populate: a house<br>on nearly every plot]
  D -->|built plots are fixed| E[map.branches: no side street<br>may cross a fixed plot]
  A -->|fewer, larger plots| F[land: each plot decides<br>once a year whether to build]
  F -->|building, people, tax| G[city income]
  G -->|cash left over| H[streetworks: next street,<br>if little land is spare]
  E --> H
  C --> H
  H --> A
  D -->|no gap left| I[map.sites: large plots<br>for public buildings]
  G --> I
```

**Dividing.** `CityMap.divide()` asks `beside()` in `parcels.ts` for the land next to a street. A closed block below 4 ha (`WHOLE`) is offered as a whole, otherwise a strip of 36 m (`BAND`). `settle()` in `blocks.ts` lets buyers cut plots from it until nobody wants more. The last buyer takes the land behind one front, at most 55 m deep (`trunk`). Land in the middle is reached by a dead-end lane, not by a street.

**Founding.** `foundStreets()` lays streets until the plots add up to a target **area**. The deeper the plots, the fewer metres of street it takes. `populate()` then puts a house on nearly every plot.

**Locking.** A built plot is `fixed`. `CityMap.branches()` drops every side street that would cross one. So what the founding leaves without a side street mostly stays without one.

**Growing.** `streetworks()` adds streets only while less than 12% (`SPARE`) of the plot area is empty, and only if the purse keeps 0.3 months of income. A few large empty plots are enough to stop it. `land()` gives each **plot** one decision a year, so a city with fewer plots starts fewer buildings.

**Planning.** `CityMap.promise()` measures the free land a street would open, in runs along each side; runs below `ENOUGH` (700 m²) do not count. `sprout()`, `foundStreets()` and the strips kept free all use it.

**Giving up.** `Sim.giveWay()` looks at each side street and lane every two years. `CityMap.vacate()` and `spareLane()` say what the plots would become, or that somebody needs it. `over()` in `parcels.ts` draws a plot's sides on across the street. A street given up keeps its number: it is in `CityMap.closed`, not `built`, in no junction, and unknown to `streets.ts` (`forget`).

**Closing gaps.** `giveWay()` also asks `CityMap.gap()` for each plot every four years. `reach()` in `parcels.ts` draws the plot's sides on into land too narrow for a house. `cropLane()` cuts lanes where a side street crosses them, and `ownLane()` gives a short one to the only plot it serves. All of them hand over land through `Sim.hand()`.

**Tidying plots.** `land()` lets about a third of the owners a year look at the shape of their plot. `messy()` in `parcels.ts` says how odd one is. `Sim.border()` draws a new border with a neighbour (`CityMap.adjust`), including the land of nobody between them (`nooks`), and `Sim.trim()` cuts off what makes a plot odd (`simpler`) for whoever it suits (`taker`). Before a new building is planned, `joining()` also tries the land of nobody next door (`gap(p, true)`). `giveWay()` does the same for public plots every 48 months. A party to a deal is a `Holding` (`Sim.holding()`): a plot, or the plots of one public building that touch, as one outline. `CityMap.shared()` divides a new outline among its plots, or refuses it. `Sim.rooted()` says what must stay where it is: a building with its distance to the border, or the four corners (`CityMap.corner`) that a public building fills. `even()` in `parcels.ts` removes the steps of a few centimetres that cutting out a street leaves.

**Splitting.** `CityMap.spare()` lists what can be cut off beside or behind a building. `Sim.partition()` offers it when a building has been sold, and `Sim.joining()` lets whoever builds next door buy it. `redraw()` changes the outlines.

**Public buildings.** `Services.search()` first looks for plots to join (`lot`) or, for plants, a large site behind the houses (`CityMap.sites`). Neither may touch built plots. Only at the founding may a site clear houses.

### What happened when the plot rules changed

The figures below are from before `6deabf3` (2026-12-31), which brought side streets and deep plots back. A block with room for a side street is now sold only in strips along its streets (`beside` in `parcels.ts`). `CityMap.planned` keeps the way of the next side street free: that land belongs to the city, which gives it up only for a large facility or where no street fits any more. `foundStreets` goes on dividing large blocks once there is enough land, and `CityMap.deeper` lets a hall reach up to 115 m back into open land. In two test cities, side streets after 40 years went from 6.4 and 7.2 km back to 15.0 and 14.2; before the plot rules they had 20.3 and 14.9.

`9839bea` replaced rows of plots along each street by selling whole blocks. Average of six new cities (gentle, hilly and coast, two seeds each, 10,000 people), before (`3d2d48f`) and at `8a0074e`:

| | Founding, before | after | Year 15, before | after |
| --- | --- | --- | --- | --- |
| Side streets, km | 7.1 | 4.0 | 8.6 | 4.3 |
| Main streets, km | 13.9 | 11.7 | 17.0 | 14.8 |
| Private plots | 960 | 709 | 981 | 693 |
| Mean private plot, m² | 760 | 1,053 | 1,037 | 1,376 |
| Private plots above 3,000 m² | 0 | 12 | 44 | 60 |
| Buildings started since the founding | | | 282 | 174 |
| Mean public plot, m² | 725 | 2,023 | 723 | 2,054 |

- Most of the difference is there at the founding. In the 15 years after it, a city used to lay about 13 more side streets and now lays 3.
- Offering only strips instead of whole blocks (`WHOLE = 0`) brought back about a quarter of the missing side streets in the one city tried.
- After about year 6 no street is built in either version: the purse is empty, and `streetworks()` wants 0.3 months of income left in it, about ten times the price of the cheapest main street. So the founding decides the network. Measured with cities that run by themselves; a mayor who saves may see more.
- Public plots grew mostly because of `8a0074e`, which gives plants large sites, not because of the plot rules.

## If you change this, look there

| Change | Also check |
| --- | --- |
| Width or depth of plots, `WHOLE`, `BAND`, what lanes open | Length of side streets at the founding, number of plots, buildings started, sites for public buildings |
| `foundStreets`, `sprout`, `judge` | Coverage of services by minutes, jams, tax per resident |
| What makes a plot `fixed` | Whether side streets and large sites still find room |
| How often or whether owners build (`land`) | `spare` in `streetworks`, `filled` in `expansion`, tax |
| Costs or income of the city | Streets and repairs first: they get what is left |
| What counts as behind others (`hidden` in `parcels.ts`) | Where shops, hotels and public buildings may go (`CityMap.rear`), and which drives are drawn (`driveway`) |
| Merging or splitting plots | Every table by plot id: `bLand`, `bDebt`, `bCover` (a share of the area), `bodies`, `woods`, `parts`, facilities, open proposals |
| Loops over links | Unbuilt main streets have a number too, and so have streets given up (`CityMap.closed`) |
| The land (`terrain.ts`) or how many junctions `streets.ts` plans | `survey` in `worker.ts` refuses saved cities. How a city is founded may change freely |
| Any field of `Sim`, `Services` or `CityMap` | `save.ts`: a new name makes older saves unreadable unless listed in `SINCE`; a new meaning needs a higher `FORMAT` |
| `traffic` or the length of streets | Everything measured in minutes: fire, police, hospitals, jobs, shops |
| Order of phases in `step()` | Everything. The baselines have to be saved again |

`verify` compares ten figures such as people, land value and well-being, and `compare` adds many more, jams and empty land among them. Neither measures the length of streets or the number and size of plots. A change like the one above therefore shows up only as fewer people.

## Page and 3D

- `worker.ts` defines both message types, `ToWorker` and `FromWorker`. A `map` message comes once, then a `view` per update with everything per plot and street, and `news` with what changed on the map.
- Commands that alter the city (`rules`, `buy`, `answer`, `goal`) are recorded as `deeds`. With the options and the land they make the same city again.
- `main.ts` is the whole interface: controls, 2D map, plot panel, budget. The page and the unattended mayor share the budget arithmetic in `mayor.ts`.
- Streets in 3D: `lanes.ts` says how wide each part is and where junctions end, `pave.ts` builds the surfaces and sets the trees, `city-streets.ts` decides what has changed and cuts the ground away below. Streets are drawn by cells, which cross from one to the next, so they are lifted point by point with distance (`rising`), not as a whole like buildings. Plots leave out their strip of grass where a street lies (`paved`). Every drive or yard that reaches the street reports its entrance (`Lot.gate`), which goes by way of `city-buildings.ts` to the street: no tree and no parked car stands there, and the kerb is lowered. So a new pattern with a drive needs nothing more, as long as it uses `drive` or lays asphalt up to the front.
- Trees: `trees.ts` has the shape of each kind in three versions (all leaves, few leaves, a plain one from afar) and says what grows in which climate. Gardens and streets plant them with `Kit.tree`. Wild trees are made in blocks by `land-scene.ts`, which swaps squares of 100 m between the versions as the camera moves (`leafy`); a tree must always be drawn in exactly one of them.
- `city-scene.ts` never asks the simulation. It draws from `map` and `view`. The land comes from its own worker, which generates the same terrain again from the same settings.
- Long parks are found in `CityMap.banks`, which follows each bank and cuts the free land beside it into plots with four corners. `Services.stroll` picks one, and `stroll` in `park.ts` draws each plot so that its path meets the next one's.
- Buildings are rules, not models. `patterns.ts`, `civic.ts`, `works.ts`, `landmarks.ts` and `park.ts` place pieces from `kit.ts` on a `Lot`. None of them needs Three.js, only the scenes do.

## Words that mean several things

| Word | Meanings |
| --- | --- |
| `settle` | sell a block (`blocks`), lay out a large plot (`map`), divide all streets (`sim`), close the month (`services`), write off a loan (`bank`) |
| `LANE` | kind of border (`blocks`), metres added by most widenings (`streets`; the width of a street comes from `broad`) |
| `FRONT` | depth of a usual plot (`sim`), distance of a house from its front (`footprint`) |
| `BEHIND` | depth to leave behind a plot (`sim`), distances of a remote site (`map`) |
| `lot` | four corners in a plot (`parcels`), plots to join (`services`), ground of a pattern (`patterns`) |
| `branch` | possible side street (`streets`, `sim`), district office (`services`) |
| `site` | large plot (`map`), one choice in a proposal (`services`), ground of a building (`patterns`) |
