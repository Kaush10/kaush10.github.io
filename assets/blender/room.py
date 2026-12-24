"""The room itself: three walls that open towards the viewer, a window over the city, the ceiling and the desk."""
from math import cos, hypot, pi, sin

import numpy as np

from joinery import flat, rail
from kit import Node, Shape, bar, box, curve, lathe, quad, rod, rounded, slab, tube
from plan import ALONG, CEILING, CORNER, FLOOR, FRONT, REACH, RECESS, SOFFIT, SPLAY, SPOTS, TRACK_Y, TRACK_Z, WALL, WINDOW, frame, half

#: Depth of the lowered edge of the ceiling, and the height of its rim.
LEDGE, RIM = 0.420, 0.092
REVEAL = 0.220
#: Depth where the shell changes from fine light to coarse: what lies beyond is behind most views.
NEAR = 3.300


def pane(name, corners, material, dots, tile=1.0, holes=(), parent=None, tint=(1, 1, 1)):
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
    return Node(name, tuple(origin), parent=parent, tile=tile, dots=dots).add(Shape(np.array(points), faces, np.array(uv)), material, tint)


def level(name, outline, y, up, material, dots, tile=1.0, tint=(1, 1, 1)):
    """A level piece of the shell with any (x, z) outline. The grain runs into the room."""
    points = np.array([(x, 0, z) for x, z in outline], float)
    face = tuple(range(len(points)))
    normal = sum(np.cross(points[i], points[i - len(points) + 1])[1] for i in face)
    if (normal > 0) != up:
        face = face[::-1]
    uv = points[list(face)][:, [2, 0]] / tile
    return Node(name, (0.0, y, 0.0), tile=tile, dots=dots).add(Shape(points, [face], uv), material, tint)


def shell():
    x0, x1, y0, y1 = WINDOW
    tall = CEILING - FLOOR
    up = lambda y: (y - FLOOR) / tall
    hole = ((x0 + CORNER) / (2 * CORNER), (x1 + CORNER) / (2 * CORNER), up(y0), up(y1))
    left, right = frame("music", "side-music"), frame("games", "side-games")
    fold = 3.000
    across = lambda a, b: [(-half(a), a), (half(a), a), (half(b), b), (-half(b), b)]
    nodes = [
        left, right,
        pane("wall", [(-CORNER, FLOOR, WALL), (2 * CORNER, 0, 0), (0, tall, 0)], "plaster", 200, 1.9, [hole]),
        pane("side-music-wall", [(ALONG["music"] - fold, FLOOR, 0), (fold, 0, 0), (0, tall, 0)], "plaster", 150, 1.9, parent=left),
        pane("side-music-rest", [(ALONG["music"] - REACH, FLOOR, 0), (REACH - fold, 0, 0), (0, tall, 0)], "plaster", 34, 1.9, parent=left),
    ]
    start = -ALONG["games"]
    wide, low, high, _ = RECESS
    recess = ((-wide - start) / fold, (wide - start) / fold, up(low), up(high))
    nodes += [
        pane("side-games-wall", [(start, FLOOR, 0), (fold, 0, 0), (0, tall, 0)], "plaster", 150, 1.9, [recess], right),
        pane("side-games-rest", [(start + fold, FLOOR, 0), (REACH - fold, 0, 0), (0, tall, 0)], "plaster", 34, 1.9, parent=right),
        pane("back", [(half(FRONT), FLOOR, FRONT), (-2 * half(FRONT), 0, 0), (0, tall, 0)], "plaster", 24, 1.9),
        level("floor", across(WALL, NEAR), FLOOR, True, "floor", 128, 1.7),
        level("floor-rest", across(NEAR, FRONT), FLOOR, True, "floor", 34, 1.7),
        level("ceiling", across(WALL, NEAR), CEILING, False, "plaster", 74, 1.9, (1.5, 1.45, 1.4)),
        level("ceiling-rest", across(NEAR, FRONT), CEILING, False, "plaster", 24, 1.9, (1.5, 1.45, 1.4)),
        *soffit(), *rug(),
    ]
    trim = Node("trim", tile=0.6)
    # Skirting and a shadow gap, on the middle wall and on both sides
    trim.add(rail(2 * CORNER, 0.090, 0.014, cuts=24).at(0, FLOOR + 0.051, WALL + 0.007), "matte", (1.2, 1.15, 1.1))
    beams(trim)
    nodes.append(trim)
    for side, parent in (("music", left), ("games", right)):
        middle = (ALONG[side] - REACH / 2) * (1 if side == "music" else -1)
        skirt = Node(f"side-{side}-trim", parent=parent, tile=0.6)
        nodes.append(skirt.add(rail(REACH, 0.090, 0.014, cuts=36).at(middle, FLOOR + 0.051, 0.007), "matte", (1.2, 1.15, 1.1)))
    return nodes


