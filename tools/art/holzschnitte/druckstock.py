"""Ein Motiv nach Änderung seiner Zeichnung neu schneiden.

    python3 tools/art/holzschnitte/druckstock.py r0-kerzen
    python3 tools/art/pixel.py holzschnitte
    python3 tools/art/pruefen.py holzschnitte
    python3 tools/art/bogen.py holzschnitte
    python3 tools/art/holzschnitte/papier.py

Nur die genannten TXT-Dateien werden überschrieben. Nach Handarbeit direkt im
Pixelraster den ersten Aufruf auslassen. Ohne Argumente nur Abweichungen prüfen.
"""
import argparse
import importlib
from pathlib import Path
from schnitt import ART, blaetter


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('motive', nargs='*', metavar='ID')
    args = parser.parse_args()
    for muster in ('proben.py', 'frueh*.py', 'spaet*.py', 'traum*.py', 'enden*.py'):
        for pfad in sorted(Path(__file__).parent.glob(muster)):
            importlib.import_module(pfad.stem)
    if args.motive:
        for name in args.motive:
            if name not in blaetter:
                parser.error(f'Unbekanntes Motiv {name}')
        for name in args.motive:
            blaetter[name].schreiben()
        return

    quellen = {p.stem[5:]:p for p in (ART/'quellen/holzschnitte').glob('holz_*.txt')}
    anders = set(quellen) ^ set(blaetter)
    for name in quellen.keys() & blaetter.keys():
        if quellen[name].read_text().splitlines()[1:] != blaetter[name].raster():
            anders.add(name)
    if anders:
        raise SystemExit('Abweichende Quellen: '+', '.join(sorted(anders)))
    print(len(blaetter), 'Schnitte stimmen mit den Pixelrastern überein')


if __name__ == '__main__':
    main()
