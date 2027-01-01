// All gameplay numbers in one place (Seb balances). Magic numbers live in src/magic/grammar/invariants.ts.
export const BALANCE = {
  /** Real seconds per in-game day (Nebelakten clock: 10 minutes). */
  daySeconds: 600,
  /** Share of the day per phase, starting at dawn: dawn, day, dusk, night. */
  phaseShares: [0.1, 0.45, 0.1, 0.35] as readonly number[],
  /** In-game minutes a brew takes (advances the clock). */
  brewMinutes: 20,
  probeMinutes: 10,
  /** Starting stock per ring-0 material. */
  startStock: 6,
  /** Materials regrow at their source each dawn (ring 0 village sources). */
  sourceRefill: 2,
  sourceMax: 6,
  /** In-game minutes one gathering at the well takes (per kind; "Alles sammeln" pays it for each kind). */
  gatherMinutes: 15,
  startCoins: 6,
  /** Garden: beds at the start, days until harvest, yield per harvest. */
  gardenBeds: 3,
  growDays: 2,
  harvest: 3,
  /** Requests: how many at the start, new ones per dawn (max open). */
  startRequests: 3,
  requestsPerDawn: 1,
  maxOpenRequests: 4,
  /** From ring 1 on a second request comes at dawn while at most this many are open (a quick keeper gets more work). */
  secondRequestUpTo: 1,
  /** Which request comes next (offerRequest): the lowest score wins. A random share of 1, then these on top. */
  requestMix: {
    /** Per request this person already has open, and per one they ever brought (counted up to 4). */
    askerOpen: 3, askerBefore: 0.5,
    /** Same domain as the last request; belongs to the newest open ring; goes on with a chain; first request of a newcomer. */
    sameDomain: 0.5, newestRing: -0.8, chain: -1, newcomer: -1.2,
    /** The village, or the asker, is afraid of what the request is about (gerede.ts). */
    angst: -0.7,
  },
  /** Settlers wait in the fog and move in one per dawn, two while at least this many are waiting. The first of a ring comes at once. */
  settlersTwoFrom: 4,
  /** Missed requests whose text says someone vanishes (ifIgnored.gone): an = false switches it off, then only the text tells it.
   *  They come back after this many nights while a story, a secret or a page still needs them, or if fewer than
   *  `mindestens` people would be left. Otherwise they stay gone. */
  fort: { an: true, naechte: 4, mindestens: 8 },
  /** Missed requests that hurt someone or cost them their house (ifIgnored.hurt, .house); an = false switches both off.
   *  Hurt people rest and bring no new requests for wundeNaechte nights, or until the keeper cares for them (pflegeMuenzen,
   *  or a healing bottle for more trust). Without a roof they pay ohneDachLohn of the coins until bauStufen parts are
   *  rebuilt: the keeper can add one a day for bauMuenzen, the neighbours add one every nachbarnAlle nights by themselves. */
  folgen: { an: true, wundeNaechte: 4, pflegeMuenzen: 3, pflegeVertrauen: 6, heilVertrauen: 12, ohneDachLohn: 0.5, bauStufen: 3, bauMuenzen: 4, bauVertrauen: 4, fertigVertrauen: 8, nachbarnAlle: 3, gesundMin: 4 },
  /** Anschreiben: how far below 0 coins the Krämer lets a vessel push the keeper (0 = no credit). Nothing else is sold on credit. */
  creditMax: 40,
  /** Meisterschritte (meisterschritte.ts): coins per milestone, after the Erste Schritte. */
  meister: { lohn: 5 },
  /** Ausbau der Werkstatt (ausbau.ts): one-off buys at the Krämer. */
  ausbau: {
    price: {
      korb: 12, winde: 20, docht: 30, kessel: 25,
      kompost: 8, regentonne: 14, beet4: 10, beet5: 15, beet6: 20,
      werkbank2: 18, werkbank3: 35, sanduhr: 16, pinnwand: 15, schrein: 20, truhe: 12, bett: 22, staender: 28, lehrling: 30, bank: 12,
    },
    windeExtra: 1, dochtNaechte: 1, kesselExtra: 2,
    /** Werkbank: in-game minutes each stage saves per brew. Sanduhr: share of the time processing takes. Pinnwand: days more for new requests with a deadline. */
    werkbankMinuten: 5, sanduhrZeit: 0.5, pinnwandTage: 1,
    /** Kodexschrein: coins more per law. Truhe: coins more per bottle sold. Bett: life more out on the paths. Bank: trust more per daily talk. */
    schreinMuenzen: 2, truheMuenzen: 1, bettLeben: 3, bankVertrauen: 1,
    /** Ranks of the workshop: from how many upgrades on, and the fog levels each new rank pushes back. */
    rangAb: [3, 7, 12, 17] as readonly number[], rangNebel: 1,
  },
  /** The garden beyond the plain harvest (garten.ts). */
  garten: {
    /** Watering: minutes, how many waterings a plant needs (rain counts), and what that adds to its harvest. */
    giessMinuten: 5, guesse: 2, gussPlus: 1,
    /** Soil: points from which each better stage begins, what each stage adds to a harvest, points per harvest. */
    bodenAb: [4, 12, 24] as readonly number[], bodenPlus: [1, 2, 3] as readonly number[], bodenProErnte: 1,
    /** Compost: ingredients per portion of earth (one portion = one soil point). */
    kompostJeErde: 3,
    /** "Überfluss": the one button on the heap keeps this many of everything. */
    kompostBehalten: 8,
    /** Fog blossoms (three per plant): coins for each, extra harvest of that plant from then on, every how many the fog falls back and by
     *  how much, and after how many harvests of a plant its hour is known, then its moon, then its weather. */
    blueteMuenzen: 3, bluetePlus: 1, blueteNebelJe: 3, blueteNebel: 1, hinweisNach: [1, 2, 3] as readonly number[],
    /** The Krämer's orders: first day, days to deliver, days of rest after one, amount (one more per `mehrAlle` delivered, up to mehrMax), coins per piece by rarity,
     *  and how much likelier a garden plant is asked for than something from the wayside. */
    bestellung: { abTag: 3, frist: 5, pause: 1, menge: 3, mehrAlle: 2, mehrMax: 4, pflanzenGewicht: 3, preis: { common: 2, uncommon: 3, rare: 4 } as Record<"common" | "uncommon" | "rare", number> },
    /** Apprentices: how many ingredients they bring from the sources each morning. */
    lehrlingSammelt: 4,
    /** And how much more whoever helped trusts the keeper afterwards. */
    lehrlingVertrauen: 1,
  },
  /** Handgriffe (handgriffe.ts): the lasting part of the General Knowledge. Goals are counted over all runs; then what each one gives. */
  handgriffe: {
    ziel: { erdhand: 12, viertesBeet: 60, bluetenkunde: 6, ruhigeHand: 60, volleRegale: 250, handschlag: 8, augenmass: 10, schoenschrift: 15, dochtschere: 15, guterRuf: 20, dickeHaut: 12, wegkunde: 10 },
    erde: 2, probeMinuten: 5, vorrat: 1, muenzen: 4, rabattProzent: 10, gesetzMuenzen: 1, meisterNaechte: 1, vertrauen: 3, leben: 2, funde: 1,
  },
  /** Krämer buys bottles: coins for one without a sign (träge) and one with a sign. */
  sellPlain: 1,
  sellSigned: 2,
  /** Seeds at the Krämer, by rarity (a plant brewed away can always be sown again). */
  seedPrice: { common: 2, uncommon: 3, rare: 5 } as Record<"common" | "uncommon" | "rare", number>,
  /** Days before a plain request (no story, no path) can come again, once every fresh one has been taken. */
  repeatAfterDays: 4,
  /** Nachfragen: how often per request and day a villager tells something new. */
  askPerDay: 2,
  /** Processing stations: in-game minutes per unit (bury: once, ready at the next dawn; moonlight only at night). */
  processing: {
    grind: { minutes: 10 }, burn: { minutes: 10 }, steep: { minutes: 30 }, distil: { minutes: 40 },
    freeze: { minutes: 20 }, bury: { minutes: 15 }, moonlight: { minutes: 30 },
  },
  /** Brewing kettle (Braukessel, rezepte.ts): portions per batch, extra in-game minutes per portion beyond the first. */
  kettle: { maxBatch: 4, minutesPerExtra: 10 },
  /** Die hohe Kunst, from ring 1 on (kunst.ts): bottles that ripen, two effects in one bottle, Meisterstücke, practised recipes.
   *  Everything here only helps; no ring, request or lamp needs it. */
  kunst: {
    /** Reiferegal: places, points from which a bottle is "gereift" and "edel" (a good neighbour gives one point a night, a bad one
     *  takes one), strength each stage adds (never above staerkeMax), and coins more per stage when sold. */
    plaetze: 5, reifAb: [2, 6] as readonly number[], reifStaerke: 1, staerkeMax: 5, reifMuenzen: [0, 2, 5] as readonly number[],
    /** Coins once everything about one basic tone is known. */
    tonMuenzen: 2,
    /** Mischkelch: from which ring two bottles can be joined, in-game minutes, coins more for such a bottle. */
    mischenAbRing: 2, mischMinuten: 20, zweiklangMuenzen: 3,
    /** Meisterstücke: coins and fog relief by ring (index = ring), and what the finished ones do. */
    stueckMuenzen: [0, 10, 15, 25] as readonly number[], stueckNebel: [0, 1, 1, 1] as readonly number[],
    regalPlus: 2, freieProben: 1, glockeNaechte: 1, dochtNaechte: 1, letztesNebel: 3,
    /** Practised recipes: bottles from which a recipe is "geläufig", "sicher", "im Schlaf"; minutes saved from the first on,
     *  free bottles in a kettle batch of at least `gratisAb` portions from the second on, ripening points a bottle starts with from the third on. */
    uebungAb: [4, 10, 20] as readonly number[], uebungMinuten: 5, gratisAb: 3, gratis: 1, uebungReife: 1,
    /** Fog blossoms and the shelf: ripening points a bottle starts with per blossom its best plant has given, and at most. */
    blueteReife: 1, blueteReifeMax: 2,
    /** A ripe bottle handed to somebody: trust more by stage. The coins are the Krämer's (reifMuenzen). */
    reifVertrauen: [0, 5, 10] as readonly number[],
  },
  /** Fog: level 0 (clear) .. lossLevel (workshop swallowed, run lost). */
  fogStart: 2,
  fogLossLevel: 10,
  /** Per night: base creep, per overdue request, per fog-calling brew, per working lamp (negative). */
  fogBase: 1,
  fogPerOverdue: 1,
  fogPerCall: 1,
  fogPerLamp: -1,
  fogPerBackfire: 1,
  /** Every this many fog levels a house at the edge is swallowed (its people are forgotten). */
  fogLevelsPerHouse: 2,
  /** Lamps: nights a fuel burns (per potency). How many lamps open the next ring stands in nebel-werte.ts (lampenFuerRing). */
  lampNightsPerPotency: 1,
  lampNightsBase: 2,
  /** Fog drops by this when a ring opens. */
  ringOpenRelief: 3,
  /** When a ring opens the settlement chips in, enough to buy one new vessel of that ring (so a lamp is always affordable). */
  ringGiftCoins: [0, 20, 30, 40] as readonly number[],
  /** When a ring opens: every new non-plant material gets a source at the fog edge, every new plant this many seeds. */
  ringSourceStart: 2,
  ringPlantSeeds: 2,
  /** Trust change per delivery. */
  trustSuccess: 15,
  trustFail: -10,
  trustOverdue: -20,
  /** Gespräche (gespraech.ts): trust thresholds for gifts (ingredients, coins + lore, a night watch against the fog),
   *  trust per daily talk and how far talking alone can carry it, the trust needed to hear gossip per bond strength (1-5),
   *  to be told what you saw, to hear someone else's secret, and to make someone confess a lie.
   *  Keep the thresholds on the trust words' borders (0, 25, 50, 75: gespraech.ts vertrauenWort), the UI names them by word.
   *  redenBis >= gesehenAb: watching + daily talk alone reach every routine secret, in every world. */
  leute: {
    stufen: [25, 50, 75] as readonly number[],
    redenPlus: 2, redenBis: 30,
    tratschAb: [-30, 0, 0, 25, 50] as readonly number[],
    gesehenAb: 25, wissenAb: 50, beichteAb: 50, beichtePlus: 10, abwehrMinus: -5,
    gabeZutaten: 2, gabeMuenzen: 8, wacheNebel: 1,
    /** Secrets that hide a thing (gespraech.ts FOLGEN): trust to ask for it, fog the court's seal pushes back, coins from the ferryman's jars. */
    folgeAb: 25,
    /** Trust to hear what someone knows of the old master's magic (geruechte.ts), once a day. */
    meisterAb: 0,
    /** Evening visits (gespraech.ts besuch): chance per day, trust needed, fog level from which they come to warn. */
    /** Trust when someone's whole story is told (all secrets, the lie confessed). */
    ganzPlus: 15,
    /** Giving a potion without sign (a failed brew): trust, once a day, and how far gifts alone can carry it. */
    schenkenPlus: 3, schenkenBis: 45,
    /** Story threads (Fäden): fog relief when one comes together, more for the great reveal; chance per night of a night sign. */
    /** Calling Ambros by his baptismal name after the great reveal. */
    taufnamePlus: 20,
    fadenNebel: 1, fadenGrossNebel: 3, zeichenChance: 0.7,
    besuchChance: 0.5, besuchAb: 25, besuchNebel: 6, siegelNebel: 2, muenzenKrug: 12,
    /** Der Ruf (gespraech.ts nachtRuf): from which day and fog level the fog calls a sleeper to the edge at night,
     *  chance per night (rufChanceRuhig: below that fog level, once ring 1 is open), trust for waking them in time, trust lost when nobody came before dawn. */
    rufAbTag: 3, rufNebel: 4, rufChance: 0.35, rufChanceRuhig: 0.12, rufPlus: 12, rufMinus: 10,
  },
  /** Codex: clarity (fog relief) per confirmed law. */
  codexRelief: 1,
  /** Discovery (entdeckung.ts): coins per law written into the codex; coins and fog relief once every law of a ring is in it. */
  entdeckung: { gesetzMuenzen: 3, ringMuenzen: 10, ringNebel: 1 },
  /** First days (einstieg.ts): nights the old master's lamp still burns at the start (0 = none), coins per
   *  "Erster Schritt", extra coins when all are done, and per ring the share of amount guesses on a lamp note (the master's in ring 0, a settler's later) that must
   *  hold a lamp (higher = more amounts written down, easier), and from which day the first path into the fog is offered first.
   *  zettelSaat: how many of each garden plant a note needs come along with it (a front needs several lamps at once). */
  /** Die Geschichte (geschichte.ts): trust a person needs before handing over a page of the old master, and at most
   *  how many pages each kind of place gives per day (workshop, lamp post, won fight). Dreams: chance per night,
   *  and how many fog levels closer the dreams come per day of the run (a calm run dreams too). */
  geschichte: { blattAb: 25, werkstattProTag: 1, laterneProTag: 1, kampfProTag: 1, traumChance: 0.75, traumNaeher: 0.5 },
  einstieg: { meisterNaechte: 3, lohn: 2, lohnAlle: 5, zettelTreffer: [0.25, 0.2, 0.15, 0.12] as readonly number[], reiseAbTag: 2, ringZettel: true, zettelSaat: 4, neulingTage: 4, neulingRing: 3, theorienAb: 5, werkbankAb: 3 },
} as const;