def ledge(depth):
    """The line at `depth` from all three walls: far left, both corners, far right."""
    slip = depth * (1 - sin(SPLAY)) / cos(SPLAY)
    corner = CORNER + sin(SPLAY) * slip - cos(SPLAY) * depth
    end = lambda z: half(z) - depth / cos(SPLAY)
    return [(-end(FRONT), FRONT), (-corner, WALL + depth), (corner, WALL + depth), (end(FRONT), FRONT)]


def soffit():
    """The ceiling comes down round the edge. A walnut rim hides the strip that washes the plaster above it."""
    outer, inner = ledge(0.0), ledge(LEDGE)
    nodes = [level(f"soffit-{k}", [outer[k], outer[k + 1], inner[k + 1], inner[k]], SOFFIT, False, "plaster", 64, 1.9, (0.9, 0.9, 0.9)) for k in range(3)]
    rim = Node("rim", tile=0.8)
    glow = Node("cove", tile=0.8)
    back = ledge(LEDGE - 0.090)
    for k in range(3):
        for (a, b), node, h, d, y, material, cuts in ((inner[k:k + 2], rim, RIM, 0.020, SOFFIT + RIM / 2 - 0.012, "walnut", 40), (back[k:k + 2], glow, 0.006, 0.012, SOFFIT + 0.020, "bulb", 1)):
            long = hypot(b[0] - a[0], b[1] - a[1])
            way = -np.arctan2(b[1] - a[1], b[0] - a[0])
            node.add(rail(long + (0.008 if node is rim else -0.050), h, d, cuts=cuts).rot(y=way).at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2), material)
    return [*nodes, rim, glow]


def beams(node):
    """Oak beams across the ceiling, and the track of lamps that hangs below them."""
    for k, z in enumerate((0.480, 1.500, 2.520, 3.540)):
        wide = 2 * (half(z) - LEDGE / cos(SPLAY)) + 0.080
        node.add(rail(wide, 0.105, 0.120, 0.004, 40).at(0, CEILING - 0.0525, z), "walnut", (0.62 + 0.05 * (k % 2), 0.60, 0.58))
    node.add(rail(3.000, 0.022, 0.034, 0.003, 20).at(0, TRACK_Y + 0.030, TRACK_Z), "matte")
    for x, aim, _, _ in SPOTS:
        way = np.array(aim) - (x, TRACK_Y - 0.060, TRACK_Z)
        swing, tilt = np.arctan2(way[0], way[2]), np.arctan2(-way[1], hypot(way[0], way[2]))
        head = lambda shape: shape.rot(x=pi / 2).rot(x=tilt).rot(y=swing).at(x, TRACK_Y - 0.060, TRACK_Z)
        node.add(head(lathe([(0.0300, -0.075), (0.0340, -0.072), (0.0340, 0.070), (0.0325, 0.072), (0.0300, 0.060), (0.0, 0.050)], 36)), "matte", (1.3, 1.3, 1.3))
        node.add(head(rod(0.0270, 0.0010, 28).at(0, 0.0505, 0)), "bulb", (0.55, 0.55, 0.55))
        node.add(rod(0.0060, 0.052, 14).at(x, TRACK_Y - 0.032, TRACK_Z), "matte")


