"""Die ersten vier Wesen am Dorfrand in Originalauflösung."""
from PIL import Image
from pixel import ROOT, config


def build():
    folder = ROOT / config("kampf", "buehne_dorfrand")["ziel"]
    bg = Image.open(folder / "buehne_dorfrand.png")
    shadow = Image.open(folder / "schatten_klein.png")
    frames, durations = [], []
    sequence = [
        ("lauern_01", 420), ("lauern_02", 400), ("lauern_01", 300),
        ("angriff_01", 270), ("angriff_02", 140), ("angriff_03", 180),
        ("lauern_02", 250), ("getroffen", 120), ("zerfall_01", 260),
        ("zerfall_02", 240), ("zerfall_03", 330), (None, 230),
    ]
    for name in ("ertrunkene", "hohle", "nachhallding", "hunger"):
        for state, ms in sequence:
            frame = bg.copy()
            if state:
                sprite = Image.open(folder / f"kre_{name}_{state}.png")
                frame.alpha_composite(shadow, (174, 147))
                frame.alpha_composite(sprite, (174, 124))
            frames.append(frame.convert("RGB"))
            durations.append(ms)
    dest = ROOT / "docs/art/kampf-vorschau.gif"
    dest.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(dest, save_all=True, append_images=frames[1:], loop=0,
                   duration=durations, disposal=1)


if __name__ == "__main__":
    build()
