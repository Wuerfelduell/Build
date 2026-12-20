"""Abnahme gegen TSV, Quellen und Manifest."""
import argparse
import csv
import json
from pathlib import Path
from PIL import Image
from pixel import ART, ROOT, PALETTE, config, manifest, source


def check(area, ascii_file):
    rows = list(csv.reader((ART / "listen" / f"{area}.tsv").read_text().splitlines(),
                           delimiter="\t"))
    if rows[0][0].lower() == "datei":
        rows.pop(0)
    errors = []
    seen = {}
    entries = []
    colors = set(PALETTE.values())
    names = {row[0] for row in rows}
    sources = {p.stem + ".png" for p in (ART / "quellen" / area).glob("*.txt")}
    if not names or names != sources or len(names) != len(rows):
        errors.append(f"Liste und Quellen prüfen: {names ^ sources}")
    for filename, size, description, *flags in rows:
        stem = Path(filename).stem
        cfg = config(area, stem)
        folder = cfg["ziel"]
        try:
            im = Image.open(ROOT / folder / filename)
            original = source(ART / "quellen" / area / (stem + ".txt"))
        except (OSError, KeyError, ValueError) as exc:
            errors.append(f"{filename}: {exc}")
            continue
        w, h = im.size
        entries.append(dict(datei=filename, schluessel=stem.replace("_", ":", 1),
                            b=w, h=h, ordner=folder))
        def fail(reason):
            errors.append(f"{filename}: {reason}")
        if im.mode != "RGBA" or im.size != original.size or im.tobytes() != original.tobytes() or size != f"{w}x{h}":
            fail("Format, Größe oder Quelle abweichend")
        im = im.convert("RGBA")
        key = (im.size, im.tobytes())
        if key in seen:
            fail("identisch mit " + seen[key])
        seen[key] = filename
        used = {color for _, color in im.getcolors(w * h)}
        if cfg.get("alpha"):
            used = {c[:3] + (255,) for c in used if c[3]}
        else:
            used.discard(PALETTE["."])
        if not used or used - colors or len(used) > cfg.get("farben", 5 if max(w,h) <= 16 else 8):
            fail("Palette, Farbzahl oder leeres Bild")
        if cfg.get("deckend") and im.getchannel("A").getextrema()[0] != 255:
            fail("nicht deckend")
        px = im.load()
        visible = {(x,y) for x in range(w) for y in range(h) if px[x,y][3]}
        if cfg["rand"] and any(x in (0,w-1) or y in (0,h-1) for x,y in visible):
            fail("Rand belegt")
        if cfg["umriss"]:
            for x,y in visible:
                if px[x,y] == PALETTE[cfg.get("kontur","k")] or (y >= h-3 and px[x,y] == PALETTE["n"]):
                    continue
                if any(p not in visible for p in ((x-1,y),(x+1,y),(x,y-1),(x,y+1))):
                    fail(f"Umriss bei {x},{y}")
                    break
        if "nahtlos" in flags and (sum(px[0,y] != px[w-1,y] for y in range(h)) > 3 or
                                    sum(px[x,0] != px[x,h-1] for x in range(w)) > 3):
            fail("Kanten")
        if ascii_file in (filename, stem):
            for y in range(h):
                print("".join("#" if (x,y) in visible else "." for x in range(w)))
    if sorted(entries, key=lambda e:e["datei"]) != json.loads(manifest(area).read_text()):
        errors.append("Manifest weicht ab")
    if errors:
        raise SystemExit("\n".join(errors))
    print(len(rows), "Bilder geprüft, keine Fehler")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bereich")
    parser.add_argument("--ascii")
    args = parser.parse_args()
    check(args.bereich, args.ascii)