def rug():
    """A knotted rug with a fringe, big enough for the desk to stand on its edge."""
    w, d, h, z = 2.700, 1.800, 0.013, 1.080
    sheet = quad(w, d).rot(x=-pi / 2)
    pile = Node("rug", (0.0, FLOOR + h, z), tile=1.0, dots=190).add(Shape(sheet.v, sheet.f, np.array([(0, 1), (1, 1), (1, 0), (0, 0)], float)), "rug")
    edge = Node("rug-edge", (0.0, FLOOR, z), tile=0.5)
    edge.add(slab(rounded(w - 0.002, d - 0.002, 0.010, 3), h - 0.0006, 0.004, back=False).rot(x=-pi / 2), "print", (0.10, 0.075, 0.075))
    rng = np.random.default_rng(6)
    for side in (-1, 1):
        for k in range(120):
            at = (k + 0.5) / 120 * d - d / 2
            long, bend = rng.uniform(0.045, 0.070), rng.uniform(-0.012, 0.012)
            path = np.array([(0, h * 0.6, 0), (long * 0.4, 0.004, bend * 0.3), (long, 0.002, bend)]) * [side, 1, 1]
            edge.add(tube(path + [side * w / 2, 0, at], [0.0032, 0.0026, 0.0040], 5), "print", (0.40, 0.35, 0.30))
    return [pile, edge]


def window():
    """Steel frames in a deep reveal, a walnut sill, wooden blinds drawn halfway and the city beyond."""
    x0, x1, y0, y1 = WINDOW
    w, h = x1 - x0, y1 - y0
    node = Node("window", (0.0, 0.0, WALL), tile=0.7)
    for x in (x0, x1):
        node.add(bar(0.012, h, REVEAL, 0.001, 14).at(x + (0.006 if x < 0 else -0.006), y0, -REVEAL / 2), "print", (0.055, 0.053, 0.055))
    node.add(rail(w, 0.012, REVEAL, 0.001, 20).at(0, y1 - 0.006, -REVEAL / 2), "print", (0.055, 0.053, 0.055))
    node.add(rail(w + 0.080, 0.030, REVEAL + 0.045, 0.003, 30).at(0, y0 - 0.013, 0.0225 - REVEAL / 2), "walnut")
    # Three lights under three small ones, in slim black steel
    glass = 0.034 - REVEAL
    for x in np.linspace(x0 + 0.024, x1 - 0.024, 4):
        node.add(bar(0.034, h, 0.040, 0.003, 10).at(x, y0, glass), "black", (1.6, 1.6, 1.6))
    for y, thick in ((y0 + 0.018, 0.036), (y0 + 0.700, 0.026), (y1 - 0.020, 0.036)):
        node.add(rail(w, thick, 0.040, 0.003, 18).at(0, y, glass), "black", (1.6, 1.6, 1.6))
    node.add(rod(0.0050, 0.060, 12).rot(z=pi / 2 - 0.4).at(-0.330, y0 + 0.330, glass + 0.030), "brass")

    blinds = Node("blinds", (0.0, 0.0, WALL), tile=0.4)
    blinds.add(rail(w - 0.030, 0.050, 0.062, 0.003, 18).at(0, y1 - 0.038, -0.070), "blind", (0.8, 0.8, 0.8))
    count, pitch = 11, 0.0420
    for k in range(count):
        slat = bar(0.0032, w - 0.040, 0.0500, 0.0012, 26).rot(z=pi / 2).rot(x=0.30 + 0.05 * sin(k * 2.1))
        blinds.add(slat.at(w / 2 - 0.020, y1 - 0.090 - k * pitch, -0.070), "blind", (0.92 + 0.14 * sin(k * 1.7),) * 3)
    foot = y1 - 0.090 - count * pitch
    for k in range(4):
        blinds.add(rail(w - 0.040, 0.0036, 0.0500, 0.0012, 20).at(0, foot - 0.004 - k * 0.0042, -0.070), "blind")
    blinds.add(rail(w - 0.040, 0.0160, 0.0520, 0.0030, 20).at(0, foot - 0.029, -0.070), "blind", (0.85, 0.85, 0.85))
    for x in (-0.780, 0.0, 0.780):
        for z in (-0.045, -0.095):
            blinds.add(rod(0.0009, count * pitch + 0.030, 5).at(x, foot - 0.026, z), "blind", (1.5, 1.3, 1.3))
    for k, x in enumerate((-0.985, -0.962, -0.930)):
        drop = 0.560 + 0.040 * k
        blinds.add(rod(0.0010, drop, 5).at(x, y1 - 0.060 - drop, -0.036), "blind", (1.6, 1.4, 1.3))
        blinds.add(lathe([(0.0034, 0), (0.0082, 0.0046), (0.0070, 0.0200), (0.0036, 0.0330), (0, 0.0340)], 16).at(x, y1 - 0.092 - drop, -0.036), "blind", (1.2, 1.1, 1.1))
    # Far to near. The page draws one row of the skyline on each.
    city = [Node(f"city-{k}", (0.0, 1.700, WALL - away)).add(quad(2 * wide, wide), "city") for k, (away, wide) in enumerate(((4.400, 6.000), (2.700, 4.400), (1.300, 3.000)))]
    return [node, blinds, *sill(y0 + 0.002), *city]


