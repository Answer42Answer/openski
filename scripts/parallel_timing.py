"""Fit paired upper-limb offsets to flexion in the SkiPose Parallel Timing example.

python scripts/parallel_timing.py /path/to/label.txt  (NumPy and SciPy)
https://github.com/yingtian22/SkiPose/blob/f33a8c5a96f692b1ab6f9cbe8db7172d93e00422/Parallel%20Timing/label.txt
Input is external, MIT, Copyright (c) 2025 Tian. No frames or absolute positions
are required by the game. This is one example, not a biomechanical standard.
"""
from pathlib import Path
import hashlib
import re
import sys

import numpy as np
from scipy.ndimage import gaussian_filter1d


def unit(v):
    return v / np.maximum(1.e-8, np.linalg.norm(v, axis=-1, keepdims=True))


def dot(a, b):
    return (a*b).sum(axis=-1)


def fit(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != '5457eebd50d9a374fdb61c24c5fd6b4a10fea832382e5ab0682c8e732e7cb65e':
        raise ValueError('Use the pinned Parallel Timing labels')
    a = np.array([[float(i) for i in re.findall(r'-?\d+\.?\d*', line)]
                  for line in raw.decode().splitlines()])
    time = a[:, 0]
    assert np.all(np.diff(time) > 0)
    p = a[:, 1:].reshape(-1, 18, 7)[:, :, :3]

    # Inferred bilateral chains. Check length and variance to catch a
    # different skeleton or units. Pairing makes the fit side independent.
    def bend(i, lengths):
        first, second = p[:, i+1]-p[:, i], p[:, i+2]-p[:, i+1]
        for bone, expected in zip((first,second), lengths):
            length = np.linalg.norm(bone, axis=1)
            assert abs(np.median(length)-expected) < .025 and np.std(length) < .016
        return np.arccos(np.clip(dot(unit(first), unit(second)), -1., 1.))

    a, b = [bend(i, (.448, .425)) for i in (4, 7)]
    u, v = [bend(i, (.28, .26)) for i in (11, 15)]
    torso = unit((p[:, 11]+p[:, 15])*.5-p[:, 0])
    lateral = unit(p[:, 15]-p[:, 11])
    front = unit(np.cross(lateral, torso))
    assert np.median(dot(p[:, 5]+p[:, 8]-p[:, 0]-(p[:, 6]+p[:, 9])*.5, front)) > .05
    reach = dot((p[:, 13]-p[:, 11])-(p[:, 17]-p[:, 15]), front)*.5
    # A half difference cancels common crouching, global motion and
    # level changes. Hold out the end of the sequence for error checks.
    x = gaussian_filter1d((a-b)*.5, 4)
    train = time < 22.
    for name, y in [('elbow (rad)', (u-v)*.5), ('reach (m)', reach)]:
        k = x[train] @ y[train] / (x[train] @ x[train])
        actual = y[~train]
        predicted = x[~train]*k
        rms = lambda v: np.sqrt(np.mean(v*v))
        print(name, 'gain', round(k, 4), 'symmetric and fitted holdout RMS',
              round(rms(actual), 4), round(rms(actual-predicted), 4))
        assert rms(actual-predicted) < rms(actual)


if __name__ == '__main__':
    fit(sys.argv[1])
