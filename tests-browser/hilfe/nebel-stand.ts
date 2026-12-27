import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadContent } from '../../src/dorf/load.ts'
import { BALANCE } from '../../src/game/balance.ts'
import { startJourney } from '../../src/game/journey.ts'
import { advance, day, newRun, requestOf, type RunState } from '../../src/game/run.ts'
import type { World } from '../../src/magic/types.ts'

/** Der reguläre Bot spielt bis zum Sieg, eine zweite Hüterin lässt das
 * letzte Licht erlöschen. Alle Zustände entstehen über die echten Spielregeln. */
export function nebelStaende(world: World): Record<string, RunState> {
  const env = { ...process.env }
  for (const key of ['DUMP', 'DUMPRING', 'DUMPGRENZE']) delete env[key]
  const bot = spawnSync(process.execPath, [
    '--experimental-transform-types', '--no-warnings',
    '--import', new URL('./nebel-bot.ts', import.meta.url).href,
    fileURLToPath(new URL('../../tools/lauf-cli.ts', import.meta.url)), world.seed, '40',
  ], { env, input: JSON.stringify(world), encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 })
  if (bot.error) throw bot.error
  if (bot.status !== 0) throw new Error(bot.stderr)
  const staende: Record<string, RunState> = JSON.parse(bot.stdout.trim().split('\n').at(-1)!)
  for (const ziel of ['vorRing', 'ring1', 'ring3', 'vorSieg', 'sieg']) {
    if (!staende[ziel]) throw new Error('Bot erreichte ' + ziel + ' nicht: ' + bot.stdout.split('\n').slice(-6, -2).join('\n'))
  }

  const c = loadContent()
  const reise = newRun(world.seed, c, { world })
  advance(reise, BALANCE.daySeconds * (BALANCE.einstieg.reiseAbTag - 1), c)
  const auftrag = reise.requests.find(r => r.status === 'open' && requestOf(c, r)?.journey)
  const pfad = structuredClone(reise)
  if (!auftrag || !startJourney(pfad, c, auftrag.id).ok) throw new Error('Kein Auftrag mit Weg')

  // Bei der Ringöffnung erworbene Lehrbuchseiten stehen für den Neustart bereit.
  const verlust = structuredClone(staende.ring1!)
  let vorVerlust: RunState | undefined
  for (let tag = day(verlust); tag <= 50 && !verlust.lost; tag++) {
    advance(verlust, BALANCE.daySeconds * (tag - 0.25) - verlust.time, c)
    vorVerlust = structuredClone(verlust)
    advance(verlust, BALANCE.daySeconds / 4, c)
  }
  if (!vorVerlust || !verlust.lost) throw new Error('Der Nebel hat die Werkstatt nicht erreicht')
  return { ...staende, reise, pfad, vorVerlust, verlust }
}
