# Village layer: villagers, requests, voices

Data format for the people of the settlement, the problems they bring to the workshop, and the German text bank they speak from. Adapted from Forge's `src/village/register.ts` and `src/village/voice/` (copied and reshaped, no shared package).

- **Format for content authors (German):** `docs/codex/format.md`, tone rules `docs/codex/regeln.md`.
- **Codex bulk-fill prompt:** `docs/codex/01-dorf-fuellen.md` (entry point `AGENTS.md`).
- **Code:** `src/dorf/` — plain TypeScript, no dependencies, runs on Node 22 with type stripping.

| File | What |
|---|---|
| `src/dorf/vocab.ts` | Every allowed id: effects, material tags, side effects, forms, times, domains, destinations, occasions, feelings, stances, placeholders, style tags. |
| `src/dorf/schema.ts` | Types `Villager`, `Request` (with optional `Journey`), `Block`, plus validators. |
| `src/dorf/load.ts` | `loadContent()` reads `content/`. |
| `src/dorf/check.ts` / `check-cli.ts` | Rules and coverage report. `node src/dorf/check-cli.ts [alle|bewohner|anliegen|stimmen] [--target N]`. |
| `src/dorf/voice.ts` | Voice filter: `pickBlock()` + `render()` (signature lines first, feeling neighbours as fallback, address/affix/word swaps). |
| `src/dorf/probe-cli.ts` | Plays one request visit: `node src/dorf/probe-cli.ts <villager-slug> <request-id> [seed]`. |

## How the pieces fit

1. **Request generator** (game side) picks a `Request` whose `ring` is open and a villager whose `domains`/`askers` fit.
2. The villager tells it: occasion `bring_problem`, stance from her `problemHonesty`, `{Symptom}` = one of `request.symptoms`. Asking again gives `describe_symptom` with a `{Detail}`; constraint `clues` are mixed into details. **Follow-ups are limited** (Seb, playtest), matching the build's `askMore`/`askState` in `src/game/run.ts`: clues first, then details, each told once, at most `BALANCE.askPerDay` per request per day. State `tired` speaks a `not_today` line, state `empty` a `no_more` line. No block is used twice in one conversation (`pickBlock`'s `used` set; keep it per run, not per talk).
3. If the request has a `journey`, the villager gives `directions` (`{Ziel}`, `{ZumZiel}`, `{AmZiel}` from the journey). The game opens one narrow path from the settlement to the destination in `journey.ring`; leaving the path starts a fight. On return: `journey_back`.
4. The keeper delivers a brew. The magic engine (`src/magic`, docs/MAGIC.md) reports effect, potency, form, tags used, side-effect archetypes. The request checks `needs` and `constraints`. Then `thanks` / `side_effect` / `failed`, `outcomes[effect]` as the story text, `pay` or `refuse_pay`.
5. Deadline missed: `ifIgnored.consequence` + text. Optional `ifIgnored.gone: ["bewohner:…"]` names who vanishes in the text: they
   really leave (`src/game/fort.ts`). Whoever a story, secret or page still needs returns after `BALANCE.fort.naechte`
   nights, others stay gone. `BALANCE.fort.an = false` switches it off.
   `ifIgnored.hurt` and `ifIgnored.house` name who is injured or loses their house (`src/game/folgen.ts`, `BALANCE.folgen`):
   the injured bring no requests until healed or cared for, people without a roof pay half until it is rebuilt part by
   part. Both mend by themselves; the keeper helps in the talk screen for trust. Texts: `gespraeche.json` `_folgen`.
6. Hints: a villager with `lore.topics` covering a real law gives `hint`; `{Hinweis}` = the magic template's `rumour(params, distortion)` with a distortion from `lore.distortions`.

## Magic link

`EFFECTS`, `MATERIAL_TAGS`, `SIDE_EFFECTS` (axis archetypes), `FORMS`, `TIMES` and potency 1-5 mirror docs/MAGIC.md. Requests never use per-world axis names, so every request works in every seed. Keep the two in sync when MAGIC.md changes.

## For the build

- Suggested npm scripts once `package.json` exists: `"check:dorf": "node src/dorf/check-cli.ts"`, `"probe:dorf": "node src/dorf/probe-cli.ts"`.
- `pickBlock` filters the whole bank per call; fine for a few thousand blocks. Index by occasion (as Forge's `makeBank` does) before the bank grows past ~20k.
- In the browser build, `load.ts` uses `node:fs`; bundle `content/` with `import.meta.glob` instead (Forge's standalone build does the same).
