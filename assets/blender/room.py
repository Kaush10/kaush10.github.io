"""The room itself: slate walls, a window over the city, two walnut consoles and the desk."""
from math import cos, pi, sin

import numpy as np

from kit import Node, Shape, bar, box, lathe, quad, rod, rounded, slab

FLOOR, WALL, SIDE, HIGH, FRONT = -0.730, -0.460, 2.650, 3.300, 4.200
WINDOW = (-0.860, 0.860, 0.640, 1.660)
CONSOLE = -0.060


def pane(name, corners, material, dots, tile=1.0, holes=()):
    """A flat piece of the shell given as [origin, u edge, v edge], minus rectangular holes in 0..1."""
    origin, u, v = (np.array(p, float) for p in corners)
    lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    xs = sorted({0.0, 1.0, *(h[i] for h in holes for i in (0, 1))})
    ys = sorted({0.0, 1.0, *(h[i] for h in holes for i in (2, 3))})
    points, faces, uv, at = [], [], [], {}
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            mx, my = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(h[0] < mx < h[1] and h[2] < my < h[3] for h in holes):
                continue
            face = []
            for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                if (a, b) not in at:
                    at[a, b] = len(points)
                    points.append(u * xs[a] + v * ys[b])
                face.append(at[a, b])
                uv.append((xs[a] * lu / tile, ys[b] * lv / tile))
            faces.append(tuple(face))
    return Node(name, tuple(origin), tile=tile, dots=dots).add(Shape(np.array(points), faces, np.array(uv)), material)


def shell():
    x0, x1, y0, y1 = WINDOW
    hole = ((x0 + SIDE) / (2 * SIDE), (x1 + SIDE) / (2 * SIDE), (y0 - FLOOR) / (HIGH - FLOOR), (y1 - FLOOR) / (HIGH - FLOOR))
    tall, deep = HIGH - FLOOR, FRONT - WALL
    nodes = [
        pane("wall", [(-SIDE, FLOOR, WALL), (2 * SIDE, 0, 0), (0, tall, 0)], "slate", 205, 1.6, [hole]),
        pane("floor", [(-SIDE, FLOOR, FRONT), (2 * SIDE, 0, 0), (0, 0, -deep)], "floor", 130, 1.5),
        pane("side-left", [(-SIDE, FLOOR, FRONT), (0, 0, -deep), (0, tall, 0)], "slate", 60, 1.6),
        pane("side-right", [(SIDE, FLOOR, WALL), (0, 0, deep), (0, tall, 0)], "slate", 60, 1.6),
        Node("rug", (0.0, FLOOR + 0.0065, 0.640), tile=0.5, dots=150).add(Shape(*rug()), "rug"),
    ]
    trim = Node("trim", tile=0.5)
    trim.add(slab(rounded(2.420, 1.420, 0.010, 3), 0.0062, 0.002, back=False).rot(x=-pi / 2).at(0, FLOOR + 0.0002, 0.640), "matte", (1.6, 1.5, 1.8))
    # Panel joints, and a shadow gap where the wall meets the floor
    for x in (-0.985, 0.985):
        trim.add(quad(0.0045, tall).at(x, (FLOOR + HIGH) / 2, WALL + 0.0006), "ink")
    trim.add(quad(2 * SIDE, 0.0045).at(0, 1.930, WALL + 0.0006), "ink")
    trim.add(bar(0.070, 2 * SIDE, 0.012, 0.001, 30).rot(z=pi / 2).at(SIDE, FLOOR + 0.035, WALL + 0.006), "matte")
    return [*nodes, trim]


def rug():
    flat = quad(2.400, 1.400).rot(x=-pi / 2)
    return flat.v, flat.f


