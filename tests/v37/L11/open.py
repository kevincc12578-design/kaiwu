"""Run after rebuild.rs exits. Read only the moved trees, in a fresh browser."""
import hashlib
import json
import os
import threading
import time
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(os.environ['L11'])
moved = root / 'moved'
for name in ('source', 'runtime', 'silent'):
    folder = moved / name
    manifest = json.loads((folder / 'manifest.json').read_bytes())
    expected = {'manifest.json'} if name == 'source' else {'manifest.json', 'index.html'}
    for item in manifest['files']:
        expected.add(item['path'])
        data = (folder / item['path']).read_bytes()
        assert len(data) == item['bytes'] and hashlib.sha256(data).hexdigest() == item['sha256']
    assert {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()} == expected
with Image.open(moved / 'source/source/xiaohe.psd') as im:
    im.load()
    assert im.format == 'PSD' and im.n_frames > 1
    print('PSD', im.size, im.n_frames)
with Image.open(moved / 'runtime/standby.png') as im:
    im.load()
    assert im.format == 'PNG'
    width = im.width
with wave.open(str(moved / 'runtime/guide.wav')) as wav:
    assert wav.getnframes() == 16000 and wav.getframerate() == 8000
    assert len(wav.readframes(16000)) == 32000
assert (moved / 'silent/product.txt').read_text('utf8') == '砺川工业\n精密传动\n新品发布\n2027.03.18'

types = {'index.html': 'text/html', 'standby.png': 'image/png', 'guide.vtt': 'text/vtt',
         'guide.wav': 'audio/wav', 'product.txt': 'text/plain;charset=utf-8'}


class ReadOnly(BaseHTTPRequestHandler):
    def do_GET(self):
        name = self.path[1:]
        if name not in types:
            return self.send_error(404)
        data = (moved / 'runtime' / name).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', types[name])
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def wait_until(page, expression):
    for _ in range(100):
        if page.evaluate(expression):
            return
        time.sleep(.03)
    raise AssertionError(expression)


def check(page):
    page.locator('img').evaluate('(el)=>el.decode()')
    assert page.locator('img').evaluate('el=>el.naturalWidth') == width
    assert '砺川工业' in page.locator('h1').text_content()
    assert page.locator('li').all_text_contents() == [
        '00:00:00.000 精密传动 新品发布', '00:00:01.000 2027.03.18']
    assert page.evaluate('document.body.scrollWidth <= innerWidth')


with sync_playwright() as pw, ThreadingHTTPServer(('127.0.0.1', 0), ReadOnly) as server:
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    browser = pw.chromium.launch(channel='chrome', args=['--disable-background-networking'])
    origin = 'http://127.0.0.1:%d/' % server.server_port
    external = []
    def guard(route):
        if route.request.url.startswith(origin):
            route.continue_()
        else:
            external.append(route.request.url)
            route.abort()
    ctx = browser.new_context(reduced_motion='reduce', viewport={'width': 1024, 'height': 720})
    ctx.route('**/*', guard)
    page = ctx.new_page()
    page.goto(origin+'index.html')
    check(page)
    wait_until(page, 'document.querySelector("audio").duration === 2')
    wait_until(page, 'document.querySelector("track").track.cues?.length === 2')
    assert page.evaluate('Array.from(document.querySelector("track").track.cues,c=>[c.startTime,c.endTime])') == [[0, .9], [1, 2]]
    page.screenshot(path=root/'fallback.png', full_page=True)
    page.locator('audio').evaluate('el=>el.play()')
    wait_until(page, 'document.querySelector("audio").currentTime > 0.1')
    page.route(origin+'guide.wav', lambda r: r.fulfill(status=404))
    page.reload()
    check(page)
    wait_until(page, 'document.querySelector("audio").hidden')
    assert page.get_by_role('status').is_visible()
    page.screenshot(path=root/'missing-audio.png', full_page=True)
    ctx.close()
    server.shutdown()
    thread.join()
    browser.close()
    # Cold start, offline, loopback gone. No flags relaxing local file origin policy.
    browser = pw.chromium.launch(channel='chrome', args=['--disable-background-networking'])
    ctx = browser.new_context(offline=True, viewport={'width': 360, 'height': 720})
    page = ctx.new_page()
    page.on('request', lambda r: external.append(r.url) if not r.url.startswith('file:') else None)
    for name in ('silent', 'runtime'):
        page.goto((moved / name / 'index.html').as_uri())
        assert not page.evaluate('navigator.onLine')
        check(page)
        assert page.locator('audio').count() == (name == 'runtime')
    assert not external, external
    print('Chrome', browser.version, 'read-only loopback WAV + two VTT cues, offline file reopen x2, external=0')
    browser.close()
