# Plotlines

A city planning game whose city emerges from the choices of its inhabitants. This is the proof of concept: a market test on a flat 2D map, without terrain or 3D.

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
npm run report     # compares every variant in results/ with the same city under unchanged rules
```

## Code

| File | Content |
| --- | --- |
| `src/sim.ts` | People, households, homes, firms, land, public budget, all payments |
| `src/traffic.ts` | Shortest routes and every car trip, 84 days a year |
| `src/map.ts` | Fixed streets and plots |
| `src/rng.ts` | Chance tied to city, actor, month and purpose, so replays are exact |
| `src/worker.ts`, `src/main.ts` | The page |
| `src/experiment.ts`, `src/report.ts`, `src/pace.ts` | Measurements |
