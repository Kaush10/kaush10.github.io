"""What makes the room somewhere to stay: the chair, the floor lamp and a tree by the window."""
from math import cos, pi, sin, tau

import numpy as np

from kit import Node, Shape, box, curve, lathe, paint, ring, rod, sculpt, slab, smax, tube
from plan import FLOOR


def cushion(w, h, d, r):
    """A signed distance to a rounded box, for upholstery."""
    size = np.array([w, h, d]) / 2 - r
    def distance(p):
        q = np.abs(p) - size
        return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
    return distance


def chair():
    """A studio chair: black leather on a bent walnut shell, turned a little towards the records."""
    node = Node("chair", (-0.560, FLOOR + 0.013, 0.860), (0.0, 0.72, 0.0), tile=0.25)
    # Five legs on castors
    for k in range(5):
        a = k * tau / 5 + 0.3
        leg = curve([(0.030, 0.118, 0), (0.120, 0.106, 0), (0.300, 0.072, 0)], 9)
        node.add(tube(leg, np.linspace(0.019, 0.012, 9), 10, flat=0.8).rot(y=a), "silver", (0.55, 0.55, 0.58))
        put = lambda shape: shape.rot(y=a + 0.7 * sin(k * 2.0)).at(0.300 * cos(a), 0, -0.300 * sin(a))
        node.add(put(rod(0.0075, 0.030, 12).at(0, 0.046, 0)), "steel")
        for s in (-1, 1):
            node.add(put(rod(0.0270, 0.0170, 28, 0.004).rot(x=pi / 2).at(0.012, 0.0270, s * 0.0135 - 0.0085)), "rubber", (1.5, 1.5, 1.5))
        node.add(put(box(0.036, 0.020, 0.012, 0.004).at(0.006, 0.0460, 0)), "satin")
    node.add(lathe([(0.034, 0.092), (0.040, 0.100), (0.040, 0.132), (0.030, 0.142), (0.026, 0.146), (0.026, 0.300), (0.0165, 0.304), (0.0165, 0.392), (0, 0.392)], 32), "satin", (1.6, 1.6, 1.7))
    node.add(slab([(-0.090, -0.060), (0.090, -0.060), (0.110, 0.080), (-0.110, 0.080)], 0.026, 0.004).rot(x=-pi / 2).at(0, 0.386, 0.010), "satin")
    node.add(rod(0.0045, 0.110, 12).rot(z=-pi / 2 + 0.12).at(0.090, 0.398, -0.030), "steel")

    # The seat: a crowned pad with a rolled front, in a walnut tray
    pad = cushion(0.500, 0.100, 0.490, 0.042)
    def seat(p):
        q = p.copy()
        q[..., 1] = q[..., 1] - 0.014 * np.cos(np.clip(q[..., 0] / 0.25, -1, 1) * pi / 2) + 0.42 * np.maximum(-q[..., 2] - 0.140, 0) ** 1.6
        d = pad(q)
        for line in (-0.080, 0.080):
            d = d + 0.0060 * np.exp(-((q[..., 0] - line) / 0.0060) ** 2) * (q[..., 1] > 0)
        return d
    node.add(sculpt(seat, (-0.265, -0.075, -0.260), (0.265, 0.080, 0.260), 0.0072, 5200).at(0, 0.480, -0.010), "leather")
    tray = lambda p: smax(cushion(0.512, 0.100, 0.500, 0.045)(p - [0, 0.012, 0]), p[..., 1] + 0.006, 0.004)
    node.add(sculpt(tray, (-0.270, -0.060, -0.265), (0.270, 0.012, 0.265), 0.0080, 1500).at(0, 0.468, -0.008), "walnut")

    # The back wraps round the sitter. Straighten that bend first, then it is a flat pad with quilted channels.
    lean = 0.200
    def unwrap(p):
        q = p.copy()
        q[..., 2] = q[..., 2] + 0.95 * q[..., 0] ** 2 + 0.10 * np.sin(np.clip(q[..., 1] / 0.25, -1, 1) * pi / 2) ** 2
        return q
    soft = cushion(0.470, 0.390, 0.074, 0.034)
    def back(p):
        q = unwrap(p)
        d = soft(q)
        for line in (-0.098, 0.0, 0.098):
            d = d + 0.0075 * np.exp(-((q[..., 1] - line) / 0.0075) ** 2) * (q[..., 2] < 0.004)
        return d
    hard = cushion(0.500, 0.420, 0.040, 0.018)
    pose = lambda shape: shape.rot(x=lean).at(0, 0.708, 0.255)
    node.add(pose(sculpt(back, (-0.260, -0.220, -0.200), (0.260, 0.220, 0.060), 0.0072, 5200)), "leather")
    node.add(pose(sculpt(lambda p: hard(unwrap(p) - [0, 0, 0.034]), (-0.275, -0.235, -0.200), (0.275, 0.235, 0.090), 0.0064, 3400)), "walnut", (1.1, 1.1, 1.1))
    # Steel spine from the seat to the shell
    spine = curve([(0, 0.400, 0.060), (0, 0.396, 0.220), (0, 0.440, 0.318), (0, 0.560, 0.326), (0, 0.660, 0.326)], 24)
    node.add(tube(spine, 0.0150, 12, flat=2.1), "satin", (1.6, 1.6, 1.7))
    # Padded arms on loops
    for s in (-1, 1):
        loop = curve([(s * 0.200, 0.420, 0.080), (s * 0.292, 0.430, 0.080), (s * 0.312, 0.520, 0.070), (s * 0.312, 0.640, 0.050), (s * 0.308, 0.655, 0.040)], 22)
        node.add(tube(loop, 0.0120, 10, flat=1.5), "satin", (1.6, 1.6, 1.7))
        arm = lambda p: cushion(0.072, 0.044, 0.290, 0.020)(p + np.stack([0 * p[..., 0], 0.10 * np.maximum(-p[..., 2] - 0.06, 0) ** 1.4, 0 * p[..., 0]], -1))
        node.add(sculpt(arm, (-0.042, -0.040, -0.155), (0.042, 0.030, 0.155), 0.0056, 900).at(s * 0.306, 0.676, -0.010), "leather")
    return node


