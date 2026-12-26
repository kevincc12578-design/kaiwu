"""Independent readback of the standard draft and exported board."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import ZipFile
from PIL import Image

root = Path(sys.argv[1])
with ZipFile(root / 'renamed.zip') as z:
    manifest = json.loads(z.read('manifest.json'))
    for entry in manifest['entries']:
        assert sha256(z.read(entry['path'])).hexdigest() == entry['sha256']
    p = json.loads(z.read('contracts/graphic.json'))['project']
    assert (len(p['boards']), len(p['layers']), p['identity']['revision']) == (2, 7, 5)
    assert z.read('assets/' + p['assets'][0]['sha256']) == (root / 'source.png').read_bytes()
    texts = [json.loads(z.read('payloads/' + layer['payloadRef'] + '.json'))['source']['text']
             for layer in p['layers'] if layer['kind'] == 'text']
    assert texts == ['本机工程', '文字']
    assert not any(name.lower().endswith('.ttf') for name in z.namelist())
    print('ZIP', len(manifest['entries']), 'entries, 2 boards, 7 layers, 2 editable texts')
svg = ElementTree.parse(next(root.glob('*main.svg'))).getroot()
assert (svg.get('width'), svg.get('height')) == ('960','540')
layers = {g.get('data-layer'):g for g in svg.findall('{*}g')}
assert list(layers) == ['photo', 'accent', 'title']
assert layers['accent'][0].get('fill') == '#1358b3'
assert layers['title'][0].get('aria-label') == texts[0]
print('SVG', svg.get('viewBox'), list(layers), layers['accent'][0].get('fill'))
for fmt, ext in [('PNG','png'),('JPEG','jpg')]:
    with Image.open(next(root.glob('*main.' + ext))) as im:
        im.load()
        assert im.size == (960,540) and im.format == fmt
        pixels = [im.getpixel(xy)[:3] for xy in [(100,350),(720,220),(10,10)]]
        for actual,expected in zip(pixels,[(19,88,179),(40,140,70),(255,255,255)]):
            assert max(abs(a-b) for a,b in zip(actual,expected)) <= (3 if ext=='jpg' else 0)
        print(fmt, im.size, pixels)

from io import BytesIO
for rev in [10, 12]:
    with ZipFile(next(root.glob(f'*r{rev}.kw37.zip'))) as z:
        ext = json.loads(z.read('business/extension.json'))
        if rev == 10:
            assert ext['paths']['accent']['curves'][0]['closed']
        else:
            assert not ext.get('paths')
            assert ext['typography'][0]['data']['options']['effects']['gradient'] == 'linear'
        project = json.loads(z.read('contracts/graphic.json'))['project']
        assert z.read('assets/' + project['assets'][0]['sha256']) == (root / 'source.png').read_bytes()
        asset = project['assets'][-1]
        assert project['layers'][0]['assetIds'] == [asset['id']]
        with Image.open(BytesIO(z.read('assets/' + asset['sha256']))) as redraw:
            rgb = redraw.convert('RGB')
            for x in range(64):
                for y in range(64):
                    inside = 4 <= x < 20 and 4 <= y < 20
                    assert rgb.getpixel((x,y)) == ((180,60,50) if inside else (40,140,70))
print('r10 closed path, r12 linear gradient, redraw 256 changed, 3840 unchanged')
