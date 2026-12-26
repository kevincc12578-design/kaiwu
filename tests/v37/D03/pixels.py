import sys
from pathlib import Path
from PIL import Image, PngImagePlugin

out = Path(sys.argv[1])
w, h = 64, 48
original = Image.new('RGBA', (w, h))
original.putdata([(x * 3, y * 5, 17, (x * 19 + y) % 256) for y in range(h) for x in range(w)])
original.putpixel((17, 13), (255, 1, 99, 0))
patch = Image.new('RGB', (40, 32), (243, 12, 20))
patch.putpixel((1, 1), (240, 3, 222))
if sys.argv[2] == 'setup':
    info = PngImagePlugin.PngInfo()
    info.add_text('private', 'DO NOT FORWARD')
    original.save(out / 'original.png', pnginfo=info)
    patch.save(out / 'candidate.png')
    sys.exit()

for prefix in ['rect', 'hole']:
    crop, mask, diff, final = [Image.open(out / f'{prefix}-{f}.png') for f in ('crop','mask','diff','final')]
    assert crop.size == (20, 16) and not crop.info
    assert mask.size == diff.size == final.size == original.size
    changed = 0
    for y in range(h):
        for x in range(w):
            old = original.getpixel((x, y))
            radius = max(16-x, x-31, 0) + max(12-y, y-23, 0)
            if prefix == 'hole':
                radius = max(radius, min(x-20, 27-x, y-14, 21-y))
            weight = max(0, 255 - radius * 85)
            assert mask.getpixel((x,y)) == (weight,)*3+(255,)
            u,v = x-14,y-10
            if 0 <= u < 20 and 0 <= v < 16:
                expected = old if weight and old[3] else (0,0,0,0)
                assert crop.getpixel((u,v)) == expected, (x,y)
            expected = old
            if weight:
                color = patch.getpixel((2*u+1,2*v+1))
                a, b = old[3]*(255-weight), 255*weight
                expected = tuple(int((old[i]*a+color[i]*b)/(a+b)+0.5) for i in range(3))+(int((a+b)/255+0.5),)
            actual = final.getpixel((x,y))
            assert actual == expected, (x,y,actual,expected)
            delta = max(abs(a-b) for a,b in zip(actual,old))
            assert diff.getpixel((x,y)) == (delta,)*3+(255,)
            changed += int(delta>0)
    assert changed > 0
    print(prefix, 'Pillow independent RGBA check:', changed, 'changed, 0 outside')
