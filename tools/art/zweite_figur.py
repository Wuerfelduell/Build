"""Zeichnet die zweite Hüterfigur (Spielmodus zu zweit) aus der ersten: gleiche Textquellen, roter statt grüner Mantel.

Codex hat hueter2 nur stehend und nach unten gehend gezeichnet, mit genau zwei getauschten Farben (m, M -> r, R). Dieses
Skript schreibt die fehlenden Textquellen (Gehen, Gesten, Kampf) und ihre Zeilen in der Liste; vorhandene bleiben.

    python3 tools/art/zweite_figur.py && python3 tools/art/pixel.py figuren && python3 tools/art/atlas.py figuren
"""
from pathlib import Path

ART = Path(__file__).resolve().parent
LISTE = ART / "listen/figuren.tsv"
zeilen = LISTE.read_text(encoding="utf8").splitlines()
da = {z.split("\t")[0] for z in zeilen}
neu = []
for z in zeilen:
    datei, groesse, text = z.split("\t")[:3]
    if not datei.startswith("hueter_"):
        continue
    ziel = datei.replace("hueter_", "hueter2_", 1)
    if ziel in da:
        continue
    kopf, *raster = (ART / "quellen/figuren" / datei).with_suffix(".txt").read_text(encoding="utf8").splitlines()
    raster = [r.translate(str.maketrans("mM", "rR")) for r in raster]
    kopf = kopf.replace("hueter_", "hueter2_", 1)
    (ART / "quellen/figuren" / ziel).with_suffix(".txt").write_text("\n".join([kopf, *raster]) + "\n", encoding="utf8")
    neu.append(f"{ziel}\t{groesse}\tKoop: {text}")
if neu:
    LISTE.write_text("\n".join(zeilen + neu) + "\n", encoding="utf8")
print(f"{len(neu)} Bilder ergänzt")
