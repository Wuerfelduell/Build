"""Vergleiche Randprofile aller gültigen Nachbarn, einschließlich Grundflächen."""
from itertools import product
from vorschau_karte import tile


def edges(name):
    im = tile(name)
    return tuple(tuple(im.crop(rect).tobytes()) for rect in (
        (0, 0, 16, 1), (15, 0, 16, 16), (0, 15, 16, 16), (0, 0, 1, 16)))


def transitions(material, count):
    names = {f'{i:04b}': [f'ue-gras-{material}_{i:04b}'] for i in range(1, 15)}
    names['0000'] = [f'gras_{i:02}' for i in range(1, 5)]
    names['1111'] = [f'{material}_{i:02}' for i in range(1, count+1)]
    profiles = {}
    for code, variants in names.items():
        for name in variants:
            for side, (i,j) in enumerate(((0,1), (1,3), (2,3), (0,2))):
                key = side % 2, code[i], code[j]
                edge = edges(name)[side]
                assert profiles.setdefault(key, edge) == edge, (name, side)
            assert tile(name).getchannel('A').getextrema() == (255,255), name
    assert len(profiles) == 8


def connectors(material):
    profiles = {}
    for i in range(16):
        code = f'{i:04b}'
        name = material + '_' + code
        for side, edge in enumerate(edges(name)):
            if code[side] == '1':
                assert profiles.setdefault(side % 2, edge) == edge, (name, side)
                assert any(edge), name
            else:
                assert not any(edge), (name, side)


def variants(material, count):
    group = [edges(f'{material}_{i:02}') for i in range(1, count+1)]
    for first, second in product(group, repeat=2):
        assert first[0] == second[2] and first[1] == second[3], material


if __name__ == '__main__':
    for material, count in [('weg', 4), ('wasser', 3), ('matsch', 2)]:
        transitions(material, count)
    for material in ['zaun', 'mauer', 'pfad']:
        connectors(material)
    for material in ['gras-dunkel', 'platz', 'gras-nebelberuehrt']:
        variants(material, 2)
    print('Übergänge, Varianten und Verbinder passen pixelgenau.')
