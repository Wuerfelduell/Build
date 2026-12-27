// Nur im Kindprozess. Wie tools/pruefstand/adapter.ts gibt dieser Adapter dem
// Lauf-Bot die bereits geprüfte Welt. Die Spielmodule selbst bleiben unverändert.
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { day, phase, advance as vorspulen, type RunState } from '../../src/game/run.ts'
import { nebelOf } from '../../src/game/nebel.ts'
import type { World } from '../../src/magic/types.ts'
export * from '../../src/game/run.ts'

const world: World = JSON.parse(readFileSync(0, 'utf8'))
const cli = new URL('../../tools/lauf-cli.ts', import.meta.url)
registerHooks({
  resolve(name, context, next) {
    if (context.parentURL === cli.href &&
        ['../src/game/run.ts', '../src/magic/solver/identify.ts'].includes(name)) {
      return { url: import.meta.url, shortCircuit: true }
    }
    return next(name, context)
  },
})
export const generateCheckedWorld = () => ({ world })
export const solveOuterRings = () => [{ world }]

const bilder: Record<string, RunState> = {}
let nacht: RunState | undefined

export function advance(...args: Parameters<typeof vorspulen>) {
  const [s] = args
  // Den ersten Zeitpunkt der Nacht merken, damit auch unter Last genug
  // Zeit für den Knopf „Bis zum Morgen“ bleibt.
  const tag = day(s)
  if (phase(s) === 'night' && (!nacht || day(nacht) !== tag)) {
    nacht = structuredClone(s)
  }
  vorspulen(...args)
  if (day(s) === tag || !nacht || day(nacht) !== tag) return
  if (s.nacht?.ringOpened) {
    bilder['ring' + s.ring] = structuredClone(s)
    if (s.ring === 1) bilder.vorRing = nacht
  }
  if (!bilder.sieg && nebelOf(s).epilog === 'offen' && !nebelOf(nacht).erinnert) {
    bilder.vorSieg = nacht
    bilder.sieg = structuredClone(s)
  }
}

process.once('beforeExit', () => console.log(JSON.stringify(bilder)))
