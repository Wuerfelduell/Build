"""Weißmasken mit weichen Rändern, in normierten Koordinaten."""
from math import atan2, cos, hypot, pi, sin
from PIL import Image


def masks():
    for name in ['rund-32', 'rund-64', 'rund-128', 'kegel', 'fenster',
                 'flackern-1', 'flackern-2', 'flackern-3']:
        size = int(name[5:]) if name.startswith('rund') else 32 if name == 'fenster' else 64
        im = Image.new('RGBA', (size, size), 'white')
        for i in range(size):
            for j in range(size):
                x, y = (2*i+1-size)/(size-1), (2*j+1-size)/(size-1)
                r = hypot(x, y)
                if name == 'kegel':
                    t = (1+y)/2
                    r = max(t, abs(x)/(.055+.9*t), 1-14*t)
                elif name == 'fenster':
                    r = max(0, (max(abs(x+.12*y), abs(y)*1.6)-.48)*2)
                elif name.startswith('flackern'):
                    phase = int(name[-1])*2*pi/3
                    r /= .91+.065*cos(3*atan2(y, x)+phase)+.02*sin(phase)
                r = min(1, r)
                im.load()[i, j] = (255, 255, 255, 255 if name.startswith("rund") and i in (size//2-1,size//2) and j in (size//2-1,size//2) else round(255*(1-r*r)**2))
        yield 'licht_'+name, im


if __name__ == '__main__':
    from pixel import save, config
    for name, image in masks():
        save(config('effekte', name), name, image)
