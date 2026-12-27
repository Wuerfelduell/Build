"""Stationsfenster in 320×180, Export in dreifacher Spielgröße."""
import json
from functools import lru_cache
from PIL import Image
from pixel import ROOT, PALETTE

UI = ROOT / "public/ui/schlicht"
BORDERS = json.loads((UI / "rahmen.json").read_text())
canvas = Image.new("RGBA", (320, 180), PALETTE["d"])

# Nur für die Mustertexte im PNG. Das Spiel verwendet weiterhin Pixelify Sans.
LETTERS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", [
    "7e0909097e", "7f49494936", "3e41414122", "7f4141221c", "7f49494941",
    "7f09090901", "3e4141497a", "7f0808087f", "417f41", "2040413f01",
    "7f08142241", "7f40404040", "7f020c027f", "7f0408107f", "3e4141413e",
    "7f09090906", "3e4151215e", "7f09192946", "2649494932", "01017f0101",
    "3f4040403f", "1f2040201f", "7f2018207f", "6314081463", "0708700807",
    "6151494543",
]))


def label(x, y, text, color="w", centered=False):
    columns = [b for char in text for b in bytes.fromhex(LETTERS.get(char, "0000")+"00")]
    if centered:
        x -= len(columns)//2
    for i, mask in enumerate(columns):
        for j in range(7):
            if mask & (1 << j):
                canvas.putpixel((x+i, y+j), PALETTE[color])


@lru_cache(None)
def asset(name):
    with Image.open(UI / (name + ".png")) as img:
        return img.convert("RGBA")


def place(name, x, y):
    canvas.alpha_composite(asset(name), (x, y))


def panel(name, x, y, width, height):
    img = asset(name)
    r = BORDERS[name + ".png"]["rand"]
    # Die Titelfläche reicht vier Pixel über die obere Ecke hinaus.
    top = 12 if name == "rah_fenster-titel" else r
    for j in range(height):
        sy = (j if j < top else img.height-height+j if j >= height-r
              else top+(j-top) % (img.height-top-r))
        for i in range(width):
            sx = (i if i < r else img.width-width+i if i >= width-r
                  else r+(i-r) % (img.width-2*r))
            p = img.getpixel((sx, sy))
            if p[3]:
                canvas.putpixel((x+i, y+j), p)


def preview():
    panel("rah_fenster", 8, 6, 304, 168)
    place("ecke_ranke-ol", 13, 11)
    place("ecke_ranke-or", 291, 11)
    label(160, 15, "DIE LETZTE WERKSTATT", centered=True)
    place("trenner_ornament", 136, 24)
    for x, state, title in [(24, "aktiv", "SUD"), (58, "normal", "BUCH"), (92, "normal", "LAGER")]:
        place("reiter_" + state, x, 34)
        label(x+16, 39 if state == "aktiv" else 40, title,
              "G" if state == "aktiv" else "F", True)
    label(199, 39, "ZUTATEN", "F")
    place("dosis_2", 272, 38)
    for x, title, note, state in [(24, "ASCHENMOOS", "GETROCKNET", "an"),
                                  (164, "BLEICHER PILZ", "FRISCH", "aus")]:
        panel("rah_karte-gewaehlt" if state == "an" else "rah_karte", x, 50, 132, 40)
        place("haken_" + state, x+8, 58)
        label(x+26, 61, title)
        label(x+26, 75, note, "F")
        for i in range(3):
            place("stern_voll" if i < (2 if state == "an" else 1) else "stern_leer",
                  x+94+i*10, 74)
    label(24, 102, "HITZE")
    label(24, 119, "KONZENTRATION")
    for i in range(11):
        place("regler_schiene-voll" if i < 6 else "regler_schiene", 120+16*i, 101)
    place("regler_knopf", 212, 99)
    for i in range(44):
        part = "links" if i == 0 else "rechts" if i == 43 else "voll" if i < 32 else "mitte"
        place("balken_konz_" + part, 120+i*4, 118)
    for x in range(24, 296, 16):
        place("trenner_waagrecht", x, 134)
    for x, name, title in [(24, "neben", "ABBRECHEN"), (164, "haupt", "BRAUEN")]:
        panel("knp_" + name + "_normal", x, 145, 132, 16)
        label(x+66, 149, title, centered=True)
    path = ROOT / "docs/art/ui-schlicht-vorschau.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    canvas.resize((960, 540), Image.Resampling.NEAREST).save(path)


if __name__ == "__main__":
    preview()
