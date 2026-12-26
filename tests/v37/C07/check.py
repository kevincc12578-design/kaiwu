import base64
import hashlib
import io
import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np
import pymupdf
from PIL import Image

root = Path(sys.argv[1])
target = 'KW37-C07'
if len(sys.argv) > 2:
    for case, text in [('normal', target), ('blur', target), ('wrong', 'KW37-C70')]:
        qr = cv2.QRCodeEncoder_create().encode(text)
        image = cv2.resize(qr, (200, 200), interpolation=cv2.INTER_NEAREST)
        if case == 'blur':
            image = cv2.GaussianBlur(image, (51,51), 10)
        (root / (case+'.png')).write_bytes(cv2.imencode('.png',image)[1].tobytes())
    sys.exit()

result = {}
def sha(data):
    return hashlib.sha256(data).hexdigest()

for file in ['moved/source.zip', 'edited.zip']:
    with zipfile.ZipFile(root/file) as z:
        assert not z.testzip()
        manifest = json.loads(z.read('manifest.json'))
        for entry in manifest['entries']:
            data = z.read(entry['path'])
            assert len(data) == entry['bytes'] and sha(data) == entry['sha256']
        doc = json.loads(z.read('contracts/graphic.json'))['project']
        assert doc['layers'][1]['locked']
        assert doc['findings'][0]['sourceIds'] == ['src']
        assert json.loads(z.read('business/extension.json'))['notes'] == ['修改日期','保留标志']
        assert z.read('assets/'+doc['assets'][0]['sha256']) == (root/'normal.png').read_bytes()
        title = json.loads(z.read('payloads/'+doc['layers'][3]['payloadRef']+'.json'))['source']['text']
        assert title == ('新品发布' if file.startswith('moved') else '新品发布会')
        result[file] = dict(sha256=sha((root/file).read_bytes()), title=title,
                            revision=doc['identity']['revision'], entries=len(manifest['entries']))

for case, expected in [('normal',target), ('blur',''), ('wrong','KW37-C70')]:
    for ext in ['png','jpg','svg']:
        path = root/(case+'-out.'+ext)
        data = path.read_bytes()
        if ext == 'svg':
            svg = ET.fromstring(data)
            assert svg.get('width') == '640' and svg.get('height') == '320'
            assert [el.get('data-layer') for el in svg.iter() if el.get('data-layer')] == ['group','leaf','shape','title']
            assert len(svg.findall('.//{*}rect')) == 2
            images = svg.findall('.//{*}image')
            assert len(images) == 2 and images[-1].get('aria-label') == '新品发布会'
            assert base64.b64decode(images[0].get('href').split(',')[1]) == (root/(case+'.png')).read_bytes()
            with pymupdf.open(path) as doc:
                pix = doc[0].get_pixmap()
                alt = np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3)
                assert alt.shape == (320,640,3) and alt[200,400].tolist() == [21,88,163]
                assert (alt[20:110,260:620,0] < 90).sum() > 500
                assert cv2.QRCodeDetector().detectAndDecode(alt)[0] == expected
            data = (root/(case+'-render.png')).read_bytes()
        im = Image.open(io.BytesIO(data))
        assert im.format == ('JPEG' if ext == 'jpg' else 'PNG') and im.size == (640,320)
        rgb = np.array(im.convert('RGB'))
        sample = rgb[200,400].tolist()
        assert max(abs(a-b) for a,b in zip(sample,[21,88,163])) <= 3, sample
        assert (rgb[20:110,260:620,0] < 90).sum() > 500
        decoded = cv2.QRCodeDetector().detectAndDecode(cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY))[0]
        assert decoded == expected, (case,ext,decoded)
        result[path.name] = dict(sha256=sha(path.read_bytes()),size=im.size,rgb=sample,
                                 decoded=decoded,accepted=decoded == target)
        if ext == 'svg':
            result[path.name].update(layers=['group','leaf','shape','title'], extraRenderer='MuPDF '+pymupdf.VersionBind)
print(json.dumps(result,indent=2))
