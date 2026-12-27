# The Last Workshop

Working title. A creepy crafting and discovery game: run the last workshop in a fog-bound settlement, work out generated magic laws by experiment, and solve the villagers' problems before the fog takes everything.

See [CONCEPT.md](CONCEPT.md) for the full concept and the first prototype milestones.

## Running and checking

- `npm run dev`, then open `localhost:5173/?seed=PROBE-1&neu` (a fresh world for that seed).
- `npm test`: the unit tests (vitest).
- `npm run loesbar -- 4`: generates 4 worlds and checks every ring is solvable (laws, lamps, fights, bosses, requests, border).
- `npm run lauf -- SEED`: an informed bot plays a whole run (gathers, processes, sows, brews lamps, serves requests, walks journeys, holds the border). It prints on which day each ring opens and whether the run is won. Add `40 roh` to forbid processing.
- `npm run kampf`: raw bot win rates per creature.
- Balancing numbers live in `src/game/balance.ts`, `src/game/nebel-werte.ts` and `src/combat/werte.ts`.
