import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

sys.path.insert(0, str(Path('scripts/v37/motion').resolve()))
from verify import verify, audio

root, dest, receipt = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
result = verify(dest, receipt)
assert result['count'] == 60 and result['distinctBoards'] > 1
assert result['frames'][0]['board'] == result['frames'][-1]['board'] == result['still']
assert result['frames'][-1]['decodedUs'] == 1969000
assert result['subtitles'][1]['text'] == '2027.03.18'
with zipfile.ZipFile(root/'synthetic.zip') as z:
    timeline = json.loads(z.read('contracts/graphic.json'))['project']['timelines'][0]
    date = next(m['atUs'] for m in timeline['markers'] if m['id']=='date')
    assert timeline['durationUs']==2000000 and timeline['fps']==dict(num=30000,den=1001)
    assert next(f['decodedUs'] for f in result['frames'] if f['cue']=='confirmed.event.date')-date == 1000
assert result['font'] == '9b1959db3b3abeb7efdaec26edf7dfe871a6039de8d614af7248575207be629e'
assert hashlib.sha256((root/'synthetic.zip').read_bytes()).hexdigest() == json.loads(
    (dest/'manifest.json').read_bytes())['meta']['sourceHash']
for name in ('guide.wav','guide.vtt','performance.json'):
    assert (root/'runtime'/name).read_bytes() == (dest/'web'/name).read_bytes()

damaged = Path(tempfile.mkdtemp(prefix='damage-', dir=root))
shutil.copytree(dest, damaged/'missing')
(damaged/'missing/png/000029.png').unlink()
def rejected(call, reason):
    try:
        call()
    except ValueError as err:
        assert str(err) == reason, err
        print('rejected', reason)
        return
    raise AssertionError(reason)

rejected(lambda: verify(damaged/'missing', receipt), 'FILE_SET')
rejected(lambda: verify(dest, '0'*64), 'UNTRUSTED')
# Check decoded samples directly as well as the trusted inventory, so merely
# changing a digest cannot hide a removed or muted section.
for label, filt, reason in [
    ('short', 'atrim=end=1.6', 'AUDIO_DURATION'),
    ('muted', "volume=0:enable='between(t,0.4,0.8)'", 'AUDIO_CONTENT')]:
    bad = damaged/(label+'.webm')
    subprocess.run(['ffmpeg','-v','error','-n','-i',dest/'web/movie.webm','-map','0',
                    '-c','copy','-c:a','libopus','-af','asetpts=PTS-STARTPTS,'+filt,bad], check=True)
    rejected(lambda: audio(bad, dest/'web/guide.wav', 2000000, 1), reason)
(root/'decode.json').write_text(json.dumps(result, ensure_ascii=False, indent=2),encoding='utf8')
print('read back', result['count'], 'frames, negative copies', damaged)