def sill(y):
    """A few things that live in the window."""
    node = Node("sill", (0.0, y, WALL - 0.070), tile=0.2)
    # A tall bottle vase with two dry stems
    node.add(lathe([(0.0280, 0), (0.0400, 0.010), (0.0440, 0.045), (0.0300, 0.092), (0.0110, 0.118), (0.0100, 0.150), (0.0130, 0.156), (0.0105, 0.156), (0.0080, 0.120), (0, 0.110)], 40).at(-0.800, 0, 0), "print", (0.40, 0.24, 0.15))
    rng = np.random.default_rng(9)
    for k in range(3):
        sway = np.array([(-0.060, -0.010), (0.050, 0.020), (0.110, -0.030)][k])
        tip = np.array([-0.800 + sway[0], 0.340 - 0.050 * k, sway[1]])
        path = curve([(-0.800, 0.110, 0), (-0.800 + sway[0] * 0.25, 0.220, sway[1] * 0.3), tip], 18)
        node.add(tube(path, 0.0010, 5), "print", (0.30, 0.20, 0.10))
        for j in range(16):
            at = path[-1 - j % 9] + rng.normal(0, 0.007, 3)
            node.add(lathe([(0, -0.008), (0.0030, -0.002), (0.0032, 0.003), (0, 0.009)], 6).rot(x=rng.uniform(-1, 1), z=rng.uniform(-1, 1)).at(*at), "print", (0.62, 0.44, 0.24))
    # Paperbacks held up by a stone
    x = -0.560
    for k in range(7):
        thick, tall = rng.uniform(0.014, 0.026), rng.uniform(0.165, 0.200)
        tone = [(0.42, 0.10, 0.05), (0.50, 0.46, 0.38), (0.04, 0.07, 0.12), (0.40, 0.26, 0.08), (0.05, 0.05, 0.055), (0.55, 0.51, 0.44), (0.06, 0.12, 0.10)][k]
        node.add(box(thick, tall, 0.118, 0.0016).at(x + thick / 2, tall / 2, 0), "print", tone)
        node.add(quad(thick * 0.45, tall * 0.42).at(x + thick / 2, tall * 0.60, 0.0593), "print", (0.05, 0.05, 0.05) if sum(tone) > 1 else (0.60, 0.56, 0.48))
        x += thick + 0.0006
    node.add(lathe([(0.020, 0), *((0.036 * cos(a), 0.034 + 0.034 * sin(a)) for a in np.linspace(-1.1, pi / 2, 14))], 40).at(x + 0.046, 0, 0.006), "print", (0.44, 0.40, 0.35))
    # Two pots on the right
    for x, r, seed in ((0.560, 0.044, 1), (0.690, 0.034, 2)):
        pot = [(r * 0.74, 0), (r * 0.78, 0.003), (r, r * 1.60), (r * 0.94, r * 1.64), (r * 0.90, r * 1.40), (0, r * 1.36)]
        node.add(lathe(pot, 36).at(x, 0, 0), "print", (0.50, 0.21, 0.11) if seed == 1 else (0.56, 0.54, 0.50))
        for shape, tone in rosette(np.random.default_rng(seed), r * 1.5):
            node.add(shape.at(x, r * 1.38, 0), "print", tone)
    # A small brass clock
    node.add(rod(0.0460, 0.0260, 48, 0.0030).rot(x=pi / 2).at(0.900, 0.052, -0.012), "brass")
    node.add(rod(0.0400, 0.0004, 40).rot(x=pi / 2).at(0.900, 0.052, 0.0143), "print", (0.68, 0.64, 0.56))
    for a, long in ((0.9, 0.022), (-1.2, 0.031)):
        node.add(box(0.0018, long, 0.0005, 0.0001).at(0, long / 2 - 0.003, 0).rot(z=a).at(0.900, 0.052, 0.0150), "ink")
    for s in (-1, 1):
        node.add(rod(0.0040, 0.0140, 12).rot(z=0.35 * s).at(0.900 + s * 0.026, 0, 0), "brass")
    return [node]


