"""Färbt die Nebelakten-UI-Bögen grün-schwarz um (Helligkeit -> grüne Rampe, Alpha bleibt).
Aufruf: python3 tools/art/umfaerben.py   (liest public/ui/nebelakten, schreibt public/ui/letzthof)
Die Rampe nutzt die Farben aus docs/codex/UI-2.md; ändere RAMPE, wenn die Palette sich ändert."""
from pathlib import Path
from PIL import Image

RAMPE = ["#060907", "#0c120e", "#18241c", "#24352a", "#3d6146", "#79c785", "#a7e3a0", "#d6e3d4"]
PAPIER_HELL = ("damage_font", "07_05_interaction")  # Bögen ohne Papierfläche
QUELLE, ZIEL = Path("public/ui/nebelakten"), Path("public/ui/letzthof")

def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
R = [rgb(h) for h in RAMPE]

def farbe(l):  # l = 0..1, linear zwischen den Stufen, danach auf ganze Werte
    x = l * (len(R) - 1); i = min(int(x), len(R) - 2); t = x - i
    return tuple(round(a + (b - a) * t) for a, b in zip(R[i], R[i + 1]))

ZIEL.mkdir(parents=True, exist_ok=True)
for p in sorted(QUELLE.glob("*.png")):
    im = Image.open(p).convert("RGBA"); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
            mx, mn = max(r, g, b), min(r, g, b); s = (mx - mn) / mx if mx else 0
            # Helles, blasses Papier wird dunkle Fläche (Text darauf hell); Messing, Linien und Symbole bleiben hell.
            if l > 0.45 and s < 0.42 and im.width * im.height >= 48 * 48 and not p.name.startswith(PAPIER_HELL):
                l = 0.08 + (1 - l) * 0.45
            px[x, y] = (*farbe(l), a)
    im.save(ZIEL / p.name)
    print(p.name)
