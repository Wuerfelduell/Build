// All numbers of the fog system in one place (Seb balances). Texts are in content/nebel/nebel.json.
// The fog level itself (0..fogLossLevel), its nightly creep and the lamp relief stay in BALANCE (balance.ts).
export const NEBEL = {
  // ---------- Nebelzungen: at night fog creeps onto a place in Letzthof and blocks it ----------
  /** From this fog level on, tongues can come at night. */
  zungenAbStufe: 3,
  /** Chance per night (0..1) that a tongue comes, at zungenAbStufe; rises per level above it. */
  zungenChance: 0.35,
  zungenChanceProStufe: 0.12,
  /** Below zungenAbStufe the fog still tries: chance per night by open ring, and at the border once the compass is found.
   *  Only one tongue at a time then, never on the well or the lamp posts, and never a calling one. */
  zungenChanceRuhig: [0, 0.2, 0.25, 0.3] as readonly number[],
  zungenChanceGrenze: 0.6,
  /** At most this many tongues at once (never every source of material at once, see nebel.ts). */
  zungenMax: 2,
  /** Kinds of tongue, picked evenly: liegt (fog +zungeNebelProNacht a night), zehrt (takes from its place), ruft (fog +zungeRuftNebel). */
  zungenArten: ["liegt", "liegt", "zehrt", "ruft"] as readonly string[],
  /** After this many nights a tongue lets go by itself, so a place is never blocked for good (0 = never). */
  zungeNaechteMax: 3,
  /** Each night a lying tongue stays, the fog rises by this much. */
  zungeNebelProNacht: 1,
  /** A calling tongue: fog per night. */
  zungeRuftNebel: 2,
  /** A gnawing tongue per night: days a bed's crop falls back, units taken from every source, coins, lamp nights. */
  zehrtWachstumTage: 1,
  zehrtQuelle: 2,
  zehrtMuenzen: 1,
  zehrtLaterne: 1,
  /** Fog relief when a tongue is driven off. */
  zungeVertriebenRelief: 0,
  /** Minimum potency a tongue asks for, per ring (the potion also needs at least the potency the ring can brew). */
  zungeMinStaerke: [1, 1, 2, 2, 3] as readonly number[],
  /** In-game minutes it takes to drive a tongue off or set a ward. */
  zungeMinuten: 10,

  // ---------- Bannzeichen: a ward potion set at a place keeps tongues away ----------
  /** Effects that work as a ward on a place. */
  bannWirkungen: ["ward", "seal", "repel"] as readonly string[],
  /** Nights a ward holds: base + per potency. */
  bannNaechteBasis: 2,
  bannNaechteProStaerke: 1,

  // ---------- Lamps per ring ----------
  /** Working lamps needed on a ring's front to push the fog to the next ring (index = ring; 4 = the fog's own front).
   *  Ring 0 asks one more because the old master's lamp (BALANCE.einstieg) burns there for the first nights. */
  lampenFuerRing: [4, 3, 3, 3, 3] as readonly number[],

  /** Nights in a row they must hold before the ring opens (index = ring; 3 = before the border path shows). From ring 1
   *  on more than one, so every ring's people, plants and stations get some days of their own. */
  naechteFuerRing: [1, 2, 2, 2] as readonly number[],

  // ---------- Late game: Nebelgrenze and Nebelkompass ----------
  /** Highest potency a lamp at the fog border asks for (lower if no fuel of this world can reach it, see grenzFront). */
  grenzeMinStaerke: 4,
  /** Nights in a row the border lamps must hold until the fog gives up what it took. */
  grenzeNaechte: 3,
  /** Anomalien: a brew's fog component from this size on shows its sign even when the fog is thin. */
  anomalieStark: 2,
  /** The fog wall at the border (after the compass, once a day): kinds of fogtouched material and how many of each. */
  wandSorten: 2,
  wandMenge: 3,
  /** Fog relief once the Nebelkompass is found. */
  kompassRelief: 2,
} as const;