def rosette(rng, size):
    """A succulent: thick pointed leaves in a spiral."""
    for k in range(26):
        t = k / 26
        a, lift = k * 2.4, 1.35 - 1.10 * t
        long = size * (0.45 + 0.65 * t)
        rows = np.linspace(0, 1, 6)
        v = []
        for s in rows:
            wide = 0.24 * long * sin(min(1, 0.25 + s) * pi) ** 0.7 * (1 - s ** 6) + 0.0003
            for side, drop in ((-1, 0.0), (0, -0.14 * long * (1 - s)), (1, 0.0)):
                v.append((side * wide, drop + long * 0.16 * s * s, s * long))
        f = [(i * 3 + j, i * 3 + 3 + j, i * 3 + 4 + j, i * 3 + 1 + j) for i in range(5) for j in range(2)]
        leaf = Shape(np.array(v), f + [face[::-1] for face in f]).rot(x=-lift).rot(y=a)
        yield leaf, tuple(np.array([0.085, 0.170, 0.105]) * rng.uniform(0.75, 1.25))


def desk():
    w, d, z = 1.800, 0.780, 0.010
    node = Node("desk", (0.0, 0.0, z), tile=0.8)
    node.add(slab(rounded(w, d, 0.006, 4), 0.0280, 0.0020).rot(x=-pi / 2).at(0, -0.0280, 0), "satin", (1.0, 1.0, 1.1))
    for x in (-0.780, 0.780):
        for s in (-0.320, 0.320):
            node.add(bar(0.050, 0.696, 0.050, 0.002, 10).at(x, FLOOR + 0.006, s), "matte")
        node.add(bar(0.040, 0.620, 0.040, 0.002, 6).rot(x=pi / 2).at(x, -0.052, -0.310), "matte")
        node.add(bar(0.030, 0.620, 0.030, 0.002, 6).rot(x=pi / 2).at(x, FLOOR + 0.021, -0.310), "matte")
    node.add(rail(1.560, 0.050, 0.030, 0.002, 16).at(0, -0.056, -0.300), "matte")
    # A wire basket keeps the leads off the floor
    for k in range(4):
        node.add(rod(0.0022, 1.100, 6).rot(z=pi / 2).at(0.550, -0.150 + 0.026 * (k % 2), -0.290 + 0.030 * k), "matte")
    for k in range(19):
        rib = curve([(0, -0.060, -0.296), (0, -0.126, -0.290), (0, -0.152, -0.260), (0, -0.152, -0.220), (0, -0.122, -0.196)], 9)
        node.add(tube(rib, 0.0018, 5).at(-0.540 + k * 0.060), "matte")
    node.add(box(0.340, 0.040, 0.052, 0.004).at(0.100, -0.128, -0.244), "white", (0.55, 0.55, 0.57))
    rng = np.random.default_rng(8)
    for k in range(7):
        xs = np.linspace(-0.500, 0.480, 9)
        path = curve(np.column_stack([xs, -0.128 + rng.uniform(-0.016, 0.016, 9), -0.244 + rng.uniform(-0.034, 0.030, 9)]), 40)
        node.add(tube(path, rng.uniform(0.0022, 0.0036), 6), "rubber", (1.4, 1.4, 1.4))
    top = Node("desk-top", (0.0, 0.0002, z), tile=1.0, dots=700).add(flat(w - 0.006, d - 0.006), "desk")
    # The strip sits in a channel under the back edge, so that the wall shows its light and not the strip.
    node.add(rail(1.700, 0.012, 0.018, 0.001, 10).at(0, -0.0340, -0.352), "silver", (0.5, 0.5, 0.5))
    tape = Node("tape", (0.0, -0.0340, z - 0.3625), tile=0.4).add(box(1.680, 0.0080, 0.0030, 0.0008), "tape")
    return [node, top, tape]


def make():
    return [*shell(), *window(), *desk()]
