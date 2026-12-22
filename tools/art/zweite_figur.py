"""Zeichnet die zweite Hüterfigur (Spielmodus zu zweit) aus der ersten: gleiche Bilder, roter statt grüner Mantel.

Codex hat hueter2 nur stehend und nach unten gehend gezeichnet, mit genau zwei getauschten Farben. Dieses Skript tauscht
sie in allen Bildern hueter_* (Gehen, Gesten, Kampf), ergänzt das Manifest und lässt vorhandene hueter2-Bilder in Ruhe.
Danach: python3 tools/art/atlas.py figuren

    python3 tools/art/zweite_figur.py
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "public/art/manifest/figuren.json"
FARBEN = {(52, 80, 58): (74, 36, 32), (79, 122, 69): (168, 72, 58)}

eintraege = json.loads(MANIFEST.read_text(encoding="utf8"))
da = {e["datei"] for e in eintraege}
neu = []
for e in eintraege:
    if not e["datei"].startswith("hueter_"):
        continue
    ziel = e["datei"].replace("hueter_", "hueter2_", 1)
    if ziel in da:
        continue
    img = Image.open(ROOT / e["ordner"] / e["datei"]).convert("RGBA")
    img.putdata([(*FARBEN.get(p[:3], p[:3]), p[3]) for p in img.getdata()])
    img.save(ROOT / e["ordner"] / ziel)
    neu.append({**e, "datei": ziel})
if neu:
    MANIFEST.write_text(json.dumps(eintraege + neu, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
print(f"{len(neu)} Bilder ergänzt")
