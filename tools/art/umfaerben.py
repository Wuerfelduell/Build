"""Färbt die Nebelakten-UI-Bögen grün-schwarz um, mit festen Farbrollen statt Helligkeit.
Aufruf: python3 tools/art/umfaerben.py   (liest public/ui/nebelakten, schreibt public/ui/letzthof)

Rollen:
- Füllung (die Fläche innen im 9-Slice-Rahmen, Papier oder Leder): wird sehr dunkel grün-schwarz, die Körnung bleibt
  (Helligkeitsreihenfolge erhalten, nur in einen engen dunklen Bereich gedrückt).
- Warme Farben (Messing, Holz, Leder am Rand): Farbton wird zu Moosgrün gedreht, Helligkeit bleibt.
- Kalte Farben (Nachtblau der Umrisse und Schatten): werden grünlich-schwarz.
Zahlen zum Drehen stehen oben; danach das Skript neu laufen lassen."""
from pathlib import Path
import colorsys
from PIL import Image

QUELLE, ZIEL = Path("public/ui/nebelakten"), Path("public/ui/letzthof")
GRUEN = 128 / 360          # Zielton für Messing und Holz
GRUEN_DUNKEL = 150 / 360   # Zielton für Umrisse und Füllung
FUELL_V = (0.055, 0.135)   # Helligkeitsbereich der Füllung
# 9-Slice-Rahmen: Bild -> (x, y, b, h, Rand). Die Farben im Innenfeld sind die Füllung.
RAHMEN = {
    "07_01_dialogue_frame": (0, 0, 48, 48, 9), "14_05_quest_log_frame": (0, 0, 48, 48, 12),
    "battle_menu": (0, 0, 48, 48, 16), "A_10_shop": (0, 0, 48, 48, 16), "G_03_loot_ui": (96, 0, 48, 48, 16),
    "AE_zeitung": (0, 0, 48, 48, 16), "spielstand_rahmen": (0, 0, 48, 48, 8), "laden_rahmen": (0, 0, 48, 48, 8),
    "BP_korruption_rahmen": (0, 0, 48, 48, 16), "battle_result": (0, 96, 48, 48, 16),
}

def hsv(c): return colorsys.rgb_to_hsv(*(x / 255 for x in c))
def rgb(h, s, v): return tuple(round(x * 255) for x in colorsys.hsv_to_rgb(h % 1, max(0, min(1, s)), max(0, min(1, v))))

def fuellfarben(im, name):
    if name not in RAHMEN: return {}
    x, y, w, h, r = RAHMEN[name]
    px = lambda i, j: im.getpixel((i, j))
    center = {px(i, j)[:3] for j in range(y + r, y + h - r) for i in range(x + r, x + w - r) if px(i, j)[3] > 0}
    # Körnung reicht bis an den Rand heran: Farben im halben Rand, die im äußeren Rahmenband nicht vorkommen, sind auch Füllung
    m = max(2, r // 2)
    band = {px(i, j)[:3] for j in range(y, y + h) for i in range(x, x + w)
            if px(i, j)[3] > 0 and (i - x < m or j - y < m or x + w - 1 - i < m or y + h - 1 - j < m)}
    near = {px(i, j)[:3] for j in range(y + m, y + h - m) for i in range(x + m, x + w - m) if px(i, j)[3] > 0}
    cols = center | {c for c in near if any(abs(hsv(c)[0] - hsv(f)[0]) < 0.08 for f in center)}
    if not cols: return {}
    vs = [hsv(c)[2] for c in cols]
    lo, hi = min(vs), max(vs)
    global INNEN
    INNEN = (x + m, y + m, x + w - m, y + h - m)
    return {c: FUELL_V[0] + ((hsv(c)[2] - lo) / (hi - lo) if hi > lo else 0.5) * (FUELL_V[1] - FUELL_V[0]) for c in cols}

INNEN = None

def neu(c, fill, i=None, j=None):
    h, s, v = hsv(c)
    # Füllfarben gelten nur innen; außen bleibt dieselbe Farbe eine Randfarbe
    inside = INNEN is None or i is None or (INNEN[0] <= i < INNEN[2] and INNEN[1] <= j < INNEN[3])
    if c in fill and inside: return rgb(GRUEN_DUNKEL, 0.35, fill[c])
    deg = h * 360
    if s < 0.08: return rgb(GRUEN_DUNKEL, 0.12, v)                       # Grau: nur leicht grün
    if deg <= 75 or deg >= 300:                                          # warm: Messing, Holz, Leder
        return rgb(GRUEN + ((deg + 60) % 360 - 95) / 360 * 0.4, s * 0.8, v * 0.97)
    if 160 <= deg <= 270:                                                # kalt: Nachtblau
        return rgb(GRUEN_DUNKEL, s * 0.55, v * 0.75)
    return rgb(GRUEN, s * 0.7, v)                                        # Rest: grünlich

ZIEL.mkdir(parents=True, exist_ok=True)
for p in sorted(QUELLE.glob("*.png")):
    im = Image.open(p).convert("RGBA")
    INNEN = None
    fill = fuellfarben(im, p.stem)
    # Eine Füllfarbe, die auch am Rand groß vorkommt, bleibt eine Randfarbe (sonst wird der Rahmen mit dunkel).
    px = im.load(); cache = {}
    for j in range(im.height):
        for i in range(im.width):
            r, g, b, a = px[i, j]
            if a:
                c = (r, g, b)
                key = (c, c in fill and INNEN is not None and INNEN[0] <= i < INNEN[2] and INNEN[1] <= j < INNEN[3])
                if key not in cache: cache[key] = neu(c, fill, i, j) if key[1] else neu(c, {k: v for k, v in fill.items() if INNEN is None})
                px[i, j] = (*cache[key], a)
    im.save(ZIEL / p.name)
    print(p.name, len(cache), "Farben,", len(fill), "Füllung")
