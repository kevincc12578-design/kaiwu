import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageChops

root = Path(sys.argv[1])
font = TTFont(sys.argv[2])
cmap = font.getBestCmap()
layout = json.loads((root / 'layout.json').read_text('utf-8'))
source = layout['source']
count = 0
for line in layout['lines']:
    x = 0
    for glyph in line['glyphs']:
        cp = ord(source['text'][glyph['start']])
        name = cmap[cp]
        assert font.getGlyphID(name) == glyph['id']
        width = font['hmtx'][name][0] * source['size'] / font['head'].unitsPerEm
        assert abs(width - glyph['advance']) < .001 and abs(x - glyph['x']) < .01
        x += width + source['tracking']
        count += 1
assert count == len(source['text'].replace('\n', ''))

def read(name):
    return Image.open(root / (name + '.png')).convert('RGB')

def diff(a, b):
    left, right = read(a), read(b)
    assert left.size == right.size == (source['width'], source['height']), (left.size, right.size)
    delta = ImageChops.difference(left, right)
    return sum(px != (0, 0, 0) for px in (delta.get_flattened_data() if hasattr(delta, 'get_flattened_data') else delta.getdata()))

undo = diff('before', 'undo')
reopen = diff('saved', 'reopen')
change = diff('before', 'saved')
canvas = diff('canvas', 'saved')
alpha = diff('alpha', 'saved')
print(json.dumps(dict(undo=undo, reopen=reopen, change=change, canvas=canvas, alpha=alpha, glyphs=count)))
assert undo == reopen == canvas == 0 and change > 1000
assert ImageChops.invert(read('alpha')).getbbox() == ImageChops.invert(read('saved')).getbbox()
