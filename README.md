# Plotlines

A city planning game whose city emerges from the choices of its inhabitants. This is the proof of concept: a market test on a flat 2D map, without terrain or 3D.

The city starts on 9 land tiles and can buy up to 121, at prices that rise with its size and land value. Owners pay to hire and dismiss staff and differ in how fast they react. Taxes, building rules, city services, unemployment support, pensions, retirement age and street works in a slump are adjustable.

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
npm run report     # compares every variant in results/ with the same city under unchanged rules
```

## Code

| File | Content |
| --- | --- |
| `src/sim.ts` | People, households, homes, firms, land, public budget, all payments |
| `src/traffic.ts` | Shortest routes and every car trip, 84 days a year |
| `src/map.ts` | Streets, plots and land tiles |
| `src/rng.ts` | Chance tied to city, actor, month and purpose, so replays are exact |
| `src/worker.ts`, `src/main.ts` | The page |
| `src/experiment.ts`, `src/report.ts`, `src/pace.ts` | Measurements |
