// Vessels (MAGIC.md 7.5): capacities and form biases are fixed grammar, the same in every world.
export const FORMS = ["Tinktur", "Pulver", "Salbe", "Rauch", "Bannding"] as const;
export type Form = (typeof FORMS)[number];

export type VesselDef = { readonly id: string; readonly name: string; readonly capacity: number; readonly form: Form; readonly ring: number; readonly price: number; readonly warning: string };

export const VESSELS: readonly VesselDef[] = [
  { id: "clay", name: "Tonschale", capacity: 5, form: "Pulver", ring: 0, price: 0, warning: "die Tonschale knackt leise" },
  { id: "iron", name: "Eisentopf", capacity: 8, form: "Tinktur", ring: 0, price: 0, warning: "der Topf summt bedrohlich" },
  { id: "glass", name: "Glaskolben", capacity: 6, form: "Tinktur", ring: 1, price: 12, warning: "das Glas knistert" },
  { id: "bone", name: "Knochenbecher", capacity: 4, form: "Bannding", ring: 1, price: 18, warning: "der Becher wird warm wie Haut" },
  { id: "copper", name: "Kupferkessel", capacity: 9, form: "Rauch", ring: 2, price: 30, warning: "der Kessel singt" },
  { id: "pewter", name: "Zinnkrug", capacity: 5, form: "Salbe", ring: 1, price: 14, warning: "der Krug beschlägt von innen" },
  { id: "stone", name: "Steinschale", capacity: 10, form: "Pulver", ring: 2, price: 26, warning: "in der Schale knirscht es" },
  { id: "silver", name: "Silberschale", capacity: 7, form: "Salbe", ring: 3, price: 40, warning: "die Schale läuft schwarz an" },
  { id: "amber", name: "Bernsteinphiole", capacity: 6, form: "Rauch", ring: 3, price: 45, warning: "in der Phiole bewegt sich ein Schatten" },
];

export const vesselById = (id: string): VesselDef => {
  const v = VESSELS.find((x) => x.id === id);
  if (!v) throw new Error(`Unbekanntes Gefäß ${id}`);
  return v;
};

/** "Im Eisentopf", "In der Steinschale": where something happens, by a vessel's name. */
export const imGefaess = (name: string): string => `${/(schale|phiole)$/.test(name) ? "In der" : "Im"} ${name}`;
