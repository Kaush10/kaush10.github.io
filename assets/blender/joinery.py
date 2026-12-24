"""Cabinet work that more than one wall uses."""
from math import pi

import numpy as np

from kit import Shape, bar, block, box, quad, rounded, slab

REED = 0.0235


def flat(w, d):
    """A level sheet for the lightmap."""
    shape = quad(w, d).rot(x=-pi / 2)
    return Shape(shape.v, shape.f)


def rail(length, h, d, r=0.0012, cuts=14):
    """A bar that lies along x, centred on the origin."""
    return bar(h, length, d, r, cuts).rot(z=pi / 2).at(length / 2)


def reeds(node, w, h, x, y, z, material="walnut", cuts=8):
    """A front of half-round battens, `w` wide and `h` tall, standing on (x, y, z) and facing +z."""
    count = round(w / REED)
    pitch = w / count
    a = np.linspace(0, pi, 7)
    half = np.stack([pitch * 0.47 * np.cos(a), pitch * 0.47 * np.sin(a)], 1)
    rows = np.concatenate([np.column_stack([half[:, 0], np.full(7, up), half[:, 1]]) for up in np.linspace(0, h, cuts + 1)])
    reed = Shape(rows, [(k * 7 + i + 1, k * 7 + i, k * 7 + 7 + i, k * 7 + 8 + i) for k in range(cuts) for i in range(6)])
    for k in range(count):
        tone = 0.90 + 0.20 * ((k * 7919) % 13) / 13
        node.add(reed.at(x + (k - (count - 1) / 2) * pitch, y, z), material, (tone,) * 3)


def cabinet(node, w, d, floor, top, bays):
    """A long low cabinet on a recessed plinth. `bays` lists (width share, "reeds" or "open") from the left.

    Returns the open bays as (centre, width, bottom, height)."""
    skin, foot = 0.022, 0.075
    height = top - floor
    inner = height - foot - 0.034 - skin
    node.add(rail(w - 0.090, foot, d - 0.080, cuts=10).at(0, floor + foot / 2, (d - 0.080) / 2), "matte", (0.7, 0.7, 0.7))
    node.add(slab(rounded(w, d, 0.004, 3), 0.034, 0.0016).rot(x=-pi / 2).at(0, top - 0.034, d / 2), "satin", (1.15, 1.15, 1.2))
    node.add(rail(w - 0.012, skin, d - 0.012, cuts=20).at(0, floor + foot + skin / 2, (d - 0.012) / 2), "walnut")
    node.add(rail(w - 0.012, height - foot - 0.040, 0.008, cuts=16).at(0, floor + foot + (height - foot) / 2 - 0.018, 0.006), "walnut", (0.5, 0.5, 0.5))
    base = floor + foot + skin
    for side in (-1, 1):
        node.add(bar(skin, inner, d - 0.012, 0.0012, 8).at(side * (w / 2 - 0.006 - skin / 2), base, (d - 0.012) / 2), "walnut")
    total = sum(share for share, _ in bays)
    x, room, open_ = -w / 2 + 0.006 + skin, w - 0.012 - 2 * skin, []
    for i, (share, kind) in enumerate(bays):
        wide = room * share / total
        centre = x + wide / 2
        if i:
            node.add(bar(skin, inner, d - 0.026, 0.0012, 8).at(x, base, (d - 0.026) / 2), "walnut")
        if kind == "open":
            open_.append((centre, wide - skin, base, inner))
        else:
            node.add(rail(wide - 0.026, inner - 0.004, 0.012, cuts=6).at(centre, base + inner / 2, d - 0.036), "satin", (0.6, 0.6, 0.6))
            reeds(node, wide - 0.028, inner - 0.004, centre, base + 0.002, d - 0.030)
        x += wide
    return open_


#: Sleeve and book cloth, in linear colour.
CLOTH = np.array([(0.55, 0.50, 0.40), (0.030, 0.030, 0.034), (0.030, 0.050, 0.110), (0.36, 0.095, 0.040), (0.045, 0.090, 0.070), (0.42, 0.27, 0.070),
                  (0.62, 0.60, 0.55), (0.12, 0.030, 0.045), (0.060, 0.056, 0.060), (0.20, 0.26, 0.29), (0.022, 0.022, 0.026), (0.30, 0.24, 0.19)])


def records(node, x0, x1, y, z, seed):
    """A shelf packed with sleeves, spines to the room. `z` is the plane that the spines keep to."""
    rng = np.random.default_rng(seed)
    x = x0
    while x < x1 - 0.004:
        thick = rng.choice([0.0030, 0.0034, 0.0042, 0.0062], p=[0.45, 0.35, 0.15, 0.05])
        tone = CLOTH[rng.integers(len(CLOTH))] * rng.uniform(0.7, 1.15)
        out = 0.004 * rng.random() - (0.020 if rng.random() < 0.02 else 0)
        node.add(block(thick * 0.93, 0.3140 + 0.0016 * rng.random(), 0.3100).at(x + thick / 2, y + 0.1575, z - 0.155 + out), "print", tuple(tone))
        if rng.random() < 0.8:
            mark, long = CLOTH[rng.integers(len(CLOTH))], rng.uniform(0.030, 0.150)
            if abs(mark - tone).sum() < 0.35:
                mark = np.array([0.62, 0.60, 0.55]) if tone.sum() < 0.6 else np.array([0.03, 0.03, 0.035])
            node.add(quad(thick * 0.42, long).at(x + thick / 2, y + 0.292 - long / 2 - 0.02 * rng.random(), z + out + 0.0003), "print", tuple(mark))
        x += thick


def books(node, x, y, z, seed, count, turn=0.0):
    """Art books lying in a pile. Returns the height of the pile."""
    rng = np.random.default_rng(seed)
    for k in range(count):
        w, d, h = 0.290 - 0.022 * k, 0.225 - 0.016 * k, rng.uniform(0.018, 0.032)
        tone = CLOTH[(seed * 5 + k * 3) % len(CLOTH)]
        put = lambda shape: shape.rot(y=turn + rng.uniform(-0.10, 0.10) * 0).rot(y=0.09 * (k % 3 - 1)).at(x, y, z)
        for at in (0.0016, h - 0.0016):
            node.add(put(box(w, 0.0030, d, 0.0008).at(0, at, 0)), "print", tuple(tone))
        node.add(put(box(w, h - 0.002, 0.0030, 0.0010).at(0, h / 2, d / 2 - 0.0015)), "print", tuple(tone))
        node.add(put(block(w - 0.008, h - 0.006, d - 0.006).at(0, h / 2, -0.002)), "print", (0.72, 0.68, 0.60))
        light = np.array([0.72, 0.68, 0.58]) if tone.sum() < 0.8 else np.array([0.03, 0.03, 0.03])
        node.add(put(quad(w * rng.uniform(0.25, 0.5), h * 0.28).at(-w * 0.12, h / 2, d / 2 + 0.0004)), "print", tuple(light))
        y += h
    return y