def floor_lamp():
    """A linen drum on a black stem, in the corner between the desk and the records."""
    node = Node("floor-lamp", (-1.290, FLOOR, -0.190), tile=0.3)
    node.add(lathe([(0.150, 0), (0.153, 0.004), (0.150, 0.020), (0.020, 0.028), (0.012, 0.040), (0, 0.040)], 64), "satin", (1.3, 1.3, 1.3))
    node.add(rod(0.0080, 1.420, 16).at(0, 0.030, 0), "satin")
    node.add(lathe([(0.0150, 0), (0.0170, 0.004), (0.0170, 0.030), (0.0130, 0.036), (0, 0.036)], 28).at(0, 0.900, 0), "brass")
    low, high, r0, r1 = 1.300, 1.590, 0.172, 0.148
    rows = np.linspace(0, 1, 11)
    outside = lathe([(r0 + (r1 - r0) * t, low + (high - low) * t) for t in rows], 56)
    inside = lathe([(r0 + (r1 - r0) * t - 0.003, low + (high - low) * t) for t in rows[::-1]], 56)
    # The linen is brightest beside the bulb and yellower towards the rims
    glow = lambda p: np.outer(0.10 + 0.34 * np.exp(-((p[:, 1] - (low + 0.150)) / 0.105) ** 2), [1.0, 0.93, 0.84])
    node.add(outside, "shade", paint(outside, glow))
    node.add(inside, "shade", paint(inside, lambda p: 1.6 * glow(p)))
    for r, y in ((r0, low), (r1, high)):
        node.add(ring(r - 0.001, 0.0032, 64, 6).rot(x=pi / 2).at(0, y, 0), "brass", (0.6, 0.6, 0.6))
    for k in range(3):
        node.add(rod(0.0018, r1, 6).rot(z=pi / 2).rot(y=k * tau / 3).at(0, high - 0.020, 0), "brass")
    node.add(lathe([(0.012, 0), (0.030, 0.030), (0.034, 0.050), (0.020, 0.078), (0, 0.084)], 24).at(0, 1.400, 0), "bulb", (0.7, 0.7, 0.7))
    chain = curve([(0.050, 1.400, 0.02), (0.051, 1.330, 0.02), (0.050, 1.255, 0.02)], 8)
    node.add(tube(chain, 0.0012, 5), "brass")
    node.add(lathe([(0, -0.008), (0.005, -0.002), (0.005, 0.003), (0, 0.009)], 12).at(0.050, 1.250, 0.02), "brass")
    return node


