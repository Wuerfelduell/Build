"""Nach pixel.py, pruefen.py und bogen.py aufrufen, um die Bögen auf Papier zu setzen.

Liest nur die fertigen PNGs. Handkorrekturen in den Textquellen bleiben erhalten.
"""
import csv
from PIL import Image, ImageDraw, ImageFont
from schnitt import ART, ROOT

PAPIER = '#e9dbb8'
TINTE = '#2b2119'
BLAU = '#13252b'
ZIEL = ROOT/'docs'/'art'
NAMEN = [row[0] for row in csv.reader((ART/'listen'/'holzschnitte.tsv').read_text().splitlines(),
                                     delimiter='\t') if row[0].endswith('.png')]


def schrift(name, groesse):
    try:
        return ImageFont.truetype(name + '.ttf', groesse)
    except OSError:
        return ImageFont.load_default()


def druck(pfad, teile):
    # Zehn kleine oder fünf große Abzüge pro Reihe, immer exakt dreifach.
    plan = []
    y = 24
    for titel, kuerzel, spalten in teile:
        namen = [n for n in NAMEN if n.startswith('holz_' + kuerzel)]
        if not namen:
            continue
        schritt = 184 if spalten == 10 else 284
        plan.append((titel, namen, spalten, y, schritt))
        y += 52 + ((len(namen) + spalten-1)//spalten)*schritt + 24
    papier = Image.new('RGB', (2208, y), PAPIER)
    stift = ImageDraw.Draw(papier)
    titel_font = schrift('DejaVuSerif-Bold', 24)
    zahl_font = schrift('DejaVuSerif', 17)
    id_font = schrift('DejaVuSans', 14)
    for titel, namen, spalten, y, schritt in plan:
        farbe = BLAU if titel == 'Träume' else TINTE
        stift.line((24, y, 2183, y), farbe, 2)
        stift.text((36, y+11), titel, farbe, font=titel_font)
        stift.text((2172, y+16), f'{len(namen)}  /  3×', farbe, anchor='rt', font=zahl_font)
        for i, name in enumerate(namen):
            x = 24 + (2*(i%spalten)+1)*1080//spalten
            oben = y+52+(i//spalten)*schritt
            with Image.open(ROOT/'public/art/holzschnitte'/name) as im:
                bild = im.resize((im.width*3,im.height*3), Image.Resampling.NEAREST)
            papier.paste(bild, (x-bild.width//2,oben), bild)
            stift.text((x,oben+bild.height+9),name[5:-4],farbe,anchor='mt',font=id_font)
    papier.save(ZIEL/pfad)


if __name__ == '__main__':
    enden = [('Siege', 'sieg-', 5), ('Niederlagen', 'nl-', 5)]
    druck('bogen-holzschnitte.png', [('Blätter', 'r', 10), ('Träume', 'traum-', 10)] + enden)
    druck('holzschnitte-enden.png', enden)
