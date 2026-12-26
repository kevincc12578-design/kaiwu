"""L05 local PSD serialization and independent readback."""
import base64
import hashlib
import json
import os
from pathlib import Path
import struct
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ART = HERE.parents[2] / 'assets/v37/character/xiaohe'
PSD = ART / 'xiaohe.psd'
WORK = Path(os.environ['ORCA_CHAT_SCRATCH_DIR']) / 'L05'
WORK.mkdir(parents=True, exist_ok=True)
os.environ['TEMP'] = os.environ['TMP'] = tempfile.tempdir = str(WORK)
SIZE = (1440, 1600)
decode = base64.b64decode


def raster():
    spec = json.loads((ART / 'parts.json').read_text('utf8'))
    inputs = {'parts': spec['parts']}
    for key in ('master', 'poses'):
        name = key + '.svg'
        data = (ART / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != spec['sha256'][name]:
            raise ValueError(name)
        inputs[key] = data.decode()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge', args=['--disable-background-networking'])
        print('Edge', browser.version)
        page = browser.new_page(offline=True)
        out = page.evaluate((HERE / 'raster.js').read_text('utf8'), inputs)
        browser.close()
    for name in ('board', 'reveal'):
        (WORK / (name + '.png')).write_bytes(decode(out.pop(name)))
    (WORK / 'checks.json').write_text(json.dumps(out['checks'], indent=2), 'utf8')
    print([(c['key'], c['changed'], c['holes']) for c in out['checks']])
    return out


def block(data):
    return struct.pack('>I', len(data)) + data


def serialize(out):
    # PSD v1, RGB8. Negative layer count declares merged transparency.
    records, pixels = bytearray(), bytearray()
    for layer in out['layers']:
        l, t, r, b = layer['box']
        records.extend(struct.pack('>4iH', t,l,b,r,4))
        raw = decode(layer['data'])
        for index, channel in enumerate((0,1,2,-1)):
            plane = raw[index::4]
            records.extend(struct.pack('>hI', channel, len(plane)+2))
            pixels.extend(b'\0\0' + plane)
        name = layer['id'].encode('ascii')
        clip = name.startswith(b'iris')
        records.extend(b'8BIMnorm' + bytes([255,clip,0,0]))
        pascal = bytes([len(name)]) + name
        records.extend(block(bytes(8) + pascal + bytes(-len(pascal)%4)))
    info = struct.pack('>h', -len(out['layers'])) + records + pixels
    header = struct.pack('>4sH6xHIIHH', b'8BPS',1,4,SIZE[1],SIZE[0],8,3)
    rgba = decode(out['merged'])
    return (header + bytes(8) + block(block(info)+bytes(4)) + bytes(2)
            + b''.join(rgba[i::4] for i in range(4)))


def verify(path, out):
    with Image.open(path) as psd:
        if psd.size != SIZE or psd.mode != 'RGBA' or psd.n_frames != 35:
            raise ValueError('PSD header')
        if psd.tobytes() != decode(out['merged']):
            raise ValueError('merged')
    tiles = {}
    with Image.open(path) as psd:
        psd.seek(2)  # Pillow opens at frame 1 with the merged tiles.
        for i, layer in enumerate(out['layers'], 1):
            name, mode, box, _ = psd.layers[i-1]
            if name != layer['id'] or list(box) != layer['box'] or mode != 'RGBA':
                raise ValueError('registration ' + layer['id'])
            psd.seek(i)
            # Pillow 12.3 parses tiles in a layer-only BytesIO but loads from file.
            psd.tile = [t._replace(offset=t.offset + psd._layers_position) for t in psd.tile]
            tile = psd.crop(box)
            if tile.tobytes() != decode(layer['data']):
                raise ValueError('pixels ' + name)
            tiles[name] = (box, np.asarray(tile))
            l,t,r,b = tile.getbbox()
            if l or t or b != tile.height or r < tile.width-1:
                raise ValueError('alpha ' + name)
            if box[0]==0 or box[1]==0 or box[2]>=SIZE[0] or (
                    box[3]==SIZE[1] and name not in ('armL','armR','tie','torso')):
                raise ValueError('edge ' + name)
    return tiles


class Check(unittest.TestCase):
    def test_reopen(self):
        layers = verify(PSD, result)
        self.assertEqual(PSD.read_bytes(), serialize(result))
        index = {name: dict(box=box, rgbaSha256=hashlib.sha256(tile.tobytes()).hexdigest())
                 for name,(box,tile) in layers.items()}
        (WORK / "layers.json").write_text(json.dumps(index, indent=2), "utf8")

    def test_coverage(self):
        tiles = verify(PSD, result)
        # Inspect decoded alpha inside the new fills and behind moving features.
        probes = {'neck': [(180,204),(180,265)], 'torso': [(180,282),(180,320)],
                  'armL': [(213,345)], 'armR': [(147,345)],
                  'lockL': [(269,96)], 'lockR': [(91,96)],
                  'face': [(134,180),(226,180),(180,234),(180,95)],
                  'backHair': [(180,170),(178,275)], 'fringe': [(257,106)],
                  'earR': [(76,196)], 'earL': [(285,214)]}
        for name, points in probes.items():
            (l,t,r,b), tile = tiles[name]
            for x,y in points:
                self.assertTrue(l <= x*4 < r and t <= y*4 < b, name)
                self.assertEqual(tile[y*4-t,x*4-l,3], 255, name)

        # Compare independently accumulated opacity and color against the preview.
        surface = np.zeros((1600,1440,4), dtype=np.float32)
        for name, ((l,t,r,b), tile) in tiles.items():
            src = tile.astype(np.float32)
            if name.startswith('iris'):
                (x,y,_,_), white = tiles['white'+name[-1]]
                mask = np.zeros_like(surface[:,:,3])
                mask[y:y+white.shape[0],x:x+white.shape[1]] = white[:,:,3]
                coverage = mask[t:b,l:r]
                self.assertGreater(np.count_nonzero((src[:,:,3]>0)&(coverage==0)), 100)
                src[:,:,3] *= coverage / 255
            alpha = src[:,:,3:4]/255
            src[:,:,:3] *= alpha
            dst = surface[t:b,l:r]
            dst[:] = src + (1-alpha)*dst
        merged = np.frombuffer(decode(result['merged']), np.uint8).reshape(surface.shape).astype(np.float32)
        merged[:,:,:3] *= merged[:,:,3:4]/255
        delta = np.abs(surface-merged)
        count = np.count_nonzero(delta.max(axis=2)>16)
        print('composite delta >16:', count)
        self.assertLess(count, 500)
        self.assertLess(delta[:,:,3].max(), 4)

    def test_poses(self):
        self.assertEqual(len(result['checks']), 12)
        for i,c in enumerate(result['checks']):
            hidden = ['cavity','teeth','tongue'] if i//3%2==0 else []
            if i>=6:
                hidden += [part+s for s in 'LR' for part in ('white','iris','lidBottom')]
            self.assertCountEqual(c['hidden'], hidden)
            self.assertEqual(c['holes'], 0)
            self.assertLess(c['changed'], 100)

    def test_damage(self):
        data = bytearray(PSD.read_bytes())
        path = WORK / 'broken.psd'
        # Shift both x edges of the first record, retaining valid channel sizes.
        for offset in (48,56):
            data[offset+3] ^= 1
        path.write_bytes(data)
        with self.assertRaisesRegex(ValueError, 'registration'):
            verify(path, result)
        path.write_bytes(PSD.read_bytes()[:-100])
        with self.assertRaises((OSError, ValueError)):
            verify(path, result)


if __name__ == '__main__':
    result = raster()
    if sys.argv[1:] == ['--build']:
        candidate = WORK / PSD.name
        candidate.write_bytes(serialize(result))
        verify(candidate, result)
        PSD.write_bytes(candidate.read_bytes())
        sys.argv.pop()
    unittest.main(verbosity=2)
