// Tags (MAGIC.md 3.5). Surface tags are visible from the start; hidden tags must be inferred.
export const TAGS = ["metal", "salt", "ash", "organic", "liquid", "living", "bone", "glass", "perishable", "fogtouched", "hollow", "sacred", "twin"] as const;
export type Tag = (typeof TAGS)[number];
export const HIDDEN_TAGS: readonly Tag[] = ["fogtouched", "hollow", "sacred", "twin"];
export const TAG_LABEL: Readonly<Record<Tag, string>> = {
  metal: "Metall", salt: "Salz", ash: "Asche", organic: "Organisch", liquid: "Flüssig", living: "Lebend", bone: "Knochen",
  glass: "Glas", perishable: "Verderblich", fogtouched: "Nebelberührt", hollow: "Hohl", sacred: "Geweiht", twin: "Zwilling",
};
/** A tag as a thing in a sentence ("Flüssiges erstickt ..."). */
export const TAG_WORT: Readonly<Record<Tag, string>> = {
  ...TAG_LABEL, organic: "Organisches", liquid: "Flüssiges", living: "Lebendiges", perishable: "Verderbliches", fogtouched: "Nebelberührtes", hollow: "Hohles", sacred: "Geweihtes",
};
/** The same after "mit" and "von". */
export const TAG_MIT: Readonly<Record<Tag, string>> = {
  ...TAG_LABEL, organic: "Organischem", liquid: "Flüssigem", living: "Lebendigem", perishable: "Verderblichem", fogtouched: "Nebelberührtem", hollow: "Hohlem", sacred: "Geweihtem",
};
/** Tags laws may key on (catalyst, inhibitor, taboo...). */
export const LAW_TAGS: readonly Tag[] = ["metal", "salt", "ash", "organic", "liquid", "living", "bone"];
