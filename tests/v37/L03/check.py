"""Offline targeted checks for the Xiaohe design originals."""
import hashlib
import io
import json
import os
import runpy
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
ART = ROOT / 'assets/v37/character/xiaohe'
SCRATCH = Path(os.environ['ORCA_CHAT_SCRATCH_DIR']) / 'L03'
SCRATCH.mkdir(exist_ok=True, parents=True)
os.environ['TEMP'] = os.environ['TMP'] = str(SCRATCH)
tempfile.tempdir = str(SCRATCH)


def verify(m):
    if m['releaseAuthorized'] is not False or m['review'] != 'required':
        raise ValueError('unapproved')
    seen = set(m['anchors'])
    for p in m['parts']:
        if p['id'] in seen or p['parent'] not in seen or (p['mask'] and p['mask'] not in seen):
            raise ValueError('layer reference')
        seen.add(p['id'])
    for name in ['master.svg', 'poses.svg', 'studies.svg']:
        if hashlib.sha256((ART/name).read_bytes()).hexdigest() != m['sha256'][name]:
            raise ValueError('digest')


class Check(unittest.TestCase):
    def setUp(self):
        self.m = json.loads((ART/'parts.json').read_bytes())

    def test_rebuild(self):
        for name, data in runpy.run_path(str(ART/'draw.py'))['build']().items():
            if name == 'parts.json':
                self.assertEqual(json.loads(data), self.m)
            else:
                self.assertEqual(data, (ART/name).read_bytes(), name)

    def test_layers(self):
        verify(self.m)
        master = ET.parse(ART/'master.svg').getroot()
        ids = [p['id'] for p in self.m['parts']]
        self.assertEqual([g.get('id') for g in master], ['base-'+i for i in ids])
        self.assertTrue(all(len(g) for g in master))
        for side in 'LR':
            for stem in ['brow', 'iris', 'white', 'lidTop', 'lidBottom', 'arm', 'lock']:
                self.assertIn(stem+side, ids)
        for name in ['poses.svg', 'studies.svg', 'master.svg']:
            root = ET.parse(ART/name)
            elements = root.findall('.//*[@id]')
            self.assertEqual(len(elements), len({e.get('id') for e in elements}))
            for e in root.iter():
                self.assertIn(e.tag.split('}')[-1], ['svg','rect','path','circle','text','g','clipPath'])

    def test_b04(self):
        example = json.loads((ROOT/'docs/v37/evidence/B04/results.json').read_bytes())['example']
        self.assertEqual(self.m['unresolved'], example['unresolved'])
        for s in example['suggestions']:
            self.assertEqual(s['decision'], 'needs_confirmation')
            for name in self.m['sha256']:
                for key in ['current', 'candidate']:
                    self.assertNotIn(s[key], (ART/name).read_text('utf8'))

    def test_reject(self):
        for field, value in [('mask', 'lost'), ('id', 'face')]:
            changed = json.loads(json.dumps(self.m))
            changed['parts'][0][field] = value
            with self.assertRaisesRegex(ValueError, 'layer reference'):
                verify(changed)
        self.m['sha256']['master.svg'] = '0'*64
        with self.assertRaisesRegex(ValueError, 'digest'):
            verify(self.m)
        self.m['releaseAuthorized'] = True
        with self.assertRaisesRegex(ValueError, 'unapproved'):
            verify(self.m)

    def test_edge_reopen(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='msedge', args=['--disable-background-networking'])
            page = browser.new_page(viewport={'width': 1200, 'height': 2040}, offline=True)
            errors = []
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            for name, w, h in [('poses',1200,2020), ('studies',1200,1060), ('master',360,400)]:
                page.goto((ART/(name+'.svg')).as_uri())
                def pixels():
                    return Image.open(io.BytesIO(page.screenshot(clip=dict(x=0,y=0,width=w,height=h)))).convert('RGB')
                before = pixels()
                page.reload()
                after = pixels()
                self.assertEqual(before.tobytes(), after.tobytes())
                after.thumbnail((900, 1600))
                after.save(SCRATCH/(name+'.png'))
                if name == 'poses':
                    faces = set()
                    for i in range(4):
                        for j in range(3):
                            key = f'p{i}{j}'
                            x, y = 20+400*j, 90+480*i
                            faces.add(before.crop((x+50,y+135,x+310,y+268)).tobytes())
                            for side in 'LR':
                                self.assertEqual(page.locator(f'#{key}-iris{side} circle').count()>0, i<2)
                            self.assertEqual(page.locator(f'#{key}-cavity path').count(), i%2)
                    self.assertEqual(len(faces), 12)
            browser.close()
            self.assertFalse(errors, errors)


if __name__ == '__main__':
    unittest.main(verbosity=2)
