"""Independent ZIP, layer, original and rendered size check. No engine imports."""
import json, sys, zipfile, hashlib
from pathlib import Path
from PIL import Image

root = Path(sys.argv[1])
sheet = Image.new('RGB', (7*192, 3*232), '#dadce1')
sizes = dict(wide=(1920,1080), square=(1080,1080), story=(1080,1920),
             feed=(1080,1350), cover=(1200,630), a4=(2480,3508), a3=(3508,4961))
for row, name in enumerate(('industrial','exhibition','social')):
    with zipfile.ZipFile(root / (name+'.zip')) as z:
        assert not z.testzip()
        p = json.loads(z.read('contracts/graphic.json'))['project']
        assert len(p['layers']) == 35 and len(p['boards']) == 7
        asset = p['assets'][0]['sha256']
        assert hashlib.sha256(z.read('assets/'+asset)).hexdigest() == asset
        for layer in p['layers']:
            ref = layer['payloadRef']
            assert hashlib.sha256(z.read('payloads/'+ref+'.json')).hexdigest() == ref
        for col, (key, size) in enumerate(sizes.items()):
            board = next(b for b in p['boards'] if b['id']==key)
            assert board['bleed']==([3]*4 if key in ('a3','a4') else [0]*4)
            assert sorted(l['kind'] for l in p['layers'] if l['boardId']==key)==['bitmap','path','text','text','text']
            with Image.open(root / (name+'-'+key+'.png')) as im:
                im.load()
                assert im.size == size and im.format=='PNG'
                im.thumbnail((182,222))
                assert im.getcolors(20) is None
                sheet.paste(im,(col*192+(192-im.width)//2,row*232+(232-im.height)//2))
sheet.save(root/'review.png')
print('3 ZIP, 105 layer refs and 21 PNG decoded')