def window():
    """A deep reveal, a dark frame and wooden blinds let down to the sill."""
    x0, x1, y0, y1 = WINDOW
    w, h, cy = x1 - x0, y1 - y0, (y0 + y1) / 2
    node = Node("window", (0.0, 0.0, WALL), tile=0.6)
    deep = 0.160
    upright = lambda s, x: bar(s, h, deep, 0.001, 10).at(x, y0, -deep / 2)
    level = lambda s, y: bar(s, w, deep, 0.001, 16).rot(z=pi / 2).at(w / 2, y, -deep / 2)
    for shape in (upright(0.012, x0 + 0.006), upright(0.012, x1 - 0.006), level(0.012, y1 - 0.006)):
        node.add(shape, "matte", (1.3, 1.3, 1.4))
    node.add(bar(0.022, w + 0.060, 0.200, 0.002, 16).rot(z=pi / 2).at(w / 2 + 0.030, y0 - 0.003, -0.074), "satin")
    for x in (x0 + 0.030, 0.0, x1 - 0.030):
        node.add(bar(0.036, h, 0.030, 0.002, 6).at(x, y0, -deep + 0.010), "black")
    for y in (y0 + 0.026, y1 - 0.030):
        node.add(bar(0.036, w, 0.030, 0.002, 8).rot(z=pi / 2).at(w / 2, y, -deep + 0.010), "black")
    blinds = Node("blinds", (0.0, 0.0, WALL), tile=0.4)
    blinds.add(bar(0.044, w - 0.030, 0.060, 0.003, 16).rot(z=pi / 2).at(w / 2 - 0.015, y1 - 0.036, -0.060), "blind", (0.8, 0.8, 0.8))
    count, pitch = 21, 0.0440
    for k in range(count):
        y = y1 - 0.086 - k * pitch
        slat = bar(0.0030, w - 0.036, 0.0500, 0.0012, 18).rot(z=pi / 2).rot(x=0.38 + 0.03 * sin(k * 2.1))
        blinds.add(slat.at(w / 2 - 0.018, y, -0.060), "blind", (0.94 + 0.10 * sin(k * 1.7),) * 3)
    for x in (-0.640, 0.0, 0.640):
        for z in (-0.036, -0.084):
            blinds.add(rod(0.0008, count * pitch, 5).at(x, y1 - 0.050 - count * pitch, z), "blind", (1.4, 1.2, 1.2))
    for k, x in enumerate((0.716, 0.738)):
        drop = 0.420 + 0.030 * k
        blinds.add(rod(0.0009, drop, 5).at(x, y1 - 0.060 - drop, -0.026), "blind", (1.4, 1.2, 1.2))
        blinds.add(lathe([(0.0030, 0), (0.0072, 0.0040), (0.0060, 0.0180), (0.0032, 0.0300), (0, 0.0310)], 16).at(x, y1 - 0.090 - drop, -0.026), "blind", (1.1, 1, 1))
    city = Node("city", (0.0, 1.150, WALL - 1.000)).add(quad(4.400, 2.200), "city")
    return [node, blinds, city]


def console(name, x, w, d=0.460):
    """A low cabinet with a reeded walnut front and a black top."""
    node = Node(name, (x, FLOOR, WALL), tile=0.8)
    h = CONSOLE - FLOOR
    node.add(bar(h - 0.110, w - 0.060, d - 0.060, 0.002, 14).rot(z=pi / 2).at(w / 2 - 0.030, 0.060 + (h - 0.110) / 2, (d - 0.060) / 2), "satin", (0.7, 0.7, 0.7))
    node.add(bar(0.060, w - 0.140, d - 0.140, 0.002, 6).rot(z=pi / 2).at(w / 2 - 0.070, 0.030, (d - 0.140) / 2), "matte")
    # Reeds: half rounds with a flat back
    pitch = 0.0235
    count = int((w - 0.030) / pitch)
    a = np.linspace(0, pi, 7)
    half = np.stack([pitch * 0.47 * np.cos(a), pitch * 0.47 * np.sin(a)], 1)
    def reed(length, cuts=9):
        rows = [np.column_stack([half[:, 0], np.full(7, y), half[:, 1]]) for y in np.linspace(0, length, cuts + 1)]
        faces = [(k * 7 + i + 1, k * 7 + i, k * 7 + 7 + i, k * 7 + 8 + i) for k in range(cuts) for i in range(6)]
        return Shape(np.concatenate(rows), faces)
    tall = h - 0.106
    for k in range(count):
        tone = 0.92 + 0.16 * ((k * 7919) % 13) / 13
        node.add(reed(tall).at((k - (count - 1) / 2) * pitch, 0.060, d - 0.056), "walnut", (tone,) * 3)
    for side in (-1, 1):
        for k in range(int((d - 0.080) / pitch)):
            node.add(reed(tall, 6).rot(y=side * pi / 2).at(side * (w / 2 - 0.028), 0.060, 0.020 + k * pitch), "walnut")
    node.add(slab(rounded(w, d, 0.006, 3), 0.0460, 0.0016).rot(x=-pi / 2).at(0, h - 0.0460, d / 2), "satin", (1.15, 1.15, 1.2))
    top = Node(f"{name}-top", (x, CONSOLE + 0.0002, WALL + d / 2), tile=1.0, dots=560).add(flat(w - 0.006, d - 0.006), "desk")
    return [node, top]


def flat(w, d):
    shape = quad(w, d).rot(x=-pi / 2)
    return Shape(shape.v, shape.f)


