# Plotlines

A city planning game whose city emerges from the choices of its inhabitants. This is the proof of concept: a market test on a flat 2D map, without terrain or 3D.

The city starts on 9 land tiles and can buy up to 121, at prices that rise with its size and land value. Owners pay to hire and dismiss staff and differ in how fast they react. Taxes, building rules, administration, unemployment support, pensions, retirement age and street works in a slump are adjustable.

Eight essential services are public: police, firefighters, schools, hospitals, water, power, waste and sewage. Each facility has staff, running costs, a reach, a capacity and an effect on its neighbours. The executive proposes new ones in three classes: cheap to build but dirty and dear to run, usual, and large and clean. It picks sites where they reach most people who go without today, and disturb few; a facility nearby that is full does not count; you approve, postpone, or let it decide. Homes without a service for a year lose households. Everything else is private, including restaurants and childcare.

The budget is meant to be tight. Public running costs, repairs and building follow local wages, so a richer city pays more for the same service. Facilities last 28 to 48 years, need ever more repairs, and lose quality once worn, until they are patched up, renewed or turned into a cleaner class. Every extension of a facility and every widening of a street costs more than the last. Parks (three sizes) and eight unique landmarks are not essential: the executive proposes them only when money is left after renewals. Landmarks lift everybody's well-being and draw visitors, who spend in private hotels, restaurants and shops; the city sees that money only through taxes, or a tourist tax. People compare the income tax with the 19% of other cities: every point above it hurts more than the last, and a few stop working.

Adults have a weekly budget of free time that work, travel, shopping and small children use up. Everyone has a trade or none; technicians, nurses, teachers, builders and researchers are paid by what their trade is short of. People retrain, or found a business when they find no job.

Every plot faces a street. Traffic in front makes homes less pleasant and cheaper, some people minding more than others, while shops and restaurants gain passers-by and their owners charge more rent. Export and research firms get more done near other firms. Offices and shops therefore gather in the centre and along busy streets, homes on quiet ones.

People differ in nine tastes: quiet streets, green surroundings, space at home, evenings out, a short commute, doing without a car, the common good, running a business, and deciding fast. Each is a number from 0 to 1 and weighs on the choices it belongs to: home, job, spending, moving in or away, tax tolerance, founding a firm and running it. A household wants what its adults want on average. A child takes each taste from one parent with a chance of 60%, and forms its own otherwise. Couples form between people with similar tastes, and people whom the city suits are more likely to move there, so every city gets its own mix.

Firms ride out short slumps on their reserves, invest in technology that saves labour, and buy technical services and goods from other firms in the city. Land tiles are priced and chosen by land values and building next to them. Left alone, the city saves up for a tile that pays for itself within a horizon you set (50 years by default, expecting growth to go on as in the last ten years).

## Run it

Needs Node 22.18 or newer; the page itself has no dependencies.

```sh
npm install
npm start          # http://localhost:8080
npm run pace       # seconds per simulated year with 100,000 people
```

## Experiments

```sh
node src/experiment.ts <variant> <seed> <people> <blocks per side> <years>
node src/experiment.ts landtax4 3 10000 18 35
LOG=1 node src/experiment.ts grow 1 10000 66 100   # starts on 9 tiles, buys land while it pays off
node src/experiment.ts excellent22 1 10000 66 40     # 30% more staff in all services, income tax 22%; compare with `still`
npm run report     # compares every variant in results/ with the same city under unchanged rules
```

## Code

| File | Content |
| --- | --- |
| `src/sim.ts` | People, households, homes, firms, land, public budget, all payments |
| `src/services.ts` | Public facilities, parks, landmarks, coverage, ageing, effects on neighbours, proposals |
| `src/traffic.ts` | Shortest routes and every car trip, 84 days a year |
| `src/map.ts` | Streets, plots and land tiles |
| `src/rng.ts` | Chance tied to city, actor, month and purpose, so replays are exact |
| `src/worker.ts`, `src/main.ts` | The page |
| `src/experiment.ts`, `src/report.ts`, `src/pace.ts` | Measurements |
