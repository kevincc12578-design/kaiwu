import base64
import io
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image, ImageChops, ImageStat

root = Path(sys.argv[1])
report = {}
for mode in ['horizontal', 'strict', 'vertical', 'path']:
    baseline = None
    for fx in ['base', 'gradient', 'blend', 'adjust']:
        name = mode + '-' + fx
        def read(ext):
            return Image.open(root / (name + '.' + ext)).convert('RGB')
        preview = read('preview.png')
        png = read('png')
        jpg = read('jpg')
        svg = ET.parse(root / (name + '.svg')).getroot()
        assert len(svg) == 1 and svg[0].tag == '{http://www.w3.org/2000/svg}image'
        assert svg.attrib['width'] == '500' and svg.attrib['height'] == '340'
        prefix, data = svg[0].attrib['href'].split(',')
        assert prefix == 'data:image/png;base64'
        plate = Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')
        assert png.size == jpg.size == plate.size == preview.size == (500, 340)
        assert png.getpixel((8,8)) == (25,52,84)
        assert png.getpixel((22,22)) == (226,196,137)
        assert not ImageChops.difference(png, preview).getbbox()
        assert not ImageChops.difference(png, plate).getbbox()
        mae = sum(ImageStat.Stat(ImageChops.difference(jpg, preview)).mean)/3
        assert mae < 3
        crop = png.crop((40,40,460,300))
        if baseline is None:
            baseline = crop
            changed = ImageChops.difference(crop, Image.new('RGB',crop.size,'#e2c489'))
        else:
            changed = ImageChops.difference(crop,baseline)
        pixels = changed.width * changed.height - changed.convert('L').histogram()[0]
        assert pixels > 200, (name, pixels)
        report[name] = {'jpeg_mae':round(mae,4), 'changed_pixels':pixels, 'png_svg_pixel_diff':0}
(root/'comparison.json').write_text(json.dumps(report, indent=2))
print('Pillow + XML:',len(report),'cases, 48 files, max JPEG MAE',max(v['jpeg_mae'] for v in report.values()))