def leaf(long, wide, droop, fold):
    """One broad leaf that grows along +z from the origin."""
    v, rows = [], 8
    for i in range(rows):
        s = i / (rows - 1)
        half = wide * sin(pi * min(1.0, 0.06 + 0.94 * s) ** 0.80) ** 0.75 + 0.0006
        y = -droop * long * s * s
        wave = 0.05 * wide * sin(s * 11)
        v += [(-half, y + fold * half + wave, s * long), (-half * 0.5, y + fold * half * 0.35, s * long), (0, y, s * long), (half * 0.5, y + fold * half * 0.35, s * long), (half, y + fold * half - wave, s * long)]
    f = [(i * 5 + j, i * 5 + 5 + j, i * 5 + 6 + j, i * 5 + 1 + j) for i in range(rows - 1) for j in range(4)]
    return Shape(np.array(v), f + [face[::-1] for face in f])


def tree():
    """A rubber tree in a woven basket, reaching for the window."""
    node = Node("tree", (1.300, FLOOR, -0.130), tile=0.3)
    # Basket: rows of a flattened coil
    for k in range(13):
        r = 0.150 + 0.020 * sin(k / 12 * pi * 0.9)
        node.add(ring(r, 0.0108, 56, 6).rot(x=pi / 2).at(0, 0.011 + k * 0.0205, 0), "print", (0.26, 0.17, 0.095) if k not in (8, 9) else (0.035, 0.032, 0.032))
    node.add(rod(0.146, 0.004, 40).at(0, 0.232, 0), "print", (0.030, 0.020, 0.014))
    rng = np.random.default_rng(14)
    stems = [((0.0, 0.0), (-0.10, 1.62, 0.02)), ((0.03, 0.03), (0.09, 1.34, 0.10)), ((-0.03, 0.02), (-0.16, 1.02, 0.16))]
    for n, ((x, z), tip) in enumerate(stems):
        path = curve([(x, 0.230, z), (x * 1.5 + 0.02, 0.60, z * 1.6), (tip[0] * 0.6, tip[1] * 0.75, tip[2] * 0.7), tip], 40)
        node.add(tube(path, np.linspace(0.0105, 0.0040, 40), 8), "print", (0.105, 0.070, 0.045))
        count = (17, 14, 10)[n]
        for k in range(count):
            t = 0.36 + 0.64 * k / (count - 1)
            at = path[min(39, int(t * 39))]
            long = rng.uniform(0.150, 0.225) * (1.12 - 0.45 * t)
            lift = 0.25 + 0.75 * t ** 3 + rng.uniform(-0.2, 0.2)
            shape = leaf(long, long * 0.27, rng.uniform(0.18, 0.40), rng.uniform(0.25, 0.5))
            a = k * 2.4 + n + rng.uniform(-0.3, 0.3)
            shape = shape.at(0, 0, 0.026).rot(x=-lift).rot(y=a).at(*at)
            tone = np.array([0.020, 0.052, 0.026]) * rng.uniform(0.7, 1.5)
            node.add(shape, "leaf", tuple(tone / 0.10))
            stalk = np.array([[0, 0, 0], [0, 0.002, 0.014], [0, 0, 0.030]]) @ Shape(np.eye(3), []).rot(x=-lift).rot(y=a).v
            node.add(tube(stalk + at, 0.0016, 5), "print", (0.16, 0.10, 0.05))
    return node


def make():
    return [chair(), floor_lamp(), tree()]
