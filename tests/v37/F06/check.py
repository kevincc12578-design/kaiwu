"""Read local synthetic exercise artifacts independently of the editor."""
import base64
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

root = Path(sys.argv[1])
boards = dict(wide=(1920, 1080), square=(1080, 1080), story=(1080, 1920))
sizes = {**boards, 'cover': (1200, 630)}
colors = dict(wide='#205273', square='#176861', story='#984820')


def decode(data, size):
    im = Image.open(io.BytesIO(data))
    im.load()
    assert im.format == 'PNG' and im.size == size, im.size
    return im.convert('RGB')


def artifact(suffix):
    path = root / ('开物-std-test-r' + suffix)
    data = path.read_bytes()
    print(path.name, hashlib.sha256(data).hexdigest())
    return data


for rev in [3, 9]:
    poster = decode(artifact(f'{rev}-story-poster.png'), boards['story'])
    if rev == 9:
        assert poster.tobytes().count(bytes.fromhex(colors['story'][1:])) > 1000
    for channel, board in [('motion', 'wide'), ('screen', 'wide'), ('hero', 'cover')]:
        html = artifact(f'{rev}-{board}-{channel}.html').decode()
        assert f'data-format="{channel}"' in html
        images = re.findall(r'src="data:image/png;base64,([^"]+)"', html)
        assert len(images) == 2
        still, base = [decode(base64.b64decode(image, validate=True), sizes[board]) for image in images]
        if rev == 9 and board == 'wide':
            assert still.tobytes().count(bytes.fromhex(colors['wide'][1:])) > 1000
    with ZipFile(io.BytesIO(artifact(f'{rev}.kw37.zip'))) as z:
        for e in json.loads(z.read('manifest.json'))['entries']:
            assert hashlib.sha256(z.read(e['path'])).hexdigest() == e['sha256']
        p = json.loads(z.read('contracts/graphic.json'))['project']
        assert p['identity']['revision'] == rev
        layers = {l['id']: l for l in p['layers']}
        assert [b['id'] for b in p['boards']] == [*boards, 'feed', 'cover', 'a4', 'a3']

        def payload(key):
            return json.loads(z.read('payloads/' + layers[key]['payloadRef'] + '.json'))

        for b in p['boards']:
            key = b['id']
            assert payload(key+'-brand')['source']['text'] == '砺川工业'
            assert payload(key+'-date')['source']['text'] == '2027.03.25'
            changed = rev == 9 and key in boards
            title = '春季\n新品' if changed else '精密传动\n新品发布'
            assert payload(key+'-title')['source']['text'] == title
            bitmap = payload(key+'-image')
            source = decode(z.read('assets/'+bitmap['sha256']), (64, 64))
            expected = Image.open(root / 'source.png').convert('RGB')
            if changed:
                crop = bitmap['crop']
                expected.paste(Image.open(root / (key+'.png')).convert('RGB'), (crop['x'], crop['y']))
                out = decode(artifact(f'9-{key}.png'), boards[key])
                rgb = tuple(bytes.fromhex(colors[key][1:]))
                assert out.tobytes().count(bytes(rgb)) > 1000
            assert source.tobytes() == expected.tobytes(), key
print('PASS two archives, seven dates and brands, four channels, three edited boards')