def slats():
    """Walnut battens behind the listening table, washed by a long picture light."""
    node = Node("slats", (-1.640, CONSOLE + 0.002, WALL), tile=0.8)
    w, h, pitch = 1.250, 1.560, 0.0420
    node.add(box(w, h, 0.0060, 0.001).at(0, h / 2, 0.0036), "ink", (1.5, 1.4, 1.4))
    count = int(w / pitch)
    for k in range(count):
        tone = 0.86 + 0.24 * ((k * 104729) % 17) / 17
        node.add(bar(0.0270, h, 0.0200, 0.0016, 26).at((k - (count - 1) / 2) * pitch, 0, 0.0160), "walnut", (tone,) * 3)
    light = Node("sconce", (-1.640, 1.020, WALL + 0.026), tile=0.4)
    light.add(rod(0.0110, 0.900, 28, 0.0015).rot(z=pi / 2).at(0.450, 0, 0.1100), "brass")
    for x in (-0.300, 0.300):
        light.add(rod(0.0045, 0.1060, 14).rot(x=pi / 2).at(x, 0, 0), "brass")
        light.add(rod(0.0200, 0.0070, 32, 0.0010).rot(x=pi / 2).at(x, 0, 0), "brass")
    glow = Node("sconce-light", (0, -0.0106, 0.1100), parent=light).add(box(0.880, 0.0030, 0.0120, 0.0008), "bulb")
    return [node, light, glow]


def desk():
    w, d, z = 1.800, 0.780, 0.010
    node = Node("desk", (0.0, 0.0, z), tile=0.8)
    node.add(slab(rounded(w, d, 0.006, 4), 0.0280, 0.0020).rot(x=-pi / 2).at(0, -0.0280, 0), "satin", (1.0, 1.0, 1.1))
    for x in (-0.780, 0.780):
        for s in (-0.320, 0.320):
            node.add(bar(0.050, 0.696, 0.050, 0.002, 6).at(x, FLOOR + 0.006, s), "matte")
        node.add(bar(0.040, 0.620, 0.040, 0.002, 4).rot(x=pi / 2).at(x, -0.052, -0.310), "matte")
        node.add(bar(0.030, 0.620, 0.030, 0.002, 4).rot(x=pi / 2).at(x, FLOOR + 0.021, -0.310), "matte")
    node.add(bar(0.050, 1.560, 0.030, 0.002, 12).rot(z=pi / 2).at(0.780, -0.056, -0.300), "matte")
    node.add(bar(0.080, 1.000, 0.090, 0.004, 10).rot(z=pi / 2).at(0.500, -0.120, -0.250), "matte")
    top = Node("desk-top", (0.0, 0.0002, z), tile=1.0, dots=780).add(flat(w - 0.006, d - 0.006), "desk")
    tape = Node("tape", (0.0, -0.0170, z - d / 2 - 0.0030), tile=0.4).add(box(1.700, 0.0110, 0.0040, 0.0010), "tape")
    return [node, top, tape]


def plant():
    """A snake plant in a black pot, to break the straight lines by the window."""
    node = Node("plant", (2.380, FLOOR, 0.020), tile=0.3)
    node.add(lathe([(0.100, 0), (0.106, 0.006), (0.124, 0.235), (0.122, 0.242), (0.114, 0.242), (0.112, 0.220), (0, 0.220)], 40), "matte", (1.4, 1.4, 1.5))
    rng = np.random.default_rng(3)
    for k in range(17):
        a, out = k * 2.4, 0.020 + 0.062 * (k / 17) ** 0.7
        tall = 0.92 - 0.45 * (k / 17) + 0.10 * rng.random()
        lean = 0.05 + 0.20 * (k / 17)
        twist = rng.random() * 1.3
        rows, v = 14, []
        for i in range(rows):
            t = i / (rows - 1)
            half = 0.030 * (0.55 + 0.75 * sin(min(t * 1.35 + 0.18, 1.0) * pi * 0.62)) * (1 - t ** 5) ** 0.8 + 0.0006
            spin = twist * t + a
            centre = np.array([cos(a) * (out + lean * tall * t * t), 0.200 + tall * t, sin(a) * (out + lean * tall * t * t)])
            for s, fold in ((-1, 0.004), (0, -0.003), (1, 0.004)):
                v.append(centre + [cos(spin + pi / 2) * half * s + cos(spin) * fold, 0, sin(spin + pi / 2) * half * s + sin(spin) * fold])
        f = [(i * 3 + j, i * 3 + j + 1, i * 3 + 4 + j, i * 3 + 3 + j) for i in range(rows - 1) for j in range(2)]
        leaf = Shape(np.array(v), f + [tuple(reversed(face)) for face in f])
        def tone(p):
            band = 0.5 + 0.5 * np.sin(p[:, 1] * 95 + 3 * np.sin(p[:, 0] * 120))
            return np.outer(0.55 + 0.75 * band, [0.030, 0.075, 0.045]) / 0.8
        corners = leaf.v[np.concatenate([np.array(face) for face in leaf.f])]
        node.add(leaf, "print", tone(corners))
    return node


def make():
    return [*shell(), *window(), *console("music-console", -1.640, 1.250), *console("games-console", 1.640, 1.140), *slats(), *desk(), plant()]
