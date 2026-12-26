"""Independent readback of L11 static output. Never serve model, source or SDK."""
import hashlib
import io
import json
import os
import secrets
import sys
import tempfile
import threading
import zipfile
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'character'))
import preflight

TYPES = {'index.html': 'text/html', 'standby.png': 'image/png', 'guide.wav': 'audio/wav',
         'guide.vtt': 'text/vtt', 'product.txt': 'text/plain;charset=utf-8'}
REQUIRED = {'standby.png': 'still', 'guide.wav': 'voice', 'guide.vtt': 'captions',
            'product.txt': 'copy', 'performance.json': 'performance',
            'sdk/core.js': 'core', 'sdk/framework.js': 'sdk'}
PINS = {
    'source': ('49fc8964b34d6eda7b581bdfbe105975f7bed4ba4ad3d6a319b4d4fbe4f6c2f5', None),
    'runtime': ('8e65260ee45181aec0549f28614a17576b2421c9a1735b524bb1a2d5c8e55315',
                '923f12b6f2ad248b53ff7a8e3e0f074fa783d5fb1d00b292b1987b64a6b87f3a'),
    'silent': ('b2b1e2ecc9e38ce0250be559726b3aa171a61f2e74adfecc21a90f44863c5111',
               '83c73fb9adf1f04187040947af43a888933a89d577367ff87f60fb3e1574f663')
}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def inventory(folder):
    require(not folder.is_symlink() and not folder.is_junction(), 'DENIED link')
    files = {}
    for path in folder.rglob('*'):
        require(not path.is_symlink() and not path.is_junction(), 'DENIED link')
        if path.is_file():
            files[path.relative_to(folder).as_posix()] = path
    return files


def verify(folder, pins, route, grants=None):
    paths = inventory(folder)
    raw = paths['manifest.json'].read_bytes()
    require(sha(raw) == pins[0], 'RECHECK_REQUIRED manifest')
    manifest = json.loads(raw, object_pairs_hook=preflight.unique_object)
    require(manifest['route'] == route, 'DENIED route')
    expected = {'manifest.json'}
    data = {}
    if pins[1]:
        expected.add('index.html')
        data['index.html'] = paths['index.html'].read_bytes()
        require(sha(data['index.html']) == pins[1], 'RECHECK_REQUIRED index')
    if grants is not None:
        require(route == 'cubism' and manifest['channel'] == 'offline-delivery', 'DENIED channel')
        require(manifest['entry'].startswith('cast/') and manifest['entry'].endswith('.model3.json'),
                'NEED_EVIDENCE entry')
    for item in manifest['files']:
        name = item['path']
        require(name not in expected and name in paths, 'NEED_EVIDENCE inventory')
        expected.add(name)
        if grants is not None:
            require(REQUIRED.get(name) == item['role'] or
                    (name.startswith('cast/') and item['role'] in ('material', 'texture', 'model', 'sound')
                     and not name.lower().endswith(('.psd', '.cmo3', '.can3'))), 'DENIED role')
            kind = {'sound': 'voice', 'still': 'material', 'copy': 'material',
                    'performance': 'material', 'captions': 'material'}.get(item['role'], item['role'])
            key = (kind, item['sourceRef'], item['licenseRef'], item['sha256'])
            require(key in grants and not item['licenseRef'].startswith('test-only-'), 'DENIED item')
        content = paths[name].read_bytes()
        require(len(content) == item['bytes'] and sha(content) == item['sha256'], 'RECHECK_REQUIRED file')
        if name in TYPES or name == 'performance.json':
            data[name] = content
        if grants is not None and item['role'] == 'model':
            require(name.endswith('.moc3') and content.startswith(b'MOC3'), 'NEED_EVIDENCE moc')
    require(set(paths) == expected, 'DENIED extra file')
    if grants is not None:
        roles = {f['path']: f['role'] for f in manifest['files']}
        require(roles.get(manifest['entry']) == 'material' and REQUIRED.items() <= roles.items()
                and {'texture', 'model'} <= set(roles.values()), 'NEED_EVIDENCE cubism')
    return data


