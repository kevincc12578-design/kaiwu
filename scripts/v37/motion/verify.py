"""Independent readback. Pass the out-of-band receipt, never a hash from the package."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import wave

import numpy as np
from PIL import Image


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def run(*args):
    return subprocess.check_output(args)


def probe(path, *args):
    return json.loads(run('ffprobe', '-v', 'error', *args, '-of', 'json', path))


def ffmpeg(path, *args):
    return run('ffmpeg', '-nostdin', '-v', 'error', '-xerror', '-i', path, *args, '-')


def frames(path):
    raw = ffmpeg(path, '-map', '0:v', '-pix_fmt', 'yuv420p', '-fps_mode', 'passthrough', '-f', 'framehash')
    return [s.split(',')[-1].strip() for s in raw.decode().splitlines() if not s.startswith('#')]


def audio(movie, wav, duration, channels):
    with wave.open(str(wav)) as src:
        rate = src.getframerate()
        require(channels == src.getnchannels() and src.getsampwidth() == 2, 'CHANNELS')
        samples = src.getnframes()
        require(abs(samples - duration * rate / 1e6) <= 1, 'WAV_DURATION')
        expected = np.frombuffer(src.readframes(samples), '<i2').astype(float)
    a = probe(movie, '-select_streams', 'a', '-show_entries', 'frame=pts_time,nb_samples')['frames']
    cursor = 0
    for f in a:
        require(abs(float(f['pts_time']) - cursor / 48000) <= .0011, 'AUDIO_GAP')
        cursor += f['nb_samples']
    require(abs(cursor / 48000 - samples / rate) <= .0001, 'AUDIO_DURATION')
    data = ffmpeg(movie, '-map', '0:a', '-ar', str(rate), '-f', 's16le')
    actual = np.frombuffer(data, '<i2').astype(float)
    require(abs(len(actual) - len(expected)) <= channels, 'DECODED_LENGTH')
    # Compare the decoded signal at zero lag, including internal deleted spans
    # replaced with silence. Allow low-level codec noise in quiet passages.
    errors = []
    step = (rate // 20) * channels
    size = min(len(expected), len(actual))
    for i in range(0, size, step):
        x = expected[i:min(i+step, size)]
        y = actual[i:min(i+step, size)]
        errors.append(float(np.sqrt(np.mean((x-y)**2)) / max(400, np.sqrt(np.mean(x*x)))))
    require(max(errors) < .35, 'AUDIO_CONTENT')
    return dict(samples=cursor, rate=48000, channels=channels, firstSec=float(a[0]['pts_time']),
                endSec=cursor/48000, worst50msError=max(errors), signalSha256=digest(data))


def subtitles(movie, score, vtt):
    packets = probe(movie, '-select_streams', 's', '-show_packets', '-show_data')['packets']
    require(len(packets) == len(score['cues']), 'CUE_COUNT')
    observed = []
    def stamp(ms):
        return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
    expected = 'WEBVTT\n\n'
    for c, p in zip(score['cues'], packets):
        start, end = [(c[k]-score['startUs'])//1000 for k in ('startUs','endUs')]
        text = re.sub(r'[\r\n]+', ' ', c['text'].strip()).replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')
        expected += f'{stamp(start)} --> {stamp(end)}\n{text}\n\n'
        data = bytes.fromhex(''.join(line[10:49] for line in p['data'].strip().splitlines())).decode()
        require(data == text and round(float(p['pts_time'])*1000) == start and
                round(float(p['duration_time'])*1000) == end-start, 'SUBTITLE')
        observed.append(dict(id=c['findingId'], text=data, startMs=start, endMs=end))
    require(vtt.read_text(encoding='utf8') == expected, 'VTT')
    return observed


def verify(root, trusted):
    raw = (root/'manifest.json').read_bytes()
    require(digest(raw) == trusted, 'UNTRUSTED')
    doc = json.loads(raw)
    require(doc['version'] == 'kw37.movie.1', 'VERSION')
    web = root/'web'
    m = doc['meta']
    w, h, strip = m['width'], m['height'], m['strip']
    d = m['durationUs']
    num, den = m['fps']['num'], m['fps']['den']
    scale = 1000000*den
    n = (d*num+scale-1)//scale
    names = [f'png/{i:06}.png' for i in range(n)]
    wanted = set(names) | {'web/'+name for name in (
        'movie.webm','index.html','guide.wav','guide.vtt','performance.json','still.png')}
    require({x.relative_to(root).as_posix() for x in root.rglob('*') if x.is_file()} ==
            wanted | {'manifest.json'} and set(doc['digests']) == wanted, 'FILE_SET')
    for name in wanted:
        require(digest((root/name).read_bytes()) == doc['digests'][name], 'TAMPER '+name)
    score = json.loads((web/'performance.json').read_bytes())
    require(score['endUs']-score['startUs'] == d, 'SPAN')
    movie = web/'movie.webm'
    info = probe(movie, '-show_streams', '-show_format')
    streams = info['streams']
    require([s['codec_name'] for s in streams] == ['vp9','opus','webvtt'], 'TRACKS')
    require((streams[0]['width'],streams[0]['height']) == (w,h+strip), 'SIZE')
    length = float(info['format']['duration'])
    require(abs(length-d/1e6) <= den/num+.01, 'DURATION')
    sound = audio(movie, web/'guide.wav', d, streams[1]['channels'])
    cues = subtitles(movie, score, web/'guide.vtt')
    pts = probe(movie, '-select_streams', 'v', '-show_entries','frame=pts_time')['frames']
    video = frames(movie)
    require(len(m['frames']) == len(video) == len(pts) == n, 'COUNT')
    require(video == frames(root/'png/%06d.png'), 'PIXELS')
    still = Image.open(web/'still.png').convert('RGB')
    require(still.size == (w,h), 'STILL_SIZE')
    rows, labels, boards = [], {}, set()
    for i, name in enumerate(names):
        us = i*scale//num
        observed = round(float(pts[i]['pts_time'])*1e6)
        require(abs(observed-us) <= 1000, 'VIDEO_PTS')
        cue = next((c['findingId'] for c in score['cues'] if
                    c['startUs'] <= us+score['startUs'] < c['endUs']), None)
        require(m['frames'][i] == dict(us=us,cue=cue), 'GRID')
        im = Image.open(root/name).convert('RGB')
        require(im.size == (w,h+strip), 'PNG_SIZE')
        board = digest(im.crop((0,0,w,h)).tobytes())
        boards.add(board)
        label = im.crop((strip*2,h,w-strip*2,h+strip))
        require((label.getextrema()[0][1] > 200) == bool(cue), 'CAPTION_VISIBILITY')
        key = next((c['text'] for c in cues if c['id']==cue), '')
        value = digest(label.tobytes())
        require(labels.setdefault(key,value) == value, 'CAPTION_CHANGE')
        rows.append(dict(index=i,expectedUs=us,decodedUs=observed,cue=cue,yuv420=video[i],board=board))
    require(len(set(labels.values())) == len(labels), 'CAPTION_DUPLICATE')
    still_hash = digest(still.tobytes())
    if m['mode']=='still':
        require(boards == {still_hash}, 'STILL_CHANGED')
    for c in cues:
        c['burnedOffsetUs'] = next(row['decodedUs'] for row in rows if row['cue']==c['id'])-c['startMs']*1000
        require(abs(c['burnedOffsetUs']) <= min(80000, scale/num+2000), 'CUE_OFFSET')
    return dict(sha256=trusted, count=n, durationSec=length, font=m['fontHash'], still=still_hash,
                distinctBoards=len(boards), audio=sound, subtitles=cues, frames=rows)


if __name__ == '__main__':
    print(json.dumps(verify(Path(sys.argv[1]), sys.argv[2]), ensure_ascii=False, indent=2))
