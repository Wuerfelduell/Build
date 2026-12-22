# Fehlerjagd-Skripte (2026-12-22)
Need a dev server of the repo on port 5199 (co-op: 5197) and the saves next to the scripts.
- `node affe2.mjs <seed> <save|neu> <seconds> [hoch|quer]`: random player with rules (halte = open pages, no NaN/undefined text, stock never negative, mode fits journey ...)
- `node koopaffe.mjs <seed> <save> <seconds>`: the same with two keepers on ?koop
- `node koop1.mjs`: fixed co-op walk (pages, morning, journey, reload)
- `node leck.mjs`: heap, textures, listeners over map changes; `perf1/perf2.mjs`: frame JS time; `touch.mjs`: pad and tapping
- `fuzz.ts` (put into tools/): rules fuzzer without a browser
Saves: st-r1 (ring 1), st-r3 (ring 3), st-gr (border), st-lang (day 90).
