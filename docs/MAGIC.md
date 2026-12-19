# The Last Workshop — Magic as Physics

*Design doc · draft 2 · 2026-12-19 · companion to [CONCEPT.md](../CONCEPT.md)*

This document specifies the magic system in full: what matter is made of, which laws can exist, how a world's laws are generated from a seed, how the player discovers them, how we prove a world is solvable, how magic hurts you, how it becomes fog lamps and combat, and how the system grows from the first evening to the last ring of fog. It is written to be built from: the last part maps every concept to code for M0 and M1.

In-game text is German. Code, docs and identifiers stay English. German strings in this doc are examples for tone, not final copy.

---

## Contents

1. [Design goals](#1-design-goals)
2. [The universe in one page](#2-the-universe-in-one-page)
3. [Matter: axes, materials, tags](#3-matter-axes-materials-tags)
4. [The experiment](#4-the-experiment)
5. [The brewing pipeline](#5-the-brewing-pipeline)
6. [Law catalogue](#6-law-catalogue)
7. [Conditions](#7-conditions)
8. [Effects, forms and side-effects](#8-effects-forms-and-side-effects)
9. [Observation: what the player perceives](#9-observation-what-the-player-perceives)
10. [Knowledge: facts, theories, laws, schools](#10-knowledge-facts-theories-laws-schools)
11. [Hints: villagers, ruins, the previous keeper](#11-hints-villagers-ruins-the-previous-keeper)
12. [Danger and backfires](#12-danger-and-backfires)
13. [Procedural generation per seed](#13-procedural-generation-per-seed)
14. [Solvability: the bot scientist](#14-solvability-the-bot-scientist)
15. [Scaling: from Ring 0 to the late game](#15-scaling-from-ring-0-to-the-late-game)
16. [The fog's laws](#16-the-fogs-laws)
17. [Fog lamps and the garden](#17-fog-lamps-and-the-garden)
18. [Combat: physics as damage](#18-combat-physics-as-damage)
19. [Beyond matter: the same engine for ideas](#19-beyond-matter-the-same-engine-for-ideas)
20. [General Knowledge: what holds in every world](#20-general-knowledge-what-holds-in-every-world)
21. [A worked example](#21-a-worked-example)
22. [Implementation guide (M0, M1)](#22-implementation-guide-m0-m1)
23. [Tuning numbers](#23-tuning-numbers)
24. [Open questions](#24-open-questions)

---

## 1. Design goals

| # | Goal | What it means for the system |
|---|------|------------------------------|
| G1 | **Magic is physics** | Strict, deterministic, compositional. Same inputs, same output, always. No dice rolls inside a brew. |
| G2 | **Hidden but fair** | Laws are never told. Every law that matters can be uniquely inferred from experiments the player can actually do at that point. The bot proves it. |
| G3 | **Every experiment teaches** | Every brew narrows the space of possible worlds. The notebook shows that narrowing, so even a failure is a visible win. |
| G4 | **Depth through composition, not volume** | A few simple templates that interact in a fixed pipeline create deep behaviour. A player who understands the pipeline can predict brews they have never made. |
| G5 | **New every seed** | Names, senses, values, laws, effect recipes: all regenerated. What carries over is the *grammar* (section 20), never the *vocabulary*. |
| G6 | **Dangerous and readable** | Magic can burn the workshop, curse a villager or call the fog. Every danger has warning signs that a careful keeper can read. |
| G7 | **Scales for a long time** | The same engine supports 3 axes and 6 materials in the first hour and compound chains, fog laws and idea networks in the late game. |
| G8 | **Testable** | The whole system is a pure function library with no rendering. Generation, brewing, observation and the bot run in Node tests. |

**Anti-goals.** No wiki-able recipes. No "mix everything" brute force that beats thinking (ingredients cost, brews take time, and blind mixing is dangerous). No law that only exists to be obscure. No hidden randomness the player cannot account for.

---

## 2. The universe in one page

```
MATERIAL  = a vector on the world's AXES  +  TAGS  (+ state: fresh / aged / processed)
EXPERIMENT = ordered INGREDIENTS (with doses)  +  PROCESS per step  +  VESSEL  +  CONDITIONS
BREW      = the EXPERIMENT run through the PIPELINE, where LAWS fire in fixed stages
RESULT    = final ESSENCE vector  →  EFFECT (+ potency, form, duration)  +  SIDE-EFFECTS  +  DANGER
OBSERVATION = what the keeper's senses and instruments report about the RESULT (coarse, lossy)
KNOWLEDGE = FACTS (observations)  →  THEORIES (law-shaped guesses)  →  CONFIRMED LAWS  →  SCHOOLS
```

Everything the player does is: choose an experiment, read the observation, update the notebook. Everything the game does is: run the pipeline, then make the observation lossy in a well-defined way.

---

## 3. Matter: axes, materials, tags

### 3.1 Axes

An **axis** is a fundamental property of matter in this world. Every axis is **bipolar**: it runs from −3 to +3, and the two poles are named separately.

- **Per world:** 4–6 axes at full game. Ring 0 uses only 3 of them; the others are dormant (materials have values on them, but no law or observation exposes them yet; see 15.2).
- **Value range:** integers −3..+3 on materials. Mixtures can go beyond (−9..+9) before stability rules bite.
- **Hidden archetype:** each axis is drawn from an **archetype pool**. The archetype decides the axis's *thematic role* (which effects it tends to feed, which side-effects it causes), so requests can make sense. The player never sees the archetype name; they see a generated German name.

**Archetype pool (v1, 12 archetypes):**

| Archetype | Positive pole flavour | Negative pole flavour | Tends to feed effects | Typical side-effects when strong |
|---|---|---|---|---|
| HEAT | glow, burning, fever | frost, numbness | mend, repel | scorch marks, fever dreams |
| WEIGHT | heaviness, binding to ground | lightness, drifting | bind, anchor | things sink, floors creak |
| MEMORY | remembering, holding shape | forgetting, dissolving | reveal, preserve | people recall things that never happened |
| HUNGER | drawing in, consuming | giving off, sating | purge, lure | attracts fog, animals follow you |
| ECHO | repetition, resonance | silence, deadening | reveal, call | voices at night, sounds repeat |
| LIGHT | brightness, exposure | shadow, concealment | reveal, ward | shadows move wrong |
| ROT | decay, change | stasis, preservation | purge, preserve | mould, sweet smell |
| TIDE | flowing, wetness | drought, dryness | purify, calm | dampness, things drip |
| BLOOD | life, kinship | bloodlessness, strangeness | mend, bind | villagers become possessive / cold |
| DREAM | sleep, visions | waking, sharpness | calm, reveal | sleepwalking, shared dreams |
| BONE | structure, hardness | softness, pliancy | anchor, mend | stiffness, brittle tools |
| THRESHOLD | opening, passage | closing, sealing | open, ward | doors won't stay shut |

A world draws 4–6 archetypes with constraints (at least one of {LIGHT, ECHO, MEMORY} so "reveal" exists; at least one of {TIDE, ROT, HUNGER} so "purify/purge" exists; never both HEAT and LIGHT *and* DREAM in Ring 0, to keep the first senses distinct).

**Per-world naming.** Each axis gets two pole names from a German name bank keyed by archetype, with deliberate ambiguity: HEAT might be *Glut / Reif* in one world and *Fieber / Starre* in another. Some names are drawn from a *neutral* bank (*Nachhall*, *Schwere*, *Sog*, *Fahl*) so the archetype can't be read off the name with certainty. The notebook uses these names once the player has "named" an axis (see 10.5).

### 3.2 Sensory channels

Each axis is bound to exactly **one sensory channel** per world, and channels are shuffled per seed. This is how an axis becomes observable without instruments.

| Channel | What the keeper perceives | Coarse bins (no instrument) |
|---|---|---|
| COLOUR | hue of the mixture (pole → hue family) | none / tinted / deep, plus which of the two hues |
| GLOW | light given off | dark / faint / bright (sign = warm vs cold light) |
| SOUND | hum, hiss, ringing | silent / murmur / loud (sign = high vs low) |
| SMELL | odour | none / faint / strong (sign = sweet vs acrid) |
| HEAT | temperature of the vessel | — / warm-cool / hot-cold |
| TEXTURE | consistency | thin / normal / thick, or grainy vs smooth |
| MOTION | bubbling, creeping, stillness | still / stirring / churning (sign = rising vs sinking) |
| SHADOW | how the brew's shadow behaves | normal / offset / wrong (sign = longer vs shorter) |

Rules:
- Channels are **lossy on purpose**: bins collapse |v| ∈ {0}, {1–2}, {3+} (tunable). So "faint glow" means 1 or 2, and the player has to design experiments to tell them apart.
- One channel per axis, never two axes on the same channel (a world has ≤ 8 axes; the pool has 8 channels).
- **Masking:** a strong value on one channel can mask a neighbouring one (a *loud* brew makes a *faint smell* unreadable, reported as "überdeckt"). Masking pairs are fixed in the grammar (SOUND masks SMELL, GLOW masks COLOUR, MOTION masks TEXTURE), so experienced players plan around them.

### 3.3 Instruments

Instruments sharpen or extend perception. Each instrument binds to a **channel**, not an axis, so the player still has to work out which axis it measures in this world.

| Instrument (German) | Channel | Reveals |
|---|---|---|
| Waage (scale) | TEXTURE / MOTION | exact value of that channel's axis |
| Stimmgabel (tuning fork) | SOUND | exact value |
| Rauchglas (smoked glass) | GLOW / COLOUR | exact value, also unmasks colour |
| Thermometer aus Quecksilber | HEAT | exact value |
| Riechsalz (smelling salts) | SMELL | exact value, unmasks smell |
| Schattenuhr | SHADOW | exact value |
| Kerzenuhr (candle clock) | — | lets the player time steps, enabling timing experiments (7.7) |
| Prisma | — | splits a mixture into its *pre-law* sum and *post-law* result for one stage, once per day (late, very strong) |
| Spiegel des Vorgängers | — | shows the trace of one fired law without naming it ("etwas hat hier eingegriffen") |
| Nebelkompass | FOG axis | the late-game instrument for the hidden axis (section 16) |

Without an instrument a channel gives coarse bins; with it, an exact integer. (Decided: the player never sees numbers except through instruments, and after naming an axis, 10.5, values read from instruments are shown with the pole name.) Buying an instrument immediately re-evaluates past facts at higher precision only if the experiment is re-run (old facts stay coarse), which nudges the player to re-run key experiments, a small satisfying moment.

### 3.4 Materials

A **material** is a sparse vector plus tags:

```
Aschenmoos   { HEAT +2, ROT −1 }      tags: organic, ash        ring 0, source: Moorrand
Brunnensalz  { TIDE +1, MEMORY +2 }   tags: salt                ring 0, source: Brunnen
Rostnagel    { WEIGHT +2 }            tags: metal               ring 0, source: Schmiede
Krähenfeder  { ECHO −2, LIGHT −1 }    tags: organic, fogtouched ring 1, source: Nebelrand
```

- **Sparsity:** 1–3 non-zero axes; most have 2. Single-axis "pure" materials are rare and valuable (they are the player's measuring sticks).
- **Range:** each component −3..+3, with |v|=3 rare.
- **Dormant components:** a material may carry values on axes that are dormant in early rings. They do nothing observable until the axis wakes, then old materials suddenly behave differently. This is a feature: the world turns out to be bigger than you thought.
- **Rarity and cost:** common (village), uncommon (fog edge), rare (ruins, trade, rewards). Cost is in coin, time to gather, or danger.
- **Freshness:** some materials **age** (tag `perishable`): each day changes a component by a rule (see Decay law, 6.4). Fresh vs aged is a material state the player can exploit.

### 3.5 Tags

Tags are categorical traits that laws can key on. They are visible to the player in part: **surface tags** are visible from the start (metal, liquid, organic), **hidden tags** must be inferred (fogtouched, hollow, sacred).

v1 tag set: `metal`, `salt`, `ash`, `organic`, `liquid`, `living`, `bone`, `glass`, `perishable`, `fogtouched` (hidden), `hollow` (hidden), `sacred` (hidden), `twin` (hidden, comes in pairs).

---

## 4. The experiment

An experiment is everything the keeper chooses before pressing *Brauen*:

```
Experiment {
  steps: [ { material, dose: 1..3, process: none|grind|burn|steep|distil|freeze|bury|moonlight } ]  // ordered, 1..4 (5 late)
  vessel: iron_pot | glass_flask | clay_bowl | bone_cup | copper_kettle | ...
  heat: none | low | high
  stir: none | sunwise | widdershins
  wait: 0 | short | long             // only with candle clock
  conditions: { time_phase, weather, moon, fog_density, location, present }  // partly chosen by waiting, partly by world state
}
```

- **Choosable directly:** steps, doses, processes, vessel, heat, stir, wait.
- **Choosable by waiting:** time phase (dawn, day, dusk, night), weather (you wait for rain), moon (you wait days).
- **Choosable by moving:** location (bench, fog edge, graveyard, well; needs a portable kit).
- **Choosable socially:** who is present (invite a villager to the workshop).
- **Not choosable:** fog density (it's whatever the night brings), which is why fog laws are late and hard.

**Cost of an experiment:** ingredients consumed, in-game minutes (a brew takes 10–30 min of the day clock), and risk. This is what keeps experimentation deliberate in a real-time day.

**Test doses (Probe).** Any experiment can be run as a *probe*: one drop of each, tiny vessel. A probe halves all values (rounded toward zero) before stability, so it almost never backfires, but it loses resolution (a 1 becomes 0 and disappears). Classic trade-off between safety and information.

---

## 5. The brewing pipeline

This is the core of "magic is physics". Every brew runs the same stages in the same order. Laws are attached to exactly one stage. Within a stage, laws fire in a fixed priority order generated per world (visible in the trace, inferable by the player).

```
 ┌───────────┐  ┌──────────┐  ┌────────────┐  ┌──────────────┐  ┌───────────┐  ┌──────────┐  ┌───────────┐  ┌───────────┐
 │1 PREPARE  │→ │2 MIX     │→ │3 INTERACT  │→ │4 ENVIRONMENT │→ │5 CATALYSE │→ │6 STABILITY│→ │7 RESOLVE  │→ │8 MANIFEST │
 │processes, │  │doses,    │  │opposition, │  │vessel, time, │  │tag-keyed  │  │capacity,  │  │effect,    │  │observation│
 │freshness  │  │order,    │  │resonance,  │  │weather, moon,│  │multipliers│  │volatility,│  │potency,   │  │channels,  │
 │           │  │first/last│  │transmute,  │  │fog, location,│  │once-only  │  │backfire   │  │form, side-│  │masking,   │
 │           │  │          │  │compounds   │  │presence      │  │           │  │           │  │effects    │  │instruments│
 └───────────┘  └──────────┘  └────────────┘  └──────────────┘  └───────────┘  └──────────┘  └───────────┘  └───────────┘
```

### Stage 1 — PREPARE
Each step's material is transformed by its process and its freshness. Output: one vector per step. Example: *burning* might move all MEMORY into HEAT in this world (Process law).

### Stage 2 — MIX
Steps are combined into a single **essence** vector `E` by dose-weighted sum: `E = Σ dose_i · v_i`. Order laws act here (first ingredient sets the *aspect*, last ingredient *seals*, etc.). The mix also records the **aspect** (the dominant axis of step 1 by default) and the **tag multiset**.

### Stage 3 — INTERACT
Laws that relate axes and materials to each other: opposition (cancel), resonance (amplify), transmutation (convert), dominance, compounds (specific pairs create something new). This is where most "aha" moments live.

### Stage 4 — ENVIRONMENT
The vessel, heat, stirring, time, weather, moon, fog, location and presence modify `E`. Condition laws can also gate other laws ("only at night") by switching them on or off; gating is evaluated here but takes effect in the gated law's own stage (the engine pre-computes active laws before stage 1, see 22.4).

### Stage 5 — CATALYSE
Tag-keyed multipliers that fire once per brew: "a salt doubles WEIGHT, once". Catalysts are separate from interaction so their "only once" rule is clean and learnable.

### Stage 6 — STABILITY
Compute **magnitude** `M = Σ |E_a|` and **volatility** (from law outputs, opposing pairs at high values, and certain tags). Compare against the vessel's **capacity**. Above capacity → backfire (section 12). Near capacity → warning signs (always shown, never silent).

### Stage 7 — RESOLVE
Map `E` to an **effect** via the world's **effect signatures** (section 8), compute **potency** (how strong), **duration**, **form** (from vessel, process and texture axis) and **side-effects** (strong secondary axes).

### Stage 8 — MANIFEST
Turn the result into an **observation**: per channel bins or exact values, masking, the effect's visible sign (if any), side-effect hints, warnings. This is all the player ever sees.

**Why fixed stages matter.** They make the system *compositional*: once a player knows two laws and their stages, they can predict their combination. They also make the bot tractable, and they give the notebook a shape: every confirmed law lands on a stage in the *Ordnung der Dinge* page (a pipeline diagram that fills in as you learn).

---

## 6. Law catalogue

A **law** = a **template** + **parameters** + **scope** (ring, school, priority). Templates are the fixed grammar of the universe; parameters are generated per world. Each template below lists its stage, parameters, a German example statement as it would appear once confirmed, difficulty weight (1 easy – 5 hard), and the ring from which it can appear.

### 6.1 PREPARE templates

| Template | Params | Behaviour | Example (confirmed) | Diff | Ring |
|---|---|---|---|---|---|
| **Process shift** | process, from axis, to axis, ratio | Process moves value between axes | „Verbranntes vergisst: Erinnerung wird zu Glut." | 2 | 1 |
| **Process invert** | process, axis | Process flips sign of one axis | „Gefrorenes kehrt den Sog um." | 3 | 1 |
| **Process extract** | process, axis | Process keeps only one axis, drops others | „Destillieren lässt nur das Licht übrig." | 2 | 2 |
| **Process amplify** | process, tag, factor | Process multiplies a material with tag | „Gemahlene Knochen wirken doppelt." | 2 | 1 |
| **Decay** | tag/material, axis, delta per day, floor | Material state changes with age | „Aschenmoos verliert jeden Tag an Glut, bis nichts bleibt." | 3 | 2 |
| **Ripening** | material, axis, delta per day, ceiling | Opposite of decay: some things gain | „Brunnensalz wird mit den Tagen erinnernder." | 3 | 2 |

### 6.2 MIX templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Additive base** *(always on, invariant)* | — | `E = Σ dose · v` | (never written; it's the grammar) | — | 0 |
| **First sets aspect** | — | Effect family comes from step 1's dominant axis; rest only add strength | „Das Erste bestimmt, was geschieht. Der Rest nur, wie stark." | 3 | 1 |
| **Last seals** | axis | Last step's value on axis is doubled, others' halved | „Das Letzte versiegelt den Schatten." | 3 | 2 |
| **Dose ceiling** | material or tag, max dose | Extra doses beyond N add nothing | „Mehr als zwei Löffel Salz nützen nichts." | 2 | 1 |
| **Ratio** | material A, material B, ratio, bonus axis, bonus | Exact ratio grants bonus | „Zwei Teile Moos auf ein Teil Asche: dann hält es." | 4 | 3 |
| **Parity** | tag, axis | Odd count of tag flips axis | „Ungerade Zahl an Federn kehrt das Echo." | 4 | 3 |
| **Crowding** | n | With more than n steps, the weakest step is ignored | „Bei mehr als drei Zutaten schweigt die schwächste." | 3 | 2 |

### 6.3 INTERACT templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Threshold** | axis, op, value, consequence | If `E_a` crosses threshold, a consequence fires (a sign, a flag for resolve, or a vector change) | „Ab drei Glut beginnt es zu leuchten." | 1 | 0 |
| **Opposition** | axis A, axis B, rate | A and B cancel each other `min(|A|,|B|)·rate` | „Nachhall und Erinnerung löschen einander." | 2 | 0 |
| **Resonance** | axis A, axis B, factor | If both share sign, both amplified | „Sog und Schwere schaukeln einander auf." | 2 | 1 |
| **Transmutation** | axis A, axis B, trigger (axis/tag/condition), ratio | A becomes B when trigger present | „In Gegenwart von Salz wird Fäulnis zu Licht." | 3 | 2 |
| **Dominance** | — or axis | The strongest axis suppresses the weakest non-zero axis to 0 | „Das Stärkste verschluckt das Schwächste." | 3 | 1 |
| **Compound** | material A, material B, result material | A specific pair fuses into a new emergent material with its own vector and tags | „Rostnagel und Krähenfeder werden zu Schwarzeisen." | 3 | 2 |
| **Antipathy** | tag A, tag B | Two tags refuse to mix: one side is ignored (generated which) | „Metall und Lebendiges meiden einander." | 2 | 1 |
| **Mirror** | axis | The axis is replaced by its absolute value (no negative possible) | „Im Echo gibt es kein Schweigen, nur Lautstärke." | 4 | 3 |
| **Chain** | law X, law Y | Law Y only fires if law X fired | „Erst wenn es leuchtet, wird das Licht zu Wärme." | 5 | 3 |

**Compounds deserve special mention:** they are how the crafting shop gets deep. A compound result is a *new material* the player can bottle and reuse as an ingredient. Recursive crafting chains (brew → compound → ingredient in a later brew) are the long-tail content of the shop (see 15.4).

### 6.4 ENVIRONMENT templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Time gate** | law or axis, phases | Law/axis only active in given phases | „Der Sog wirkt nur nachts." | 2 | 0 |
| **Time shift** | phase, axis, delta | Phase adds/removes on axis | „In der Dämmerung kommt Schatten hinzu." | 1 | 0 |
| **Vessel mute** | vessel, rule (strongest / axis / tag) | Vessel sets something to 0 | „Eisen bringt das Stärkste zum Schweigen." | 2 | 1 |
| **Vessel amplify** | vessel, axis, factor | Vessel multiplies an axis | „Glas verstärkt das Licht." | 1 | 1 |
| **Vessel memory** | vessel, axis | Vessel keeps a residue of the previous brew's axis (+1 or −1) until cleaned | „Der Knochenbecher vergisst nichts." | 4 | 2 |
| **Heat law** | heat level, axis, delta / invert | Heat changes an axis | „Wer kocht, treibt das Wasser aus." | 1 | 1 |
| **Stir law** | direction, rule | Sunwise / widdershins invert or swap axes | „Gegen die Sonne gerührt, kehrt sich die Schwere um." | 3 | 2 |
| **Weather law** | weather, axis/law, effect | Rain, fog, storm, frost, clear | „Bei Regen fließt mehr." | 2 | 2 |
| **Moon law** | moon phase, axis/law, effect | 4 phases over ~8 days | „Bei Neumond schweigt das Blut." | 3 | 2 |
| **Location law** | place, axis/law | Brewing at the well, graveyard, fog edge | „Am Brunnen erinnert sich alles." | 3 | 2 |
| **Presence law** | villager trait, axis/law | Who is in the room | „Wo ein Lügner zusieht, kehrt sich das Licht um." | 4 | 3 |
| **Wait law** | wait length, axis, delta | Letting it stand changes it | „Was lange steht, wird schwer." | 2 | 2 |
| **Fog law** | fog density, axis/law | See section 16 | „Je dichter der Nebel, desto hungriger." | 5 | 4 |

### 6.5 CATALYSE templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Catalyst** | tag, axis, factor, once | First occurrence of tag multiplies axis | „Ein Körnchen Salz verdoppelt die Schwere, aber nur einmal." | 2 | 1 |
| **Inhibitor** | tag, axis | Tag sets axis to 0 | „Asche erstickt die Glut." | 1 | 1 |
| **Spark** | tag, required axis min | Tag only acts if axis already ≥ value | „Eisen weckt nur, was schon wach ist." | 3 | 2 |
| **Exhausted catalyst** | tag, factor, decays per use per day | Catalysts weaken with repeated use in a day | „Das Salz wird müde." | 4 | 3 |

### 6.6 STABILITY templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Capacity** *(always on)* | per vessel | `M > capacity` → backfire | „Glas trägt nicht mehr als sechs." | 1 | 0 |
| **Volatile pair** | axis A, axis B, threshold | Both strong with opposite sign → volatility + backfire type | „Glut und Reif zugleich zerreißen das Gefäß." | 2 | 1 |
| **Taboo** | material pair or tag pair | Specific combination always backfires with a curse | „Knochen und Brunnenwasser: niemals." | 2 | 1 |
| **Unstable tag** | tag, volatility | Tag adds volatility | „Federn machen alles unruhig." | 2 | 1 |
| **Fog call** | axis, threshold, phases | Brew strongly on axis at given phases attracts fog (see 12.4) | „Hunger in der Nacht ruft." | 3 | 1 |

### 6.7 RESOLVE templates

| Template | Params | Behaviour | Example | Diff | Ring |
|---|---|---|---|---|---|
| **Effect signature** *(always on)* | effect, region in axis space | See section 8 | „Was leuchtet und nicht fault, läutert." | 2 | 0 |
| **Form law** | vessel/process/axis, form | Decides tincture/powder/salve/smoke/ward object | „Was im Ton gebrannt wird, wird zu Pulver." | 1 | 0 |
| **Duration law** | axis, scale | An axis sets duration of the effect | „Die Schwere hält das Gebräu fest: es wirkt länger." | 2 | 1 |
| **Side-effect law** | axis, threshold, side-effect | Strong secondary axis → side-effect | „Zu viel Nachhall, und das Haus spricht nachts." | 1 | 0 |
| **Exception** | law X, condition, override | Overrides another law under a condition | „Nur bei Vollmond löscht sich nichts." | 5 | 3 |

### 6.8 Law properties every template must define

For the generator, engine, bot and notebook, every template module provides:

- `stage` and default `priority`
- `difficulty` weight and `minRing`
- `generate(rng, world, ring)` → params or `null` (if this world can't support it)
- `apply(state, params, ctx)` → mutates the brew state, appends to trace
- `paramSpace(world)` → enumerates *all* parameter values the template could have in this world (for the solver)
- `describe(params, locale)` → German statement for the codex (`de`) and an English debug line (`en`)
- `theorySlots` → which notebook theory form maps to it (10.3)
- `rumour(params, rng, distortion)` → villager hint text (11.1)
- `relevance(world)` → which effects/requests this law can influence (for validation)

---

## 7. Conditions

Conditions are inputs the keeper only partly controls. They are what turns a puzzle bench into a living world.

### 7.1 Time of day
Four phases on the real-time clock: **Morgengrauen**, **Tag**, **Abenddämmerung**, **Nacht**. Time laws are the first conditions the player meets (Ring 0 has at most one). They force planning: "I need to brew this at dusk."

### 7.2 Weather
**Klar, Regen, Sturm, Frost, Dunst** (low mist, not the Fog). Weather follows a seeded forecast; a barometer upgrade reveals tomorrow. Weather laws start in Ring 2.

### 7.3 Moon
Four phases on an 8-day cycle (2 days each): **Neumond, zunehmend, Vollmond, abnehmend**. Moon laws make some recipes possible only every few days, which creates natural deadlines and preparation (stockpile a brew at full moon).

### 7.4 Fog density
**Dünn, dicht, erdrückend.** Not controllable, rises at night and when the settlement weakens. Fog laws are late-game (section 16), but fog density is observable from Ring 0 (it affects the world, not magic, until Ring 4). Early players may notice "anomalies" on foggy nights: this is deliberate foreshadowing.

### 7.5 Vessels
Each vessel has **capacity** (stability), a **form bias** and 0–2 vessel laws.

| Vessel | Capacity | Form bias | Notes |
|---|---|---|---|
| Tonschale (clay bowl) | 5 | powder/salve | starting vessel, neutral |
| Eisentopf (iron pot) | 8 | tincture | often has a mute law |
| Glaskolben (glass flask) | 6 | tincture | often amplifies a visual axis; shows colour clearly (no masking) |
| Kupferkessel | 9 | smoke | late, strong heat interaction |
| Knochenbecher | 4 | ward object | vessel memory, dangerous, potent |
| Silberschale | 7 | — | late, often immune to one law |

Vessel *laws* are generated; capacities and form biases are fixed (grammar), so players can transfer that knowledge across seeds.

### 7.6 Order
Order matters only through MIX laws (first sets aspect, last seals, crowding) and through **process per step**. Without such laws, order is irrelevant, which is itself a discoverable fact ("in dieser Welt ist die Reihenfolge egal").

### 7.7 Timing and waiting
With the candle clock, a step can have a **wait** (short/long) before the next step. Wait laws act on the partial mixture at that point, which allows *staged* brewing in the late game (e.g. let the first two settle, then add the third so the catalyst sees a different mixture).

### 7.8 Location and presence
Brewing away from the bench (needs the *Reisekoffer*) or with a villager present. These are late, social and narrative: a request might only be solvable by brewing at the graveyard with the widow present.

---

## 8. Effects, forms and side-effects

### 8.1 Effects
Effects are what villagers need. v1 effect list (17), each with a German name and the archetypes it thematically draws on:

| Effect | German | Typical use | Thematic archetypes |
|---|---|---|---|
| purify | Läutern | water, food, air | TIDE, LIGHT, ROT− |
| bind | Binden | shadows, spirits, broken things | WEIGHT, BLOOD, MEMORY |
| reveal | Enthüllen | hidden things, lies, paths in fog | LIGHT, ECHO, MEMORY |
| calm | Besänftigen | fear, animals, storms | DREAM, TIDE, HEAT− |
| mend | Heilen | wounds, tools, walls | BLOOD, BONE, HEAT |
| repel | Abwehren | things at night | HEAT, LIGHT, THRESHOLD− |
| preserve | Bewahren | food, bodies, memories | ROT−, MEMORY, BONE |
| lure | Locken | fish, lost animals, … other things | HUNGER, ECHO |
| anchor | Verankern | houses near fog, people who drift | WEIGHT, BONE |
| open | Öffnen | locks, sealed ruins, passages | THRESHOLD, TIDE |
| seal | Versiegeln | doors, wells, graves | THRESHOLD−, WEIGHT |
| purge | Austreiben | rot, curses, possession | ROT, HUNGER |
| forget | Vergessen | grief, guilt, witnesses | MEMORY− |
| quicken | Beleben | plants, the sick, the dead (?) | BLOOD, ROT |
| silence | Verstummen | voices, bells, echoes | ECHO− |
| ward | Bannen | fog, at the settlement edge, lamps | LIGHT, THRESHOLD−, special |
| sever | Trennen | bonds, curses tied to a person, linked creatures | BLOOD−, THRESHOLD, BONE− |

Ring 0 uses 4–5 effects; full game all 17. Effect ids in code: `purify, bind, reveal, calm, mend, repel, preserve, lure, anchor, open, seal, purge, forget, quicken, silence, ward, sever` (shared with the villager/request format).

### 8.2 Effect signatures
Each world generates a **signature** per effect: a small region in axis space, written as a conjunction of 1–3 conditions on the *final* essence.

```
Läutern   := TIDE ≥ +2  ∧  ROT ≤ 0
Enthüllen := LIGHT ≥ +2 ∧ |ECHO| ≥ 1
Binden    := WEIGHT ≥ +2 ∧ MEMORY ≥ +1
Bannen    := LIGHT ≥ +3 ∧ THRESHOLD ≤ −2 ∧ HUNGER ≤ 0
```

Rules for generation:
- **Primary condition** always on a thematically matching axis (from the table above, mapped through this world's archetypes), so requests feel right ("purify water needs the *flowing* property").
- **Secondary conditions** may be on any axis, generated.
- **Ward first:** *ward* always has the highest precedence, so a lamp fuel is never overridden by another effect. Each effect gets its own primary pole (no two effects share a primary pole).
- **Disjoint or prioritised:** if a brew matches two signatures, the one with the higher **precedence** wins (precedence generated, constant per world, discoverable). The other may appear as a side-effect "Nachklang" at half potency.
- **Reachability:** every effect needed for a ring must be reachable with that ring's materials and laws (validated, section 13).
- **No effect** if nothing matches: the brew is "inert" (*träge*), still informative.

### 8.3 Potency, duration
- **Potency** = how far `E` is past the primary threshold, clamped 1..5 (*schwach, ordentlich, stark, mächtig, ungeheuer*). Requests can require a minimum.
- **Duration** = base by effect + Duration law, in days. A ward that lasts 1 night vs 5 nights matters a lot for fog management.

### 8.4 Forms
Forms decide *how* an item is used: **Tinktur** (drink), **Pulver** (scatter), **Salbe** (apply), **Rauch** (burn now, immediate), **Bannding** (ward object, hung or buried). Form comes from vessel bias, process, and the TEXTURE-channel axis. Requests often constrain form ("for the well" → tincture or powder, never smoke).

### 8.5 Side-effects
Any axis with |E| ≥ side-threshold (default 3) that is *not* part of the effect's signature produces a side-effect from that axis's archetype table (3.1). Side-effects are the source of **consequences** in the village: the cleaned well that glows at night. They are deterministic, so a careful keeper can design them away (or use them on purpose: a side-effect of one request can solve another).

---

## 9. Observation: what the player perceives

### 9.1 The observation record
Every brew produces exactly one observation, logged automatically:

```
Observation {
  channels: { COLOUR: {bin|exact, sign}, GLOW: ..., ... }   // only channels of awake axes
  masked: [SMELL]                                             // what couldn't be read
  effectSign: "die Flüssigkeit wird klar und kalt" | null     // visible sign of the effect, if any
  effectName: null | "Läutern"                                // only after the effect is "known" (10.6)
  potencyHint: "schwach" | ...                                // only with the right instrument or known effect
  form: "Tinktur"
  sideHints: ["ein leises Flüstern, wenn man sich abwendet"]
  warnings: ["das Glas knistert"]                             // near capacity
  backfire: null | { type, text }
  traceHints: []                                              // from Spiegel des Vorgängers
}
```

### 9.2 Coarseness is the puzzle
Observations are deliberately lossy: bins, masking, unknown effect names. Most of the skill is choosing experiments that disambiguate *despite* the loss: using pure materials as references, adding one ingredient at a time, using probes, changing only one condition. This is the scientific method as gameplay, and the notebook's *Vergleich* view (two facts side by side, differences highlighted) supports it directly.

### 9.3 Description text
Observations are rendered in German by a small grammar: channel × bin × sign → phrase bank, with variation per world. Example:

> *Der Sud färbt sich tief rostrot. Ein schwaches Summen, tief. Riecht süßlich, kaum merklich. Das Glas wird warm. Als du dich abwendest, glaubst du, deinen Namen zu hören.*

The notebook stores the structured record; the prose is only the presentation, so theories evaluate against structure, never text.

---

## 10. Knowledge: facts, theories, laws, schools

The notebook is the real inventory (Pillar 1). It has five layers.

### 10.1 Facts
Auto-logged observations with their full experiment. Immutable. Tagged with the instruments active at the time (precision). Facts can be starred, grouped and compared.

### 10.2 Version space (hidden, but drives everything)
Internally, the game keeps for the player the same thing the bot keeps (section 14): the **set of possible worlds consistent with all facts so far**, restricted to the current ring's structure. It never shows this directly. It shows its *consequences*: theory statuses, how many materials are "fully understood", and a per-law *certainty* that only increases.

### 10.3 Theories
The player pins theories by picking a **theory form** and filling slots from dropdowns (axes, materials, tags, conditions, vessels). Forms mirror the templates without naming them:

- „___ hat ___ (positiv / negativ / keins)." → material property
- „___ und ___ löschen einander aus." → opposition
- „Nur bei ___ wirkt ___." → time / weather / moon gate
- „Im ___ wird ___ stärker / schwächer / still." → vessel
- „Das erste Ding bestimmt ___." → order
- „___ und ___ zusammen ergeben etwas Neues." → compound
- „Wenn ___ fehlt, geschieht ___." (free condition) → generic
- plus a free-text note that is never evaluated

Each theory has a computed status:
- **ungeprüft** (untested): no fact distinguishes it
- **gestützt** (supported): consistent and at least one fact would have contradicted it
- **widerlegt** (disproved): contradicted, with a link to the fact that killed it
- **bewiesen** (proven): true in every world still in the version space

Theory evaluation runs against the version space: a theory is a predicate on worlds. This makes the notebook honest and lets it say *"Kein bisheriger Versuch könnte das widerlegen"* (no experiment so far could have disproved this), which teaches the player to design discriminating experiments.

### 10.4 Confirmed laws (the codex)
When a theory is **proven** *and* corresponds to an active law, the player can *write it into the codex* (a small ritual: the page turns, ink goes gold). Rewards:
- **Prediction:** the bench preview shows the effect of that law on a planned brew before brewing (more confirmed laws, better preview; with all laws of a school, the preview is exact for that school).
- **Apprentice:** confirmed recipes can be delegated (15.4).
- **Clarity:** each confirmed law adds clarity to push the fog (CONCEPT: progression).
- **Teaching:** confirmed laws can be taught to a villager (they become a reliable hint source, or a competitor).

**Proven but not a law:** if a theory is proven but follows from *other* laws (e.g. a derived consequence), the notebook says *"wahr, aber kein Grundgesetz – es folgt aus anderem"*. That's a delightful moment and teaches structure.

### 10.5 Naming
When the player has shown that a channel corresponds to a single axis (e.g. by measuring it with an instrument and seeing it obey a confirmed law), they *name* the axis: the generated German pole names are revealed, and from then on observations use them ("3 Glut" instead of "tief rostrot"). Naming is a small, satisfying mastery marker.

### 10.6 Effects become known
An effect's name is unknown until the player has seen it **work in the world** once (delivered to a villager, or tested on the right target: water, a lock, a shadow). Before that, the bench only shows the effect's *sign* ("die Flüssigkeit wird klar"). Requests say symptoms; signs suggest effects; the player bridges them.

### 10.7 Schools
Laws are grouped into **schools** (4–8 per world), each a thematic cluster that shares an axis, condition or material family, with a generated name:

- *Die Gesetze des Brunnens* (TIDE, salt, glass)
- *Die Lehre vom Schatten* (LIGHT−, dusk, night)
- *Das Eisenbuch* (metal tag, iron pot, WEIGHT)
- *Die Mondordnung* (moon laws)
- *Die Nebelschrift* (the fog's laws, last school)

Completing a school (all its laws confirmed) gives a big win: a new workshop station, a new form, a permanent preview, and a settlement-wide bonus. Schools are the long-loop milestones of CONCEPT.md.

---

## 11. Hints: villagers, ruins, the previous keeper

Hints point to where to look. They never replace an experiment.

### 11.1 Rumours
Generated from a true law through a **distortion operator**, then voiced by a villager:

| Distortion | Operation | Example from „Eisen bringt das Stärkste zum Schweigen." |
|---|---|---|
| true | none | „Mein Großvater sagte, Eisen macht stumm, was am lautesten ist." |
| partial | drop a condition or qualifier | „Eisen macht alles still." |
| shifted | wrong parameter (neighbouring vessel/axis) | „Kupfer macht stumm, was am lautesten ist." |
| inverted | flip the sign/direction | „Eisen weckt, was schläft." |
| superstition | attach to an irrelevant condition | „Eisen macht stumm, aber nur, wenn man es küsst." |

Reliability depends on the villager (register traits: honesty, age, trade, secrets) and on trust. A villager who lied once lies in a pattern; working that out is its own small puzzle (Forge's register does exactly this).

### 11.2 Ruin fragments
Pages from the **previous keeper** found in the fog rings. They come in three kinds: **observations** (true facts the player didn't run: free data), **theories** (crossed out or not; some wrong), **warnings** (true, about backfires). The previous keeper's handwriting degrades the closer they came to the end, which is a storytelling device for section 16.

### 11.3 Hint system from the bot
The bot can compute the **most informative next experiment** (14.3). Exposed as an optional, diegetic tool: the *Lehrling* (apprentice) suggests "Vielleicht Rostnagel allein, im Glas?", with limited uses per day. Off by default in "hard" settings.

---

## 12. Danger and backfires

Magic is dangerous by design (Pillar 5), but danger obeys laws too, so it's learnable.

### 12.1 Sources of danger
1. **Over capacity** (`M > capacity`): the vessel fails.
2. **Volatile pairs:** strong opposite poles at once.
3. **Taboos:** specific combinations always backfire.
4. **Fog call:** brews that attract the fog (12.4).
5. **Wrong delivery:** an item given to a villager that has the right effect but the wrong side-effects or form, or a wrong effect entirely.
6. **Late laws:** vessel memory (residue), exhausted catalysts, chained laws at night.

### 12.2 Warning signs (fairness rule)
Every danger source has a **pre-sign** that appears *before* it bites:
- near capacity (`M ≥ capacity − 1`): "das Glas knistert", "der Topf summt bedrohlich"
- a taboo pair at probe dose produces a unique sign ("ein Geruch nach verbranntem Haar") instead of a full backfire
- fog-calling brews are visible at the window ("draußen bewegt sich der Nebel")

Fairness invariant (validated at generation): **every backfire in a world is preceded by a recognizable warning in at least one cheaper/safer experiment** (probe or lower dose) that the bot can perform. No danger is unforeseeable to a careful keeper.

### 12.3 Backfire table
Backfire type is chosen by the dominant axis archetype at the moment of failure, scaled by how far over capacity:

| Archetype | Mild (1–2 over) | Severe (3+ over) |
|---|---|---|
| HEAT | scorched bench, lost ingredients | workshop fire: a station is out for a day, fog gains |
| WEIGHT | vessel cracks | floor gives way, a heavy item lost |
| MEMORY | keeper forgets: last fact is greyed out | a notebook page is lost (recoverable by re-running) |
| HUNGER | ingredients consumed | fog drawn into the workshop, night danger rises |
| ECHO | ringing ears: SOUND channel unreadable for a day | voices: a villager hears their secret spoken aloud, trust drop |
| LIGHT/shadow | blinded: COLOUR/GLOW unreadable for a day | the keeper's shadow detaches (a creepy quest) |
| ROT | spoiled stock | blight spreads to a garden |
| TIDE | flood on bench | well contaminated, a request appears |
| BLOOD | nosebleed, lose time | a villager present becomes "strange" |
| DREAM | keeper sleeps through dusk | sleepwalking villagers at night |
| BONE | brittle tools | an instrument breaks |
| THRESHOLD | doors bang open | something gets *in* |

Backfires are **content**, not only punishment: many create requests, stories or unique materials (a backfire residue like *Brandglas* can be a rare ingredient). Players will sometimes trigger them on purpose. That's good.

### 12.4 Fog call
Fog-call laws tie magic to the fog clock: brewing strongly on certain axes at certain phases makes the fog gain ground that night. This forces trade-offs between experimenting at night (when some laws need it) and protecting the settlement.

### 12.5 Keeper strain (optional layer, Ring 2+)
Strong DREAM/ECHO/MEMORY exposure accumulates **Trübung** (clouding). Above a threshold, the keeper's observations may be wrong on one channel. Consistency is preserved honestly: facts taken while clouded are marked grey with a shaky icon, and the notebook excludes them from the version space unless the player re-confirms them. Clouding wears off with sleep. Creepy, never unfair.

### 12.6 Wrong deliveries
Delivered items run against the villager's situation with the same engine: the effect resolves, side-effects apply to *their* house. A wrong item can make things worse (the shadow that won't follow now follows *someone else*). The request system treats these as branch points, not failures, but deadlines still bite.

---

## 13. Procedural generation per seed

### 13.1 Seed and streams
- A world seed is a string (shareable). It's hashed to a 128-bit state.
- Generation runs in **named sub-streams** (`axes`, `channels`, `names`, `effects`, `materials`, `laws`, `rumours`, `weather`, `fog`), each seeded from `hash(seed, streamName, GENERATOR_VERSION)`. Changing how materials are generated never changes axes or effects for the same seed.
- `GENERATOR_VERSION` is stored with every save and shared seed. Old saves keep their version's generator (keep old versions callable, or freeze worlds as data on first load).

### 13.2 Generation order
```
1. Axes          pick 4–6 archetypes (constraints 3.1), poles, names, which 3 are awake in Ring 0
2. Channels      bind each axis to a sensory channel (shuffle with constraints: Ring 0 axes on the clearest channels: COLOUR, SOUND, HEAT/GLOW)
3. Effects       for each effect in the world's effect set: signature (primary thematic + secondaries), precedence, sign text
4. Materials     per ring: generate a pool that covers every axis in both signs, with ≥1 pure material per awake axis,
                 sparse vectors, tags, rarity, source, perishability
5. Vessels       pick available vessels per ring (fixed capacities, generated laws come in step 6)
6. Laws          per ring: spend a difficulty budget on templates eligible for the ring (6.x minRing),
                 call generate(), group into schools, assign priorities
7. Danger        taboos, volatile pairs, fog-call laws (within the law budget)
8. Fog           the fog's hidden axis and laws (section 16), generated now, invisible until Ring 4.
                 Each ring's fog front (17.2) is generated after the laws and accepted only if some lamp fuel from that ring beats it at night.
9. Validate      section 13.4 (structural) then section 14 (bot). Reroll the failing stream with a bumped sub-seed (max k times), else reroll the world.
```

### 13.3 Budgets per ring (initial values, see 21)

| Ring | Awake axes | New materials | New laws | Budget (Σ difficulty) | Eligible templates | Conditions in play |
|---|---|---|---|---|---|---|
| 0 | 3 | 8–10 | 3–4 | 6–8 | threshold, opposition, time gate/shift, capacity, effect signatures, form, side-effect | time of day, 2 vessels |
| 1 | 4 | +8 | +4–5 | +10–12 | + process, catalyst, inhibitor, vessel laws, resonance, dominance, antipathy, first-sets-aspect, taboo, fog call | + heat, 4 vessels |
| 2 | 5 | +8 | +4–5 | +14 | + transmutation, compound, decay/ripening, weather, moon, location, wait, stir, last seals, crowding | + weather, moon, location |
| 3 | 5–6 | +6 | +4 | +16 | + ratio, parity, mirror, chain, exception, presence, exhausted catalyst | + presence, staged brewing |
| 4 | +fog axis | +4 | +3–5 fog laws | +18 | fog laws, laws that reference the fog axis | fog density |
| 5+ | — | compounds | idea laws | — | section 19 | — |

### 13.4 Structural validation (cheap, before the bot)
- **Coverage:** every awake axis has materials of both signs available in or before the ring; at least one pure material per awake axis by its ring.
- **Reachability:** every effect needed by the ring's request pool can be produced with available materials, vessels and conditions (search over brews up to the ring's step limit, with the true laws).
- **Relevance (no dead laws):** for each law, a counterfactual world without it must produce a different observation for at least *r* reachable experiments, and at least one of those must matter for a request. A law that never matters is removed.
- **No dominant recipe:** no single brew satisfies more than *x*% of the ring's request types.
- **Danger fairness:** 12.2 invariant.
- **Channel clarity:** no awake Ring 0 axis is permanently masked by the others in all cheap experiments.
- **Name collisions:** no two poles share a stem; no generated name collides with a material name.

### 13.5 Interestingness metrics (scored, not hard-failed)
- **Surprise:** fraction of 2-ingredient brews whose result differs from naive addition (target 25–45% in Ring 1+).
- **Law interplay:** number of reachable brews where ≥2 non-trivial laws fire together (higher is better, up to a cap).
- **Path diversity:** number of distinct cheapest solutions per request (target ≥2).
- **Aha density:** how often a newly confirmed law changes predictions for previously recorded facts (retro-explanations feel great).

Worlds below thresholds are rerolled; above, the scores go into the world's metadata (shown in seed sharing: *"Schwierigkeit: 3/5, Überraschung: hoch"*).

---

## 14. Solvability: the bot scientist

The bot proves a world is fair and measures how hard it is. It plays by the player's rules: same materials, same instruments, same observations, same ring gating. It doesn't get the truth, it gets observations.

### 14.1 The hypothesis space
The bot knows the **grammar** (all templates, all invariants, archetype channels are unknown, capacities known) but not which laws are active nor their parameters, nor material vectors.

A **hypothesis** `H` is a full world description for the current ring: material vectors (awake axes only), active laws with parameters, effect signatures, channel bindings (if not yet named). The bot's **version space** `V` is the set of `H` consistent with all observations.

Naively `V` is astronomically large. Three things make it tractable:

1. **Factorisation.** Unknowns are grouped into *blocks* (each material's vector; each law slot; each signature). Most observations constrain few blocks. The bot keeps a candidate set per block plus a list of cross-block constraints (the observations themselves).
2. **Grammar priors.** Templates are only possible at their ring; the per-ring law count and budget are known ranges; parameters come from `paramSpace(world)`. That prunes hard.
3. **Constraint propagation + bounded search.** After each experiment, propagate (arc consistency over blocks, like a CSP solver), then if needed sample complete hypotheses (backtracking with random restarts) to estimate the remaining space.

### 14.2 Identifiability check
The real question isn't "is V a single world" (it rarely is, and needn't be), it's:

> **For every request type in the ring, do all worlds in V agree on which brews solve it, and on their dangers?**

That's **identifiability up to observational relevance**. Two worlds that differ only in ways that never affect any reachable outcome are equivalent for play.

Algorithm (per ring):
```
log = []
until (all request-relevant predictions agree across V) or (budget exhausted):
    e = chooseExperiment(V, available experiments)        // 14.3
    o = observe(trueWorld, e)                             // the only access to truth
    log.append((e, o)); V = prune(V, e, o)
pass  ⇔  agreement reached within budget
```
To check agreement without enumerating V, the bot runs an **adversarial search**: starting from the true world, mutate one or two blocks (material component ±1, law parameter neighbour from paramSpace, add/remove a law within budget) and test whether the mutant (a) is consistent with the whole log and (b) predicts a different outcome for some request-relevant brew. If such a mutant exists, the log isn't enough yet. For Ring 0 worlds the space is small enough to check exhaustively; the adversarial search is the general fallback and is validated against exhaustive checks in tests.

*As built (M1):* mutants are single-block (material component ±1; a law removed, re-parameterised or added; a signature threshold or secondary changed). CSP propagation (14.1) is the planned upgrade if single-block mutants miss ambiguities that tests expose.

### 14.3 Choosing experiments
Three bot personalities, all useful:

| Bot | Strategy | Used for |
|---|---|---|
| **Gelehrter** (scholar) | Maximise expected information gain: pick the experiment whose predicted observations split V most evenly (entropy over sampled hypotheses), cost-weighted | lower bound on experiments; hint system |
| **Lehrling** (apprentice) | Human-like heuristics: single materials first, then pairs, one change at a time, follows rumours, uses probes when warned | difficulty score (closest to a real player) |
| **Narr** (fool) | random affordable experiments | sanity check: the world shouldn't be solvable by luck much faster than by thinking; and to find unforeseen backfires |

### 14.4 Scores stored per world
- `expScholar[ring]`, `expApprentice[ring]`: experiments to identify
- `daysApprentice[ring]`: in-game days needed including waiting for moon/weather
- `backfiresFool`: how often random play backfires (should be noticeably > 0)
- `difficulty` = f(expApprentice, conditions waited, law difficulty sum), bucketed 1–5

Acceptance per ring (initial, tune with M1's 1,000-seed run):
- each law needed for the ring: Apprentice identifies in 3–15 experiments (not trivial, not hopeless)
- Ring 0 total: 15–35 Apprentice experiments
- Scholar ≤ 60% of Apprentice (else the world is just tedious, not clever)
- Fool doesn't solve the ring's requests in < 50% of Apprentice experiments

### 14.5 Using the same machinery in the game
The notebook's theory statuses, the "proven" check, the bench preview, the apprentice hint and the codex unlock all reuse the bot's version-space code on the *player's* facts. One engine, written once, tested by 1,000-seed runs.

---

## 15. Scaling: from Ring 0 to the late game

### 15.1 The arc

| Ring | Feel | New layer | What the player learns to do |
|---|---|---|---|
| **0 — Die Lichtung** | "things have properties" | 3 senses, thresholds, opposition, one time law | isolate variables, use pure materials, read bins |
| **1 — Der Moorrand** | "the tools matter" | vessels, heat, processes, catalysts, first taboo, first instrument | control conditions, use probes, mind capacity |
| **2 — Die versunkenen Höfe** | "the world matters" | weather, moon, compounds, decay, a 5th axis wakes | plan over days, stockpile, craft chains |
| **3 — Das stille Dorf** | "laws have exceptions" | ratio, parity, chains, exceptions, presence | doubt confirmed laws, design subtle experiments |
| **4 — Die Nebelgrenze** | "something was missing all along" | the fog's hidden axis, fog laws, anomalies explained | re-read the whole notebook in a new light |
| **5+ — Das Innere** | "minds follow laws too" | idea networks (section 19) | apply the method to people |

### 15.2 Waking axes
When a ring wakes a new axis, materials the player knows **change**: their dormant component now shows up on a new channel and interacts with laws. Some confirmed laws gain an *addendum* ("…aber nur, solange der Sog ruht"), generated so that previous confirmations stay true in their scope. Rule: **waking never makes a confirmed law false**, it only adds scope. Old knowledge is extended, never invalidated.

### 15.3 Depth knobs
The system gets harder by turning these knobs, in this order of introduction:
1. more axes awake → more channels to read, more masking
2. more laws per stage → more interplay
3. conditions that cost time to vary (moon, weather) → planning
4. higher-order templates (chain, exception, parity) → subtlety
5. compound recursion depth (compound of compounds) → crafting depth
6. hidden tags → inference about categories, not only numbers
7. the hidden axis → reinterpretation

### 15.4 The workshop as production (deep crafting shop)
Knowledge turns into production in the mid-game:
- **Recipes:** a brew that solved a request can be saved as a recipe. Recipes built only from confirmed laws are *verified*: the bench guarantees the outcome.
- **Apprentice:** brews verified recipes in the background (time and stock permitting). Unverified recipes can be delegated too, but may surprise you (with consequences).
- **Stations:** distillery, kiln, moon-shelf (exposes items to moonlight over nights), cold cellar (slows decay), burial plot (bury process). Each station adds processes and parallelism.
- **Compound chains:** late requests need compounds of compounds (depth 2–3). Planning a chain with timing (moon phase for step 2, rain for step 3) is the late crafting puzzle.
- **Orders:** settlers and traders place standing orders (5 wards per week): economy and pressure, solved by production, not discovery.

### 15.5 Requests scale with the system
Request generation draws on what's discoverable *at that ring*, with growing constraint counts:
- Ring 0: one effect, one constraint
- Ring 1: one effect + form + one forbidden axis/side-effect
- Ring 2: effect + potency min + deadline tied to moon/weather
- Ring 3: two effects that conflict (precedence!), or a request whose obvious solution triggers a taboo
- Ring 4: requests about the fog itself
- every ring: lamp fuel orders (section 17) and night creatures (section 18) put the same knowledge under time pressure

---

## 16. The fog's laws

CONCEPT.md leaves "what is the fog?" open. The magic system offers a strong candidate answer that the generator supports from day one; story can dress it later.

### 16.1 The hidden axis
Every world has one extra axis that is **never awake** and **has no sensory channel**: the fog axis (*working name*: **das Vergessene**). Every material has a value on it (mostly 0, some ±1, a few fogtouched ones ±2–3). One or two early laws secretly reference it, so a small set of experiments produce results that **no awake law explains**.

### 16.2 Anomalies
The notebook flags facts that are inconsistent with every hypothesis in the version space as **Anomalien** (red margin note, *"Das passt zu nichts."*). Rules:
- In Rings 0–3, the generator allows only a small number of anomaly-producing experiments (1–3 per ring), and only on foggy nights or with fogtouched materials, so attentive players see a pattern: *it's always when the fog is thick.*
- The bot treats anomalies as expected (it knows the fog axis exists but can't measure it) and verifies they never block a ring's requests.
- The version space excludes anomalous facts until Ring 4, so they never corrupt the player's reasoning about awake laws.

### 16.3 Ring 4: the reveal
At the fog border, the keeper obtains the *Nebelkompass*, the only instrument for the fog axis. Suddenly every anomaly can be explained. The notebook re-evaluates all old facts with the new axis; anomalies turn into confirmations, one by one. This is the "Outer Wilds moment" of the game.

### 16.4 The fog as a material
The fog itself has a vector (mostly on the hidden axis, plus world-generated components) and **fog laws** govern how it reacts to wards, lanterns and brews, using the same templates (opposition, threshold, catalysts) at settlement scale. The last puzzle is designing a ward that cancels the fog's vector under the conditions of the worst night. Fog density becomes a condition you can finally reason about.

### 16.5 What the fog is: das Vergessene (decided)
The fog is everything this place has **forgotten** (the previous keeper, earlier villagers, earlier versions of the laws). The hidden axis is literally memory that has no sense to perceive it. Villagers who vanish in the fog are *forgotten*, and their names fade from the register. The previous keeper's notebook gets less legible because they were being forgotten while they wrote. This reading ties the hidden-axis mechanic, the ruins, the losing condition and the run structure (a new seed after a loss = the world forgot you) into one idea. **Decided (Seb, 2026-12-19):** the fog is *das Vergessene*. It is magic fog, not weather: ordinary light, fire or wind does nothing to it. Only magic that follows the world's laws can push it back (lamps, section 17; wards; combat, section 18).

---

## 17. Fog lamps and the garden

The first thing the keeper protects is not a village but a **garden**: the workshop, a well, a few beds of plants, and a ring of **fog lamps** (*Nebellaternen*). Lamps are the main way to push the fog back, and they are the clearest case of "magic is physics" at settlement scale: a lamp is a brew that has to beat the fog's own vector.

### 17.1 What a lamp is

Plain light does nothing against this fog (16.5): a torch or an ordinary oil lamp shows you the fog but doesn't move it. Only a lamp whose fuel is a brew that beats the fog's vector pushes it back. A lamp has three parts, each a crafting problem:

| Part | German | What it is | Physics role |
|---|---|---|---|
| **Frame** | Gestell | built from materials (iron, bone, wood, glass) | sets **capacity** (like a vessel) and 0–2 frame laws (an iron frame may mute the strongest axis, like the iron pot) |
| **Fuel** | Brennstoff | a brew in a burnable form (tincture or powder) | provides the lamp's **essence vector**; burns down over nights (duration) |
| **Wick / seal** | Docht | one catalyst-type ingredient | modifies the fuel once per night (stage 5 rules apply) |

A lamp *works* if, every night, its essence satisfies the **lamp signature** of its location and stays within the frame's capacity under that night's conditions (phase = night, the current weather, moon and fog density all apply through environment laws). A lamp that fails gutters out, and the fog takes that ground. A lamp that exceeds capacity **backfires** at night, at the edge of the settlement, which is the worst place for it.

### 17.2 Lamp signatures get harder the further out you go

Each fog ring has a generated **fog front vector** `F_r` (part of the fog's hidden data, section 16). The lamp signature for ring *r* is, in plain words: *your fuel's essence must cancel the fog front under that ring's night conditions.*

```
lampOK(r) :=  Ward-type effect resolves with potency ≥ r + 1
          ∧  for every axis a with F_r[a] ≠ 0:  E[a] opposes F_r[a] with |E[a]| ≥ |F_r[a]|
          ∧  M ≤ frame capacity                      (after night conditions)
          ∧  duration ≥ the ring's minimum nights
```

How `F_r` scales (generated, validated by the bot):

| Ring | Fog front | What a lamp needs | Why it's harder |
|---|---|---|---|
| 0 | 1 axis, |F| = 2 | one strong opposing axis, clay or wood frame | learn one opposition and the ward signature |
| 1 | 2 axes, one of them only at night (time law) | a fuel that is balanced on two axes and survives the night shift | needs vessel/frame knowledge and capacity control |
| 2 | 2–3 axes, one tied to weather or moon | different fuel for rain nights, or a compound that covers both | planning over days, stockpiling, compound chains |
| 3 | 3 axes incl. the newly woken one, + an exception law | precise ratios, staged brewing, a frame immune to one law | the subtle laws of Ring 3 |
| 4 | includes the hidden fog axis | needs the Nebelkompass and fog laws | only possible after the reveal |

So lamps are a **built-in knowledge gate**: you can't light Ring 2 until you understand enough Ring 1 and 2 physics to make its fuel. They also turn each ring's knowledge into a production loop: fuel burns down, so every lamp is a standing order the workshop must keep filling (15.4).

### 17.3 Placing lamps

- Lamps are placed on the map at the fog edge. Each lamp clears a radius; overlapping lamps cover weak nights for each other (a failing lamp is backed up if a neighbour's radius covers it).
- **Lamp light is a condition.** Ground inside a lamp's light carries that lamp's dominant axis as an ambient modifier, so *where* you brew, garden or fight depends on which lamps are near (location laws, 6.4).
- Villagers may ask for lamps at their houses (a request type), with constraints (no smoke, nothing that hums at night).

### 17.4 The garden

- **Beds** grow plant materials. A plant's vector is its seed's base vector **plus the ambient axis of the lamp light it grows under** (and weather while it grows). Growing *Reifbeere* under a lamp burning Glut fuel gives a warmer berry. The garden is an experiment bench that runs over days.
- New seeds come from the fog edge, from trades and from requests.
- Some plants are **fogtouched** and only grow at the edge of the light, which is where the fog comes at night: the garden is never fully safe.
- Gardening is the cozy-looking surface of a creepy system: what you grow carries the laws of the light you gave it.

### 17.5 Implementation notes

Lamps reuse the engine: a lamp is an `Experiment` with `vessel = frame`, conditions = tonight's conditions, run once per night per lamp. `F_r` lives in `World.fog`. The bot validates per ring that at least one lamp design is buildable from that ring's materials and identifiable laws, and the "lamp test" becomes part of ring acceptance (14.4).

---

## 18. Combat: physics as damage

Things come out of the fog at night. Combat uses **Nebelakten's timed turn-based combat** as the base (turn order on a timeline, actions with timing), copied as code (CONCEPT: copy, don't share packages), and made deeper by making every attack, resistance and combo come out of the same physics as the bench. There is no separate damage table to memorise: if you understand the world's laws, you understand its fights.

### 18.1 Damage types are poles

Every **pole of every awake axis is a damage type**, named with the world's pole names. A world with 5 awake axes has 10 magical damage types, plus:

- **Wucht** (blunt / raw): plain physical damage from tools and thrown objects, no axis. Weak against most fog things.
- **Nebel** (the hidden axis): becomes available only after the Ring 4 reveal.

So a world might have *Glut, Reif, Flut, Dürre, Nachhall, Stille, Schwere, Leichte, Fäulnis, Starre* as damage types, and the next seed a completely different set. What carries over is the rule, not the list.

### 18.2 Creatures are vectors

Every fog creature has an **essence vector** `C` on the world's axes (generated per seed from bestiary archetypes: the drowned, the hollow, the echo-thing, the hunger, the faceless keeper…), a **stability** (its HP), tags, and 0–2 creature laws (templates from section 6 scoped to one creature: "takes no damage at dusk", "Iron mutes it").

Creatures are observed like brews: they glow, hum, smell, move on the same sensory channels. A creature that hums loud and high has strong positive value on the SOUND axis. Instruments read creatures too. The bestiary page in the notebook logs combat facts and supports theories about creatures exactly like materials.

### 18.3 Hit resolution = a tiny brew

An attack delivers a **damage vector** `D` (the essence of the item used, scaled by its potency and form). Resolution runs `D` against `C` through the world's own **interact and environment stages**, with the creature in the role of the vessel:

```
1. Environment:  apply tonight's conditions (phase, weather, moon, fog density, lamp light at that tile) to D
2. Interact:     run the world's opposition / resonance / transmutation / dominance laws on (C, D)
3. Per axis a:
     D[a] opposes C[a]     → damage  |D[a]| × 2        (unmaking: you cancel what it is made of)
     C[a] = 0              → damage  |D[a]| × 1        (neutral)
     D[a] shares C[a] sign → HEALS   |D[a]| × 1        (you feed it what it is made of)
   cross-axis: if the world has "A opposes B", D on A also damages C's B component (that's how opposition laws become resistances)
4. Catalyse:     tag-keyed catalysts fire once per hit (salt doubling Schwere hits a salt-tagged creature too)
5. Stability:    damage reduces the creature's stability; it also reduces |C| on the hit axes by 1 per 3 damage (the creature literally loses substance and changes as you fight it)
6. Overload:     if a single turn's total incoming |D| exceeds the creature's capacity → Zerfall (burst kill), but the burst splashes its own essence onto nearby tiles (and maybe onto you)
```

Consequences that make it deep:
- **Feeding is a real risk.** Throwing Glut at a Glut creature heals and grows it. A wrong guess about a creature's vector is punished, so reading creatures matters.
- **Creatures change during a fight.** As you strip one axis, another becomes dominant, its sensory tells change, and its weaknesses shift. Fights have phases that emerge from physics, not scripts.
- **World laws are combat mechanics.** If this world's opposition law says *Nachhall and Erinnerung cancel*, then Nachhall attacks shred memory-heavy creatures. A confirmed law on the bench is literally a new combat technique.
- **Same danger rules.** Volatile pairs and taboos still apply: hitting a creature with a combination your world forbids can make it explode on your side of the timeline.

### 18.4 Forms are action types

The brew's **form** (8.4) decides how it's used in combat, which ties crafting choices to tactics:

| Form | Combat use | Timeline cost | Notes |
|---|---|---|---|
| Tinktur | drink: your own essence shifts for N turns (resistances, speed) | short | your vector is `K`; incoming creature attacks resolve against `K` by the same rules (18.5) |
| Pulver | thrown, area of tiles | medium | applies `D` to all in the area, also leaves residue on tiles |
| Salbe | coat a weapon: next N melee hits carry `D` | long to apply, then free | turns Wucht hits into magic hits |
| Rauch | cloud over tiles for several turns | medium | applies a weak `D` each turn; wind (weather) moves it |
| Bannding | placed ward on a tile or lamp | long | zone the creature can't enter unless its vector beats the ward (same as lamp test) |

### 18.5 Your defence is your vector

The keeper (and later companions) has a personal essence `K`, near zero by default (neutral: hit ×1). Drinking tinctures, wearing salves, standing in lamp light shift `K`. Creature attacks have a damage vector of their own and resolve against `K` with the same table: if you share the attacker's sign you *absorb* it, if you oppose it you take double. Defence is choosing what to become for this fight. The cost: your `K` also changes how *other* things perceive and treat you (a keeper drunk on Hunger draws the fog; one full of Stille can't hear villagers for a while).

### 18.6 Timing: weight and speed

Nebelakten's timeline gives each action a delay. Here, delays are bent by physics:
- Actions carrying a lot of the WEIGHT-archetype pole (*Schwere*) are slower; its opposite pole (*Leichte*) makes them faster. The same applies to creatures.
- DREAM-pole damage delays a creature's next turn; its waking pole hastens.
- Effects act as statuses: **bind** roots, **calm** skips a turn, **silence** stops calls and summons, **reveal** exposes hidden creatures and shows their exact vector for the fight, **repel** pushes back on the timeline and on the map, **anchor** prevents displacement, **seal** stops fleeing back into the fog, **forget** clears a creature's target and buffs, **purge** removes one axis component entirely, **sever** cuts a link between creatures (packs that share a vector).

### 18.7 The battlefield remembers (combos)

Each tile carries an **ambient vector** from lamp light plus **residue** from items used on it (like vessel memory, 6.4). New attacks on a tile mix with the residue through the world's laws before hitting. So combos are not authored; they emerge per seed:

> In one world, throwing *Flut* powder and then *Reif* on the same tile triggers a transmutation law and the creature stands on ice that adds *Schwere*. In the next world those two simply cancel. Players discover combos the same way they discover laws, and the notebook records them as combat facts.

Residue fades over turns. Rain washes TIDE-type residue away; fog thickens HUNGER-type residue. Tiles are a second bench, under pressure.

### 18.8 Creatures by ring

| Ring | Creatures | Combat focus |
|---|---|---|
| 0 | 1–2 kinds, 1–2 non-zero axes, low stability | read the tell, pick the opposing pole, don't feed it |
| 1 | packs, creatures with one creature law (e.g. immune at dusk) | forms and areas, vessel/frame laws on wards |
| 2 | creatures that change with weather and moon, residue combos matter | prepare per night, stockpile |
| 3 | creatures with exceptions and parity tricks, mimics that copy your `K` | doubt your assumptions mid-fight |
| 4 | fog-axis creatures, unhittable until the Nebelkompass | the reveal makes the impossible fights possible |

### 18.9 Fairness and validation

- The bot checks per ring that **every night creature can be beaten** with items buildable from that ring's materials and identifiable laws, and that its vector is **readable** (sensory tells distinguish it from its look-alikes in at least one safe way, e.g. a probe-strength throw).
- A creature never appears in a ring before at least one way to *survive* it exists (a ward, a lamp, a hiding place), even if beating it needs more knowledge.
- Combat randomness: Nebelakten's hit/timing rules stay, but damage numbers are deterministic from the physics, so a fight can be planned on paper.

### 18.10 Implementation notes

`resolveHit(world, C, D, ctx) → { damage, heal, newC, overload, trace }` lives in `src/magic/engine/combat.ts` and reuses the stage functions from `brew.ts`. The combat UI and timeline come from Nebelakten's code; only damage resolution is replaced. Creature generation goes into `generate/bestiary.ts` with its own PRNG stream.

---

## 19. Beyond matter: the same engine for ideas

The optional late game from CONCEPT.md (automation of ideas) reuses the engine wholesale:

| Matter layer | Idea layer |
|---|---|
| material | idea ("Der Nebel lebt", "Eisen hält das Dunkel fern") |
| axis | belief dimension (fear, hope, trust, awe, doubt), generated like axes |
| vessel | place (tavern, chapel, market, well) with capacity and laws |
| process | telling, writing down, preaching, whispering |
| brew | an idea travelling along a route and combining with others at a node |
| effect | social outcome (library grows, cult forms, ward of belief) |
| backfire | panic, schism, a mob |
| instrument | the gossip, the priest's ledger, the tavern keeper |

The template library is shared; only domain data changes. A second **bot** proves idea networks solvable. This is the payoff of building the engine domain-agnostic (see 22.2): `World` is generic over its axis pool and condition set.

---

## 20. General Knowledge: what holds in every world

Seb's decision (2026-12-19): the permanent progression across runs is **General Knowledge** (*Allgemeinwissen*): knowledge that is the same in every run. It is deliberately a **small** part of progression, earned as small achievements after quests and tasks. Everything seed-specific (names, vectors, laws, signatures, creatures) is never carried over, so a new seed is never spoiled.

### 20.1 What can be General Knowledge

Only the **grammar** qualifies, never the vocabulary. Three kinds:

**a) Invariants** (the rules of every world, listed in 20.3).

**b) Fixed grammar facts:** vessel capacities and form biases (7.5), lamp frame capacities (17.1), the probe rule, channel bins, masking pairs (3.2), stage order (5), the effect list and which archetype *themes* each effect draws on (8.1), the hit table in combat (18.3), which form does what in combat (18.4).

**c) Method knowledge:** template *shapes* without parameters, e.g. "laws of the kind *X and Y cancel* exist", which unlocks that theory form in the notebook from the first minute of the next run instead of after the first time you prove such a law.

### 20.2 How it's earned and shown

- Each quest or task completed can grant **one entry**, picked from a pool tied to what the quest exercised (a lamp quest can give "Laternengestelle aus Eisen tragen 8"; a fight can give "Wer füttert, heilt").
- Entries are written into the **Lehrbuch**, a small book that survives every loss. Its pages are short, one fact each, gold edged.
- Effect of an entry is always small and informational: a pre-filled theory form, a capacity number shown on the vessel, a masking warning displayed automatically, a tooltip. Never a stat buff, never a seed law.
- Rough size: 40–60 entries in total, so a dedicated player fills the book over many runs, and a full book makes the start of a new seed smoother, not easier to *solve*.

### 20.3 The invariants

1. **Determinism.** Same experiment, same world state → same result.
2. **Additivity before laws.** Doses add linearly in MIX before any law acts.
3. **Fixed pipeline order.** The 8 stages always run in this order.
4. **One channel per axis, one axis per channel.**
5. **Bipolarity.** Every axis has two poles; every awake axis has materials of both signs.
6. **Capacity is per vessel and fixed across worlds.**
7. **Probes halve.** Test doses halve values, rounded toward zero.
8. **Waking adds, never contradicts.** New rings extend confirmed laws; they never falsify them.
9. **Every danger warns.** A safer experiment always shows a warning first.
10. **Every needed law is learnable** with what the ring offers.
11. **Effects match their theme** on their primary condition (purify always involves a flowing/cleansing-type axis).
12. **There is always one more axis.** (Learned only after the first reveal. After that, players read anomalies faster in every new world. That's earned meta-knowledge.)

Invariants 1–9 can be told in the tutorial or found by players; 10–12 are discovered across runs. Each invariant is a natural General Knowledge entry once the player has *seen* it hold.

---

## 21. A worked example

Seed `NEBEL-0413`, Ring 0 (excerpt, simplified).

**Awake axes and channels (hidden from the player):**
- A1 = TIDE, poles *Flut / Dürre*, channel SOUND (high = Flut)
- A2 = HEAT, poles *Glut / Reif*, channel COLOUR (red = Glut, blue = Reif)
- A3 = ECHO, poles *Nachhall / Stille*, channel GLOW (warm light = Nachhall, cold = Stille)

**Materials:**
| Material | A1 | A2 | A3 | tags |
|---|---|---|---|---|
| Brunnenwasser | +2 | 0 | 0 | liquid |
| Aschenmoos | 0 | +2 | −1 | organic, ash |
| Rostnagel | 0 | 0 | +1 | metal |
| Reifbeere | +1 | −2 | 0 | organic, perishable |
| Grabkreide | −1 | 0 | +2 | bone |
| … | | | | |

**Laws:**
- L1 *Opposition:* TIDE and ECHO cancel 1:1.
- L2 *Threshold:* HEAT ≥ 3 → mixture glows (a sign) and gets +1 ECHO.
- L3 *Time gate:* L1 only acts at night.
- Signatures: *Läutern* := TIDE ≥ 2 ∧ HEAT ≤ 0. *Abwehren* := HEAT ≥ 2 ∧ ECHO ≥ 1.

**Play (Apprentice bot's actual path, condensed):**
1. *Brunnenwasser ×1, clay, day* → "hohes Summen, leise". Fact: SOUND +faint. Theory pinned: „Brunnenwasser hat Summen." → gestützt.
2. *Brunnenwasser ×2, clay, day* → "hohes Summen, laut", **the water turns clear and cold** (effect sign). Version space: Brunnenwasser A-sound ∈ {+1,+2}, ×2 crossed into loud → it's ≥2 → +2? Only if bins are {1–2}/{3+}: ×2 gives 4 → loud ✓; ×1 gives 2 → faint ✓. Notebook: *Summen-Wert von Brunnenwasser: 2 (bewiesen)*. Sign suggests an effect, not yet named.
3. *Aschenmoos ×1, day* → reddish, faint cold light. Two channels at once: Aschenmoos has two non-zero axes.
4. *Aschenmoos ×2, day* → **deep red, bright warm light!** Surprise: cold light flipped to warm. Naive addition says cold light should get *stronger*. Notebook marks the fact *"unerwartet"*. Theories the player might try: „Viel Rot macht warmes Licht." That's L2, found from one surprising fact; proven after a third Aschenmoos experiment with Reifbeere to lower HEAT below 3.
5. *Brunnenwasser + Grabkreide, day* → loud-ish hum + bright warm light (naive sum: TIDE +1, ECHO +2). Consistent with no opposition.
6. Same at **night** → faint hum, *no light*. Difference only in time → L1 + L3 discovered together, the player pins „Summen und Licht löschen einander – nur nachts." → bewiesen after one more night brew.
7. Villager request *„Das Wasser im Trog stinkt"* (purify, drinkable): the player has seen the clear-and-cold sign from Brunnenwasser ×2; delivering it names the effect *Läutern*. Done in ~9 experiments over 2 in-game days, Ring 0 law count 3: right in the target band.

What the example shows: (a) one surprising fact drives a law hypothesis; (b) a single changed condition isolates a gate; (c) effect signs bridge bench and requests; (d) bins make doses meaningful.

---

## 22. Implementation guide (M0, M1)

### 22.1 Module layout

```
src/magic/
  rng.ts              seeded PRNG (sfc32 or xoshiro128**), hash(seed, stream, version), pick/weighted/shuffle
  version.ts          GENERATOR_VERSION
  types.ts            all data types below
  grammar/
    archetypes.ts     axis archetypes (3.1), name banks (de)
    channels.ts       channels, bins, masking pairs (3.2)
    vessels.ts        fixed vessel stats (7.5)
    effects.ts        effect list, thematic archetypes (8.1)
    tags.ts
    invariants.ts     constants (bins, probe rule, stage order)
  templates/
    index.ts          registry: id → Template
    threshold.ts  opposition.ts  timeGate.ts  timeShift.ts  ...   (one file per template, 6.x)
  generate/
    world.ts          generateWorld(seed, opts) → World   (13.2)
    axes.ts channels.ts effects.ts materials.ts laws.ts fog.ts
    validate.ts       structural validation (13.4) + metrics (13.5)
  engine/
    brew.ts           brew(world, experiment, state?) → Outcome (pipeline, section 5)
    observe.ts        observe(world, outcome, instruments) → Observation (section 9)
    describe.ts       German prose for observations and laws
  solver/
    hypothesis.ts     blocks, candidate sets (14.1)
    propagate.ts      constraint propagation
    adversary.ts      mutant search (14.2)
    bots.ts           scholar / apprentice / fool (14.3)
    identify.ts       runRing(world, ring, bot) → { pass, experiments, days, log }
  cli.ts              `npm run world -- --seed NEBEL-0413 [--ring 0] [--bot apprentice] [--json]`
  __tests__/
```

No Phaser, no DOM. Everything JSON-serialisable.

### 22.2 Core types (sketch)

```ts
type AxisId = string;            // 'a0'..'a6' per world; archetype stored separately
type Channel = 'COLOUR'|'GLOW'|'SOUND'|'SMELL'|'HEAT'|'TEXTURE'|'MOTION'|'SHADOW';
type Phase = 'dawn'|'day'|'dusk'|'night';
type Process = 'none'|'grind'|'burn'|'steep'|'distil'|'freeze'|'bury'|'moonlight';

interface Axis { id: AxisId; archetype: Archetype; poles: [neg: string, pos: string];
                 channel: Channel | null; wakesAtRing: number; hidden?: boolean }

type Vec = number[];   // dense, indexed by axis index; the hidden fog axis is the last index

interface Material { id: string; name: string; vec: Vec; tags: Tag[]; ring: number;
                     rarity: 'common'|'uncommon'|'rare'; source: string;
                     perishable?: boolean; compoundOf?: [string, string] }

interface Law { id: string; template: TemplateId; stage: Stage; priority: number;
                params: Record<string, unknown>; ring: number; school: string }

interface EffectSignature { effect: EffectId; conds: Cond[]; precedence: number; signText: string }
type Cond = { axis: AxisId; op: '>='|'<='|'abs>='; value: number };

interface World { seed: string; version: string; axes: Axis[]; materials: Material[];
                  vessels: VesselId[]; laws: Law[]; effects: EffectSignature[];
                  schools: School[]; meta: { scores: Record<string, number> } }

interface Step { material: string; dose: 1|2|3; process: Process; wait?: 'short'|'long' }
interface Conditions { phase: Phase; weather: Weather; moon: Moon; fog: FogDensity;
                       location: Place; present: string[] }
interface Experiment { steps: Step[]; vessel: VesselId; heat: 'none'|'low'|'high';
                       probe: boolean; cond: Conditions;
                       stir?: 'none'|'sun'|'widdershins' }   // stir and step waits arrive with Ring 2 templates

interface Outcome { essence: Vec; aspect: AxisId|null; magnitude: number; volatility: number;
                    effect: { id: EffectId; potency: number; duration: number } | null;
                    secondary: EffectId | null; form: Form; sideEffects: SideEffect[];
                    warnings: Warning[]; backfire: Backfire | null; signs: string[];
                    trace: TraceEntry[] }       // which law fired at which stage, before/after vectors

interface Template<P> {
  id: TemplateId; stage: Stage; difficulty: 1|2|3|4|5; minRing: number;
  generate(rng: Rng, world: WorldDraft, ring: number): P | null;
  apply(state: BrewState, params: P, ctx: BrewCtx): void;
  paramSpace(world: WorldDraft): Iterable<P>;
  describe(params: P, world: World, locale: 'de'|'en'): string;
  rumour?(params: P, world: World, rng: Rng, d: Distortion): string;
}
```

### 22.3 Determinism rules
- Never `Math.random()`. All randomness through `Rng` from a named stream.
- Never iterate object keys for ordering-sensitive logic without sorting; use arrays with stable order.
- `generateWorld(seed)` is a pure function; snapshot-test a handful of seeds (`expect(world).toMatchSnapshot()`), and bump `GENERATOR_VERSION` whenever a snapshot changes on purpose.

### 22.4 Engine notes
- **Active-law precomputation:** before stage 1, evaluate gates (time, weather, moon, location, presence, fog, chain prerequisites resolved after their stage) to build the active law list per stage, sorted by priority.
- **Integer math only.** Multiplications round toward zero after each law. Keeps everything predictable and enumerable.
- **Trace everything.** The trace powers the Spiegel instrument, debugging, the codex "why" view, and bot tests.

### 22.5 Milestone mapping
- **M0 (generator):** `rng`, `grammar/*`, templates for Ring 0–1 (threshold, opposition, time gate, time shift, vessel mute/amplify, catalyst, inhibitor, capacity, effect signature, form, side-effect), `generate/*` without validation, `engine/brew` + `observe`, CLI printing a world and running a few sample brews. Tests: determinism, coverage, bins.
- **M1 (bot):** `solver/*` with exhaustive Ring 0 identification, the adversary search, Apprentice + Scholar bots, structural validation, metrics, the 1,000-seed run printing a difficulty histogram and failure reasons. Tests: adversary finds known ambiguous hand-built worlds; exhaustive and adversarial agree on 100 small seeds.
- Templates beyond Ring 1 come in after M4's fun check, in ring order.

---

## 23. Tuning numbers

Initial values; all live in `grammar/invariants.ts` and `generate/*` config, to be tuned with M1's distribution and M4's playtest.

| Knob | Initial | Notes |
|---|---|---|
| Material component range | −3..+3 | |
| Non-zero components per material | 1: 15%, 2: 60%, 3: 25% | |
| Bins without instrument | 0 / 1–2 / 3+ | consider 0 / 1–2 / 3–4 / 5+ in later rings |
| Max steps | 3 (Ring 0), 4 (Ring 1+), 5 (Ring 3+) | |
| Dose | 1–3 | |
| Side-effect threshold | |E| ≥ 3 | |
| Warning margin | capacity − 1 | |
| Probe | halve toward zero | |
| Brew time | 10–30 in-game minutes | a day ≈ 10–15 real minutes (CONCEPT) |
| Experiments per day (practical) | 8–15 | limited by clock and stock |
| Ring 0 target | 15–35 Apprentice experiments, 2–3 days | |
| Law identifiability window | 3–15 Apprentice experiments | |
| Anomalies per ring (0–3) | 1–3 | |
| Reroll attempts per stream | 8 | then reroll world |

---

## 24. Open questions

1. ~~Exact numbers vs senses~~ **Decided (Seb, 2026-12-19):** senses first; each instrument shows one channel as an exact number.
2. ~~What is the fog?~~ **Decided (Seb, 2026-12-19):** *das Vergessene*, a magic fog that ordinary light cannot remove (16.5).
3. ~~Permanent upgrades~~ **Decided (Seb, 2026-12-19):** General Knowledge only, small, per quest (section 20). Open: the exact entry pool.
4. **Keeper strain (12.5):** in or out? It adds creepiness but costs clarity.
5. **How much of the grammar to teach** in the tutorial (invariants 1–9 told vs discovered).
6. **Ideas layer (19):** confirm it reuses this engine before building the engine generically, or keep the engine matter-only until then. Recommendation: keep types generic from the start, it costs little.
7. **Combat depth vs pace:** how many awake axes before fights get too heavy to read at night? Proposal: creatures use at most 2 non-zero axes until Ring 2.
8. **Lamps and the garden as the start:** Seb floated starting with a garden ringed by fog lamps (section 17). Adopted as the working start; confirm once M5 makes it playable.
