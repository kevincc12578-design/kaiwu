"""After capture-spring.mjs DIR standard LABEL --crown, run
python measure-crown.py DIR LABEL [--check]. Uses OpenCV and NumPy offline.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def motion(prev, frame, rect):
    x, y, right, bottom = rect
    p = cv2.goodFeaturesToTrack(prev[y:bottom, x:right], 100, .003, 4)
    if p is None:
        raise ValueError(f"No features in {rect}")
    p += np.float32([x, y])
    args = dict(winSize=(25, 25), maxLevel=2)
    q, valid, error = cv2.calcOpticalFlowPyrLK(prev, frame, p, None, **args)
    back, tracked, _ = cv2.calcOpticalFlowPyrLK(frame, prev, q, None, **args)
    good = (valid > 0) & (tracked > 0) & (error < 22) & (np.linalg.norm(back-p, axis=2) < .65)
    if not good.any():
        raise ValueError(f"No reliable tracks in {rect}")
    return np.median((q-p)[good], axis=0).round(4)


def measure(folder, label):
    def load(suffix):
        path = folder / (label + suffix + '.rgba')
        return np.memmap(path, mode='r', dtype='uint8', shape=(360, 170, 1280, 4))[:, ::-1]

    frames, field = load(''), load('-field')
    roots, fringe = [], []
    prev = cv2.cvtColor(frames[0], cv2.COLOR_RGBA2GRAY)
    for image in frames[1:]:
        current = cv2.cvtColor(image, cv2.COLOR_RGBA2GRAY)
        roots.append(motion(prev, current, (451, 14, 821, 70)))
        fringe.append(motion(prev, current, (462, 108, 810, 159)))
        prev = current
    roots, fringe = np.array(roots), np.array(fringe)
    # A moving reference is essential: a frozen or blank recording cannot pass.
    def direction(start, stop, axis):
        a, b = (v[start:stop, axis] for v in (roots, fringe))
        moving = np.abs(b) > .2
        return {'movingFrames': int(moving.sum()),
                'reverseFrames': int((moving & (a*np.sign(b) < -.2)).sum()),
                'peakMismatchPxPerFrame': float(np.max(np.abs(a-b)))}

    # Decode upper 8 bits from R and lower 4 bits from B. The constant bias
    # cancels in the vertical difference. Values are in source-image pixels.
    band = field[180:288, :60, 436:830]
    x = (band[..., 0].astype(np.float32)*16 + band[..., 2]//16)/32
    shear = np.abs(x[:, 8:]-x[:, :-8])
    return {'horizontal': direction(180, 288, 0), 'vertical': direction(288, 336, 1),
            'maxShear8px': float(shear.max()), 'p99Shear8px': float(np.percentile(shear, 99))}


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder', type=Path)
    cli.add_argument('label')
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    stats = measure(args.folder, args.label)
    print(json.dumps(stats, indent=2))
    if args.check:
        for axis in ['horizontal', 'vertical']:
            if not stats[axis]['movingFrames'] or stats[axis]['reverseFrames']:
                raise SystemExit(f'Root direction regression ({axis})')
        if stats['maxShear8px'] > .5:
            raise SystemExit('Excessive horizontal shear in the top 60 rows')
