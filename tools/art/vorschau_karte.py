"""Werkstatt auf 14 × 10 Feldern. Positionen beziehen sich auf die linke obere Ecke."""
from PIL import Image
from pixel import ROOT, settings


def werkstatt():
    room = Image.new("RGBA", (224, 160), "#0c120e")

    def place(name, x, y):
        path = ROOT / settings("werkstatt", name)["ziel"] / (name + ".png")
        room.alpha_composite(Image.open(path), (x, y))

    for y in range(10):
        for x in range(14):
            side = "l" if x == 0 else "r" if x == 13 else ""
            if y < 3 or side or y == 9:
                edge = "o" if y == 0 else "u" if y in (2, 9) else ""
                place("innenwand-holz_" + ((edge + side) or "m"), x*16, y*16)
            else:
                variant = (x*7 + y*3) % 13
                place(f"dielen_0{variant if 2 <= variant <= 4 else 1}", x*16, y*16)
    for y, row in enumerate(["ol o or", "l m r", "ul u ur"]):
        for x, tile in enumerate(row.split()):
            place("teppich_" + tile, 80+x*16, 64+y*16)
    for x in (48, 144):
        place("innen_fenster-nebel", x, 16)
    for name, x, y in [
        ("innen_balken-kraeuter", 80, 8), ("pinnwand_voll", 104, 18),
        ("regal_voll", 20, 23), ("regal_halb", 35, 23),
        ("feuerstelle_gross_02", 64, 24), ("moebel_scheite", 92, 42),
        ("messtisch_2", 140, 39), ("moebel_bett", 175, 44),
        ("moebel_truhe", 186, 60), ("moebel_fass", 21, 64),
        ("moebel_kiste", 37, 66), ("werkbank_aktiv", 88, 76),
        ("moebel_hocker", 96, 93), ("moerser_leer", 20, 97),
        ("trockengestell_arbeitet_01", 158, 95), ("moebel_korb", 186, 115),
        ("innen_tuer-offen", 96, 144)
    ]:
        place(name, x, y)
    dest = ROOT / "docs/art/werkstatt-vorschau.png"
    dest.parent.mkdir(parents=True, exist_ok=True)
    room.resize((672, 480), Image.Resampling.NEAREST).save(dest)


if __name__ == "__main__":
    werkstatt()
