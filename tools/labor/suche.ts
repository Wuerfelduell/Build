import { verzeichnis, stufen } from "./katalog.ts";
import { Labor, seeds } from "./messen.ts";
import { staerke } from "./statistik.ts";
import type { Bericht, Gruppe, Studie, Werte, Zahl } from "./typen.ts";

const ideen: { name: string; werte: Werte }[] = [
  { name: "ruhiger", werte: { "balance.fogBase": 0.5, "nebel.grenzeMinStaerke": 3, "window.dodge": 210 } },
  { name: "härter", werte: { "window.dodge": 90, "kampf.keeperHp": 20, "nebel.grenzeNaechte": 4 } },
  { name: "kürzer", werte: { "nebel.naechteFuerRing.1": 1, "nebel.naechteFuerRing.2": 1, "nebel.naechteFuerRing.3": 1, "nebel.grenzeNaechte": 2 } },
];
const sortiere = (a: Studie, b: Studie) => b.staerke - a.staerke || a.pfad.localeCompare(b.pfad, "de");

async function reihen(labor: Labor, basis: Gruppe, zahlen: Zahl[], fein: boolean): Promise<Studie[]> {
  const varianten = zahlen.flatMap(z => stufen(z, fein).map(v => ({ [z.pfad]: v })));
  const gruppen = fein ? await labor.gruppen(varianten, seeds(10))
    : await labor.gruppen(varianten, seeds(2), ["forscher", "kaempfer"]);
  return zahlen.map(({ pfad }) => {
    const reihe = gruppen.filter(g => pfad in g.werte);
    return { pfad, staerke: staerke(basis, reihe), gruppen: reihe };
  }).sort(sortiere);
}

export async function suche(labor: Labor): Promise<Bericht> {
  const katalog = verzeichnis(labor.root);
  console.error("Ausgangslage · alle Profile");
  const basis = (await labor.gruppen([{}], seeds(10)))[0]!;
  // Umstände und Prüfungen ändern im gewöhnlichen Lauf nichts. Sie misst `gesamt`, einzelne `zahl` mit --umstand.
  const verstellbar = katalog.filter(z => !z.fest && !/^(umstaende|pruefungen|grenzen|nachschub|laeufe)\./.test(z.pfad));
  for (const z of katalog) if (z.fest) console.error(z.pfad + " · " + z.hinweis);
  console.error("Grobe Suche · " + verstellbar.length + " Zahlen");
  const grob = await reihen(labor, basis, verstellbar, false);
  const auswahl = grob.slice(0, 20).map(s => katalog.find(z => z.pfad === s.pfad)!);
  console.error("Feine Suche · " + auswahl.map(z => z.pfad).join(", "));
  const fein = await reihen(labor, basis, auswahl, true);
  console.error("Drei gemeinsame Änderungen");
  const messungen = await labor.gruppen(ideen.map(i => i.werte), seeds(10));
  const vorschlaege = ideen.map(({ name }, i) => ({ name, ...messungen[i]! }));
  const { commit, inhalt, sekunden, anzahl } = labor;
  return { commit, inhalt, sekunden, anzLaeufe: anzahl, katalog, basis, grob, fein, vorschlaege };
}
