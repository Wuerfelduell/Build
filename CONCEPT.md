# The Last Workshop — Concept

*Working title · draft 2 · 2026-12-19*

## Pitch

You run the only crafting workshop in a small settlement surrounded by fog. Magic in this world follows strict but hidden laws, like chemistry, and nobody knows them, not even the game's author, because they are generated per world. You run experiments, keep a lab notebook and slowly work out the rules. Villagers bring you their strange problems. Solving them grows the settlement, and every discovery and every expansion pushes back the fog and reveals what's out there, which isn't always good.

**One sentence:** *Outer Wilds' "knowledge is the progression" meets a cozy crafting shop, inside a fog city-builder.*

### Pillars

1. **Knowledge is the real progression.** Your notebook matters more than your inventory. A new player with your notebook could do what you do.
2. **Every action teaches something.** No wasted experiment. Even a failure narrows down a rule. That's the grind with small visible wins.
3. **Fair, generated mysteries.** Every world is new, and every world is provably solvable from what the player can observe.
4. **The fog is the clock and the map.** Growth means pushing back the fog, and the fog pushes back.
5. **Creepy and dangerous.** Not cozy. The fog kills, experiments can go wrong, and you can lose the settlement.

### Decided so far

- **Tone:** creepy and dangerous.
- **In-game text:** German (fits Forge's German text bank). Code and docs can stay English.
- **Art:** pixel art, but all new assets. Nothing copied from Nebelakten's art.
- **Time:** real-time days with a clock (pause allowed).
- **Losing:** yes, you can lose the settlement (see Fog expansion).
- **After a loss (tentative):** leaning towards a new seed plus permanent keeper upgrades. Not final yet.

## Core loop

```
  Villager brings a request ──► Read symptoms, form a hypothesis
            ▲                                │
            │                                ▼
  Settlement grows,              Experiment at the bench
  fog recedes,                   (combine materials, conditions, timing)
  new materials & people                     │
            ▲                                ▼
            │                    Observe the result, write it down
            │                    (notebook auto-logs facts, you add theories)
            │                                │
            └──── Craft the fix, deliver ◄───┘
```

**A day** (real-time clock, ~10–15 min, pausable):

- **Morning:** villagers drop by with requests, gossip and rewards from yesterday.
- **Day:** bench work (experiments, crafting) and short gathering trips to the fog edge.
- **Evening:** deliver items, watch them work (or backfire), spend on upgrades.
- **Night:** the fog creeps closer. Lights, wards and fixed problems decide how far.

**Short loop (minutes):** one experiment → one new fact.
**Mid loop (a day):** one or two requests solved → a visible change in the village.
**Long loop (weeks of play):** crack a whole "school" of magic laws → push the fog to a new ring and open a new biome.

## Generated magic laws

The heart of the game. Each world seed generates a hidden **rule set** that governs how things react.

### The building blocks

- **Materials** have hidden **properties** on a few axes. Example axes (renamed per world so you can't memorise them): *Warmth, Weight, Memory, Hunger, Echo*. Each material has values like `Warmth +2, Echo −1`.
- **Conditions** change what happens: time of day, weather, moon phase, vessel (iron pot, glass, bone), order of adding, who is present.
- **Laws** are small, strict rules that combine these. Law templates, filled with generated parameters:
  - *Sum law:* "If total Warmth ≥ 3, the mixture glows."
  - *Opposition law:* "Echo and Memory cancel each other out."
  - *Condition law:* "Hunger only acts at night."
  - *Vessel law:* "Iron mutes the strongest property."
  - *Order law:* "The first ingredient sets the effect, the rest set the strength."
  - *Catalyst law:* "A drop of salt doubles Weight, but only once."
- **Effects** are what villagers care about: purify, bind, reveal, calm, mend, repel, preserve, and so on. Each effect is produced by some property pattern.

A world has maybe 4–6 axes, 20–40 starting materials and 10–20 laws, grouped into **schools** (e.g. "the laws of the well", "the laws of shadows"). Later rings of the fog unlock more materials and harder laws.

### How the player discovers them

- **The bench is a lab.** You choose ingredients, vessel, order and moment, and see the result: colour, smell, sound, effect, side-effects. Results are always consistent: same inputs, same output.
- **The notebook** auto-records raw facts ("Ash + Brine in glass, at dusk → faint glow, smells of iron"). You can pin **theories** ("Ash has Warmth?") and the notebook marks them *untested*, *supported* or *disproved* as new facts come in. You never get told a law directly. You earn it.
- **Instruments** are upgrades that reveal more per experiment: a scale shows Weight, a tuning fork reveals Echo, a candle clock lets you time steps. Buying an instrument feels like a new sense.
- **Villagers leak hints.** The old ferryman knows "iron quiets things". Rumours can be true, half-true or wrong. They tell you where to look, not the answer.
- **Codex pages.** When your recorded facts are enough to *imply* a law, the notebook lets you write it down as a confirmed law. Confirmed laws unlock shortcuts (e.g. predict results without brewing).

### Solvability check (borrowed from Forge's idea)

Forge proves a crime case can be solved from its clues. The same idea here, at world generation:

1. **Generate** a rule set from the seed.
2. **Simulate a bot scientist** that can only do what the player can do: run experiments with the materials and instruments available at each fog ring, and reason from results.
3. **Check:**
   - Every law needed for the ring's requests can be **uniquely identified** from experiments available *before* that ring (no two rule sets explain the same observations).
   - The early requests are solvable with only **starting instruments**.
   - No law is **trivial** (found in 1 experiment) or **hopeless** (needs more than N experiments for the bot).
4. **Reject and reroll** if any check fails. Store the bot's experiment count as a **difficulty score** per world.

Bonus: the bot doubles as a playtest tool and as a hint system ("the next most informative experiment is…").

## Villager requests

Villagers are the reason to experiment. Each request is a **symptom** that maps to one or more effects, plus constraints.

- *"The well tastes of iron."* → purify water, but nothing with Hunger (it's for drinking).
- *"My son's shadow won't follow him."* → bind, needs Memory, must work at dusk.
- *"Something knocks at the barn every night."* → repel *or* reveal. Different answers, different stories.

Design rules:
- **Symptoms, not recipes.** Requests describe a problem in the world's language. Working out which effect is needed is part of the puzzle.
- **Several valid answers.** Any item matching the effect and constraints works. Clever or cheap solutions are rewarded.
- **Consequences.** Side-effects matter. The well is clean, but now the water glows at night, and the miller is scared. Small stories grow out of your choices.
- **Villagers remember.** Trust, debts, secrets and bonds (from Forge's village register) decide who brings what, who pays well and who lies about their problem.
- **Generated, then written.** The occasion type and constraints come from the generator. The lines come from a voice/text bank that Codex fills (see Reuse).

## Fog expansion

The settlement sits in a ring of clear ground. Beyond it: fog.

- **Pushing back:** solved requests, lit lanterns and certain crafted wards add "clarity". Enough clarity opens the next ring of the map.
- **What's out there:** each ring has new materials, ruins with notebook fragments from a previous workshop keeper, new settlers wanting to move in, and dangers.
- **The fog pushes back:** at night it creeps in. Unsolved problems, neglected wards and failed experiments let it gain. Houses go quiet, villagers vanish, material sources are lost.
- **You can lose.** If the fog reaches the workshop, the settlement is gone and the run is over. Things that make it dangerous:
  - Some requests have deadlines. Ignore them and something bad happens that night.
  - Wrong or careless brews can backfire: a fire, a curse, a villager who turns strange.
  - Things come out of the fog at night, and only the right crafted items keep them away.
- **After a loss** (tentative): start a **new seed** with a few **permanent keeper upgrades** (e.g. a better starting instrument, a sturdier ward, one extra notebook tool). That's the current lean, not final. The alternative, kept in reserve: retry the same seed with a partly burned notebook, like Outer Wilds.
- **The fog is a law too.** Late game, you find the fog follows its own generated laws, and the last big puzzle is understanding what it is.

## Progression

What grows, so you always have a small win in reach:

| Track | Examples | Visible win |
|---|---|---|
| **Knowledge** | facts, theories, confirmed laws, schools | notebook pages fill up, laws turn gold |
| **Workshop** | new benches, vessels, instruments, storage, apprentice | the room physically changes |
| **Settlement** | new houses, settlers, trades, lanterns | the village map grows, more lights at night |
| **Map** | fog rings, biomes, ruins | fog lifts, new area |
| **Reputation** | trust per villager and per trade | better requests, rarer rewards |

Rough arc: **Ring 0** (short intro, 1–2 schools, already dangerous) → **Ring 1–3** (new biomes, harder laws, conflicting requests) → **Ring 4+** (the fog's own laws, the late-game layer below).

## Friends and seeds (later)

Solo first. Then:

- **Seeds:** every world is a seed. Share it: same laws, same village, same fog.
- **Compare notebooks:** after you've both played a seed, overlay your notebooks. Who found what, how many experiments it took.
- **Race mode:** same seed, same start, first to confirm all laws of a school wins.
- **Daily/weekly seed** with a leaderboard on experiments-to-solve.
- **Co-op workshop** (much later, reusing Nebelakten's co-op): two keepers, one bench, shared notebook.

## Optional late-game: the automation of ideas

Once you understand matter, you start working with minds. A Factorio-like board, but instead of ore and gears you route **rumours, fears and beliefs** between people.

- **Nodes** are villagers and places (the tavern, the chapel, the market).
- **Ideas** are items: "the fog is alive", "the keeper can fix anything", "iron keeps the dark away".
- **Routes** are relationships and habits. Ideas travel, combine and mutate along them, following their own generated laws (yes, the same discovery system, one level up).
- **Outputs:** a library grows when ideas get written down; a cult grows when fear is concentrated; a ward of belief can hold the fog without any lanterns.

This stays optional and comes last. It only works if the core loop is already fun.

## Reuse from existing repos

**Copy, don't share packages.** Same approach Forge already used for Nebelakten's lighting.

### From Forge

- **`src/welt`** (best starting point): small Phaser village, Nebelakten lighting already wired in, residents on schedules, generated village map on a grid that can grow. About a day of copying and renaming. The growable grid fits fog rings directly.
- **`src/village` register:** villagers with secrets, lies and bonds → trust, debts and who brings which request.
- **Voice system:** picks dialogue lines by situation and character. The text bank is German (which we keep) and murder-themed, so it needs new occasions: *brings a problem, describes a symptom, tries the item, reports a side-effect, gossips, pays, complains, thanks*. Codex can write these.
- **Solvability mindset + playtest bots:** the model for the bot scientist above.

### From Nebelakten

- Lighting and fog rendering, real-time day/night clock, weather.
- Input handling, menus, save system.
- Daily routines for NPCs.
- Co-op networking (only for the friends phase).
- **Leave behind:** combat, paths/sequences, hand-built maps, and all art assets (the style stays pixel art, but everything is drawn new).

### New in this repo

- Magic law generator + solvability checker (pure JS/TS, no Phaser, fully testable).
- Bench/experiment UI and the notebook.
- Request generator.
- Fog ring logic.

## First prototype — milestones

Goal of the prototype: **prove that discovering generated laws is fun on its own**, before any village or fog.

1. **M0 – Law generator (code only).** Seeded generator for axes, materials and 5–8 laws from 3–4 templates. CLI prints a world. Unit tests: same seed, same world.
2. **M1 – Bot scientist + solvability check.** Bot runs experiments, checks every law is uniquely identifiable, rejects bad worlds, prints a difficulty score. Run 1,000 seeds, look at the distribution.
3. **M2 – Bench in the browser.** Ugly but playable: pick 2–3 ingredients + vessel + time of day, press "brew", see the result. Results come from the generator.
4. **M3 – Notebook.** Auto-logged facts, pin theories, mark them supported/disproved. Confirm a law when the facts imply it.
5. **M4 – Three requests.** Hard-coded villager requests that need specific effects. Solving them shows a tiny "village grew" message. **Playtest yourself here:** is it fun to crack a fresh seed? If not, tune laws before going further.
6. **M5 – Into the world.** Copy Forge's `src/welt` and Nebelakten's lighting/clock (code only, placeholder pixel art). Workshop building in a village, a real-time day cycle, a fog edge that moves when requests are solved and creeps in at night. Losing is possible from here on.
7. **M6 – Voices.** Copy the village register and voice system, add the new request occasions (Codex writes lines). Villagers bring generated requests.

After M6: first fog ring, instruments, save/load, then show it to a friend with a seed.

## Open questions

- **Permanent upgrades: keep or not?** Current lean is yes (new seed + upgrades). Decide which upgrades, and whether they make the game too easy over time.
- **How long is a run?** A few evenings or weeks of play before the fog wins or you crack the world?
- **What is the fog?** Needs a creepy answer that fits the generated-laws idea, decided before Ring 4 content.