def browser_check(pw, data, output, name, authorize, drop_audio=False):
    score = json.loads(data['performance.json'])
    lines = [' '.join(c['text'].split()) for c in score['cues']]
    product = data['product.txt'].decode()
    prefix = '/' + secrets.token_hex(16) + '/'
    requested = []
    external = []

    class Static(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            key = self.path.removeprefix(prefix)
            if not self.path.startswith(prefix) or key not in TYPES or key not in data:
                return self.send_error(404)
            requested.append(key)
            if drop_audio and key == 'guide.wav':
                return self.send_error(404)
            authorize()
            self.send_response(200)
            self.send_header('Content-Type', TYPES[key])
            self.send_header('Content-Length', str(len(data[key])))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Security-Policy',
                             "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'")
            self.end_headers()
            self.wfile.write(data[key])

    with ThreadingHTTPServer(('127.0.0.1', 0), Static) as server:
        origin = f'http://127.0.0.1:{server.server_port}{prefix}'
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        browser = pw.chromium.launch(channel='chrome', args=['--disable-background-networking'])
        try:
            ctx = browser.new_context(reduced_motion='reduce', viewport={'width': 360, 'height': 800},
                                      service_workers='block')

            def guard(route):
                if route.request.url.startswith(origin):
                    return route.continue_()
                external.append(route.request.resource_type)
                route.abort()

            ctx.route('**/*', guard)
            page = ctx.new_page()
            page.set_default_timeout(6000)
            page.goto(origin + 'index.html')
            require(page.locator('audio').count() == int('guide.wav' in data), 'audio count')
            if drop_audio:
                page.wait_for_function('!!document.querySelector("audio").error')
                require('guide.wav' in requested, 'audio fault not exercised')
            page.locator('img').evaluate('el => el.decode()')
            require(page.locator('img').is_visible() and page.locator('h1').is_visible()
                    and page.locator('h1').text_content() == product, 'fallback')
            require(lines and len(lines) == page.locator('li').count(), 'cue count')
            for i, line in enumerate(lines):
                li = page.locator('li').nth(i)
                require(li.is_visible() and ' '.join(li.inner_text().split()[1:]) == line, 'caption')
            require(page.evaluate('document.body.scrollWidth <= innerWidth'), 'overflow')
            page.screenshot(path=output / (name + '.png'), full_page=True)
            authorize()
            require(not external, 'external request')
            return dict(browser=browser.version, audio404=drop_audio, cues=len(lines), external=len(external))
        finally:
            browser.close()
            server.shutdown()
            thread.join()


def local(pw, root, output):
    archive = Path('docs/v37/evidence/L11/local-demo.zip').read_bytes()
    require(sha(archive) == '876c78080a5178cd64a9ac479931a580ac726d5ec512754037efaf0d6493d6b6', 'zip')
    verify(root / 'source', PINS['source'], 'source')
    images = list(Path('docs/v37/evidence/L06').glob('p??.png'))
    require(len(images) == 12, 'pose count')
    for image in images:
        with Image.open(image) as im:
            im.load()
    report = {}
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        entries = []
        for name in ('runtime', 'silent'):
            folder = root / name
            data = verify(folder, PINS[name], 'static')
            for key, path in inventory(folder).items():
                entry = name + '/' + key
                require(z.read(entry) == path.read_bytes(), 'archive mismatch')
                entries.append(entry)
            require(('guide.wav' in data) == (name == 'runtime'), 'variant')
            report[name] = browser_check(pw, data, output, name, lambda: None, name == 'runtime')
        require(sorted(entries) == sorted(z.namelist()), 'zip inventory')
        report['matchedEntries'] = len(entries)
        report['pins'] = PINS
    return report


def device(pw, root, output, assets, ledger, manifest_pin, index_pin):
    # Offline L01 records are supplied separately by the reviewer. They cannot
    # authorize release or prove that a physically distinct device was used.
    catalog = preflight.read_json(Path(assets))

    def authorize():
        errors = preflight.check(catalog, preflight.read_json(Path(ledger)), 'fixed',
                                 'offline-delivery', datetime.now(timezone.utc))
        require(not errors, 'DENIED L01')

    authorize()
    grants = {(a['kind'], a['sourceRef'], a['licenseRef'], a['sha256']) for a in catalog['assets']}
    require(index_pin, 'NEED_EVIDENCE index')
    data = verify(root, (manifest_pin, index_pin), 'cubism', grants)
    return dict(manifest=manifest_pin, index=index_pin,
                staticOnly=browser_check(pw, data, output, 'device', authorize, True))


if __name__ == '__main__':
    mode, folder, *args = sys.argv[1:]
    output = Path(tempfile.mkdtemp(prefix='L12-', dir=os.environ['TEMP']))
    with sync_playwright() as pw:
        run = {'--local': local, '--device': device}[mode]
        print(json.dumps(dict(output=str(output), **run(pw, Path(folder), output, *args))))
