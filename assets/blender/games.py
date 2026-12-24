"""The games wall: a lit recess with the three favourites, the library below them and things to pick up on the counter."""
from math import cos, pi, sin

import numpy as np

from joinery import books, cabinet, flat, rail
from kit import Node, Shape, bar, box, curve, lathe, paint, quad, rod, rounded, slab, soften, text, tube
from plan import FLOOR, RECESS, ROOM, TABLE, frame

WIDTH, DEPTH = 1.980, 0.400
HALF, LOW, HIGH, DEEP = RECESS
#: The two shelves of the recess: the top of each board.
LIBRARY, FAVOURITES = ROOM["library"]["shelf"], 0.685
BOARD = 0.022
SLOTS, STEP = ROOM["library"]["slots"], ROOM["library"]["step"]


def counter(wall):
    node = Node("counter", parent=wall, tile=0.8)
    bays = cabinet(node, WIDTH, DEPTH, FLOOR, TABLE, [(1, "reeds"), (1.25, "open"), (1, "reeds")])
    top = Node("counter-top", (0, TABLE + 0.0002, DEPTH / 2), parent=wall, tile=1.0, dots=430).add(flat(WIDTH - 0.004, DEPTH - 0.004), "desk")
    console(node, *bays[0])
    return [node, top]


def console(node, x, w, y, h):
    """In the open bay: a console, spare controllers' dock and a row of cases on their side."""
    shelf = y + h * 0.52
    node.add(rail(w, 0.016, DEPTH - 0.050, cuts=8).at(x, shelf, (DEPTH - 0.050) / 2), "walnut")
    z = DEPTH - 0.190
    # Console: two rounded slabs with a gap of light between them
    for k, up in enumerate((0.018, 0.056)):
        node.add(slab(rounded(0.340, 0.245, 0.018, 5), 0.030, 0.005).rot(x=-pi / 2).at(x - 0.040, shelf + up, z), "white" if k else "satin", (0.8, 0.8, 0.82) if k else (1.4, 1.4, 1.5))
    node.add(box(0.300, 0.0050, 0.0030, 0.0010).at(x - 0.040, shelf + 0.052, z + 0.1180), "led", (0.16, 0.30, 1.0))
    node.add(rod(0.0040, 0.0012, 16).rot(x=pi / 2).at(x + 0.100, shelf + 0.072, z + 0.1230), "ink")
    rng = np.random.default_rng(5)
    at = y
    for k in range(6):
        tone = [(0.42, 0.07, 0.05), (0.05, 0.13, 0.32), (0.60, 0.58, 0.54), (0.06, 0.24, 0.17), (0.44, 0.27, 0.06), (0.10, 0.09, 0.12)][k]
        turn = rng.uniform(-0.08, 0.08)
        node.add(box(0.192, 0.0160, 0.136, 0.0016).rot(y=turn).at(x - 0.120, at + 0.0082, z + 0.020), "print", tone)
        node.add(quad(0.070, 0.0070).at(-0.030, 0, 0.0684).rot(y=turn).at(x - 0.120, at + 0.0082, z + 0.020), "print", (0.72, 0.70, 0.66) if sum(tone) < 1 else (0.05, 0.05, 0.06))
        at += 0.0166
    # A lidded box for leads
    node.add(box(0.200, 0.120, 0.190, 0.008).at(x + 0.140, y + 0.061, z + 0.010), "print", (0.115, 0.095, 0.085))
    node.add(box(0.206, 0.026, 0.196, 0.008).at(x + 0.140, y + 0.126, z + 0.010), "print", (0.145, 0.120, 0.105))
    node.add(box(0.044, 0.014, 0.0020, 0.0008).at(x + 0.140, y + 0.070, z + 0.106), "brass")


def recess(wall):
    """The recess itself. Every strip hides behind a lip, so the light is seen on what it falls on."""
    w, h, mid = 2 * HALF, HIGH - LOW, (HIGH + LOW) / 2
    node = Node("bay", parent=wall, tile=0.7)
    t = 0.020
    for side in (-1, 1):
        node.add(bar(t, h, DEEP, 0.001, 20).at(side * (HALF - t / 2), LOW, -DEEP / 2), "walnut", (0.95, 0.95, 0.95))
    node.add(rail(w - 2 * t, t, DEEP, 0.001, 24).at(0, HIGH - t / 2, -DEEP / 2), "walnut", (0.9, 0.9, 0.9))
    sheet = quad(w - 0.02, h)
    lining = Node("bay-lining", (0, mid, 0.004 - DEEP), parent=wall, tile=0.7, dots=300).add(Shape(sheet.v, sheet.f), "walnut", (1.1, 1.05, 1.0))
    floor = Node("bay-floor", (0, LOW + 0.0002, -DEEP / 2), parent=wall, tile=1.0, dots=300).add(flat(w - 2 * t, DEEP), "desk")
    # A slim bronze frame round the opening
    for x in (-HALF, HALF):
        node.add(bar(0.014, h + 0.014, 0.034, 0.002, 16).at(x, LOW, 0.002), "gunmetal", (0.9, 0.75, 0.6))
    node.add(rail(w + 0.014, 0.014, 0.034, 0.002, 24).at(0, HIGH + 0.007, 0.002), "gunmetal", (0.9, 0.75, 0.6))
    strips = Node("bay-light", parent=wall, tile=0.6)
    inner = w - 2 * t - 0.004
    for y in (LIBRARY, FAVOURITES):
        node.add(rail(inner, BOARD, DEEP - 0.034, 0.0014, 26).at(0, y - BOARD / 2, -DEEP / 2 - 0.012), "walnut", (1.05, 1.0, 1.0))
        node.add(rail(inner, 0.034, 0.010, 0.0014, 26).at(0, y - 0.017, -0.0240), "walnut", (1.15, 1.1, 1.05))
        strips.add(box(inner - 0.040, 0.0030, 0.0090, 0.0006).at(0, y - BOARD - 0.0022, -0.0400), "lightbox")
    node.add(rail(inner, 0.040, 0.012, 0.0014, 26).at(0, HIGH - t - 0.020, -0.0200), "walnut", (1.1, 1.05, 1.0))
    strips.add(box(inner - 0.040, 0.0030, 0.0100, 0.0006).at(0, HIGH - t - 0.0024, -0.0380), "lightbox")
    # A second strip grazes the back wall, so the boxes stand in front of light
    node.add(rail(inner, 0.026, 0.008, 0.001, 26).at(0, HIGH - t - 0.013, 0.034 - DEEP), "walnut")
    strips.add(box(inner - 0.040, 0.0030, 0.0080, 0.0006).at(0, HIGH - t - 0.0024, 0.020 - DEEP), "lightbox", (0.7, 0.7, 0.7))
    return [node, lining, floor, strips]


def heroes(wall):
    """Boxed editions of the top three on stone plinths, first place in the middle and highest."""
    nodes = []
    for rank, column in enumerate((0, -1, 1)):
        x, z, lift = column * 0.540, -0.145, (0.078, 0.052, 0.034)[rank]
        stand = Node(f"stand-{rank}", (x, FAVOURITES, z), parent=wall, tile=0.4)
        w = 0.360 if rank == 0 else 0.330
        stand.add(slab(rounded(w, 0.150, 0.003, 3), lift, 0.0014).rot(x=-pi / 2), "satin", (1.9, 1.85, 1.85))
        stand.add(slab(rounded(0.064, 0.0240, 0.0010, 2), 0.0016, 0.0004).at(0, lift / 2, 0.0750), "print", (0.62, 0.40, 0.16))
        stand.add(text(f"{rank + 1}", 0.0165, 0.03).at(0, lift / 2, 0.0767), "ink")
        size = (0.2740, 0.4110, 0.0560) if rank == 0 else (0.2540, 0.3810, 0.0530)
        nodes += [stand, *package(f"hero-{rank}", (x, FAVOURITES + lift, z), size, (0.0, (0.0, 0.17, -0.17)[rank], 0.0), wall)]
    return nodes


def package(name, pivot, size, turn=(0.0, 0.0, 0.0), parent=None):
    """A game box. Front and spine are separate, so the page can print any cover on them."""
    w, h, d = size
    body = Node(name, pivot, turn, parent, tile=0.4)
    body.add(box(w, h, d, 0.0016).at(0, h / 2, 0), "gloss", (2.4, 2.4, 2.6))
    e = 0.0013
    front = Node(f"{name}-front", (0, h / 2, d / 2 + 0.0002), parent=body).add(quad(w - 2 * e, h - 2 * e), "cover")
    spine = Node(f"{name}-spine", (-w / 2 - 0.0002, h / 2, 0), (0.0, -pi / 2, 0.0), body).add(quad(d - 2 * e, h - 2 * e), "cover")
    return [body, front, spine]


def library(wall):
    """The whole library: boxes side by side with the spine to the room, and a steel bookend at each side."""
    nodes = []
    for k in range(SLOTS):
        x = (k - (SLOTS - 1) / 2) * STEP
        nodes += package(f"case-{k}", (x, LIBRARY + 0.0003, -0.142), (0.1900, 0.2850, 0.0600), (0.0, pi / 2, 0.0), wall)
    for k, s in enumerate((-1, 1)):
        end = Node(f"bookend-{k}", (s * SLOTS * STEP / 2, LIBRARY, -0.142), parent=wall, tile=0.4)
        side = soften([(-0.080, 0), (0.080, 0), (0.080, 0.060), (-0.030, 0.170), (-0.080, 0.170)], 0.010, 5)
        end.add(slab(side, 0.0030, 0.0006).rot(y=pi / 2).at(0.0020 if s > 0 else -0.0050, 0, 0), "gunmetal", (0.75, 0.75, 0.82))
        end.add(box(0.070, 0.0022, 0.120, 0.0006).at(s * 0.036, 0.0012, 0), "gunmetal", (0.75, 0.75, 0.82))
        end.add(rod(0.0110, 0.0040, 28, 0.0008).rot(z=-s * pi / 2).at(s * 0.0050, 0.040, 0.040), "brass")
        nodes.append(end)
    keepsakes = Node("keepsakes", parent=wall, tile=0.4)
    cabinet_toy(keepsakes, -0.690, 1.72)
    trophy(keepsakes, 0.690, 1.75)
    crystals(keepsakes, 0.500)
    cartridges(keepsakes, -0.485)
    return [*nodes, keepsakes]


def cabinet_toy(node, x, size):
    """A tiny arcade cabinet."""
    put = lambda shape: shape.scale(size).rot(y=0.16).at(x, LIBRARY, -0.150)
    side = [(-0.034, 0), (0.030, 0), (0.030, 0.052), (0.040, 0.060), (0.012, 0.074), (0.004, 0.112), (0.018, 0.122), (0.014, 0.136), (-0.034, 0.136)]
    for s in (-1, 1):
        node.add(put(slab(side, 0.0040, 0.0006).at(z=-0.0020).rot(y=-pi / 2).at(s * 0.0330, 0, 0)), "orange", (0.55, 0.55, 0.55))
    node.add(put(box(0.062, 0.134, 0.034, 0.0010).at(0, 0.067, -0.016)), "satin", (1.6, 1.6, 1.7))
    node.add(put(box(0.062, 0.052, 0.030, 0.0010).at(0, 0.026, 0.014)), "satin", (1.3, 1.3, 1.4))
    node.add(put(box(0.062, 0.004, 0.030, 0.0008).rot(x=0.46).at(0, 0.064, 0.024)), "satin", (2.0, 2.0, 2.1))
    node.add(put(quad(0.046, 0.034).rot(x=-0.20).at(0, 0.093, 0.0115)), "keyglow", (0.30, 0.55, 0.50))
    node.add(put(quad(0.054, 0.0100).rot(x=0.30).at(0, 0.129, 0.0160)), "shade", (0.30, 0.22, 0.12))
    node.add(put(rod(0.0012, 0.008, 8).at(-0.014, 0.066, 0.026)), "steel")
    node.add(put(lathe([(0, -0.0034), (0.0034, 0), (0, 0.0034)], 12).at(-0.014, 0.0765, 0.026)), "orange")
    for k in range(3):
        node.add(put(rod(0.0024, 0.0020, 12).at(0.004 + 0.008 * k, 0.0665, 0.026)), "white")


def trophy(node, x, size):
    """Three brass cubes, stacked on a black base."""
    put = lambda shape: shape.scale(size).at(x, LIBRARY, -0.150)
    node.add(put(box(0.064, 0.020, 0.064, 0.0016).at(0, 0.010, 0)), "satin", (1.7, 1.7, 1.8))
    for width, high, turn in ((0.040, 0.040, 0.30), (0.030, 0.075, 0.85), (0.020, 0.100, 0.10)):
        node.add(put(box(width, width, width, 0.0014).rot(y=turn).at(0, high, 0)), "brass")


def crystals(node, x):
    """Three cut stones in a dish, the kind that a good chest has in it."""
    node.add(lathe([(0.040, 0), (0.058, 0.004), (0.074, 0.018), (0.072, 0.019), (0.056, 0.008), (0, 0.006)], 48).at(x, LIBRARY, -0.140), "brass", (0.8, 0.8, 0.8))
    for dx, dz, tall, turn, lean, tone in ((-0.026, 0.004, 0.086, 0.2, 0.22, (0.05, 0.42, 0.34)), (0.022, -0.012, 0.104, 0.9, -0.14, (0.34, 0.10, 0.62)), (0.012, 0.028, 0.062, 0.5, 0.05, (0.60, 0.30, 0.04))):
        gem = lathe([(0, 0), (tall * 0.19, tall * 0.24), (tall * 0.19, tall * 0.70), (0, tall)], 6)
        # Every facet gets corners of its own, so that it stays flat
        sizes = np.cumsum([0, *map(len, gem.f)])
        gem = Shape(gem.v[np.concatenate(gem.f)], [tuple(range(i, j)) for i, j in zip(sizes, sizes[1:])])
        node.add(gem.rot(y=turn).rot(z=lean).at(x + dx, LIBRARY + 0.008, -0.140 + dz), "mint", tuple(c * 2.2 for c in tone))


def cartridges(node, x):
    """Old cartridges with blank labels, two flat and one leaning on them."""
    def one(shape, tone, label):
        node.add(shape(slab(soften([(-0.055, 0), (0.055, 0), (0.055, 0.064), (0.048, 0.072), (-0.048, 0.072), (-0.055, 0.064)], 0.003, 3), 0.0170, 0.0014)), "print", tone)
        node.add(shape(slab(rounded(0.078, 0.044, 0.003, 3), 0.0004).at(0, 0.040, 0.0168)), "print", label)
        for k in range(4):
            node.add(shape(box(0.092, 0.0012, 0.0006, 0.0002).at(0, 0.006 + 0.0032 * k, 0.0171)), "ink")
    for k, (turn, tone, label) in enumerate(((0.12, (0.17, 0.17, 0.18), (0.62, 0.20, 0.10)), (-0.10, (0.36, 0.35, 0.34), (0.10, 0.30, 0.42)))):
        one(lambda shape: shape.at(0, -0.036, 0).rot(x=-pi / 2).rot(y=turn).at(x, LIBRARY + 0.0172 * k, -0.150), tone, label)
    one(lambda shape: shape.rot(x=-0.42).rot(y=0.24).at(x + 0.012, LIBRARY + 0.0350, -0.130), (0.26, 0.05, 0.05), (0.74, 0.68, 0.56))


def mushroom(node, x, z):
    """A small glass lamp, lit from inside."""
    y = LOW
    dome = lathe([(0.100, 0.150), *((0.104 * cos(a), 0.158 + 0.085 * sin(a)) for a in np.linspace(0, pi / 2, 12))], 64)
    stem = lathe([(0.060, 0.000), (0.064, 0.005), (0.056, 0.020), (0.034, 0.080), (0.031, 0.150)], 40)
    node.add(dome.at(x, y, z), "shade", paint(dome, lambda p: np.outer(0.34 - 0.20 * np.clip((p[:, 1] - 0.150) / 0.095, 0, 1), [1.0, 0.86, 0.68])))
    node.add(stem.at(x, y, z), "shade", paint(stem, lambda p: np.outer(0.05 + 0.20 * np.clip(p[:, 1] / 0.150, 0, 1) ** 2, [1.0, 0.84, 0.64])))
    node.add(lathe([(0, 0.151), (0.099, 0.151)], 40).rot(x=pi).at(x, y + 0.302, z), "shade", (0.40, 0.33, 0.25))


def arcade(node, x, z, turn):
    """An arcade stick: a wedge with a ball top and eight buttons."""
    put = lambda shape: shape.rot(y=turn).at(x, LOW, z)
    wedge = soften([(-0.105, 0.004), (0.105, 0.004), (0.105, 0.040), (-0.105, 0.064)], [0.004, 0.004, 0.006, 0.006], 4)
    node.add(put(slab(wedge, 0.330, 0.004).rot(y=-pi / 2).at(0.165, 0, 0)), "satin", (1.5, 1.5, 1.6))
    tilt = np.arctan2(0.024, 0.210)
    top = lambda shape: put(shape.rot(x=tilt).at(0, 0.0524, 0))
    node.add(top(slab(rounded(0.316, 0.196, 0.006, 4), 0.0020, 0.0006).rot(x=-pi / 2)), "gunmetal", (0.6, 0.6, 0.65))
    node.add(top(lathe([(0.0170, 0.002), (0.0165, 0.0040), (0, 0.0044)], 32).at(-0.095, 0, 0)), "satin")
    node.add(top(rod(0.0045, 0.040, 16).at(-0.095, 0.002, 0)), "steel")
    node.add(top(lathe([(0, 0.032), (0.0105, 0.036), (0.0170, 0.047), (0.0172, 0.053), (0.0130, 0.062), (0.0060, 0.0665), (0, 0.0672)], 32).at(-0.095, 0, 0)), "orange", (0.75, 0.30, 0.4))
    for k in range(8):
        cx, cz = -0.018 + (k % 4) * 0.0365, (0.020 if k > 3 else -0.020) + (0.012, -0.006, -0.006, 0.004)[k % 4]
        node.add(top(lathe([(0.0150, 0.0018), (0.0150, 0.0044), (0.0138, 0.0052), (0.0126, 0.0044)], 32).at(cx, 0, cz)), "white", (0.7, 0.7, 0.72))
        node.add(top(lathe([(0.0122, 0.0024), (0.0120, 0.0066), (0.0104, 0.0076), (0, 0.0070)], 32).at(cx, 0, cz)), "white", (1.0, 0.98, 0.94))
    for k in range(3):
        node.add(top(rod(0.0040, 0.0034, 18, 0.0006).at(0.100 + k * 0.014, 0.0014, -0.080)), "rubber")


def handheld(node, x, z, turn):
    """A handheld console on a folded steel stand."""
    lean = 0.34
    put = lambda shape: shape.rot(x=-lean).rot(y=turn).at(x, LOW + 0.026, z)
    w, h = 0.282, 0.112
    node.add(put(slab(rounded(w, h, 0.040, 8), 0.0200, 0.0070).at(0, h / 2, -0.010)), "satin", (1.5, 1.5, 1.6))
    node.add(put(slab(rounded(0.172, h - 0.012, 0.004, 3), 0.0008, 0.0002).at(0, h / 2, 0.0098)), "gloss")
    screen = put(quad(0.158, 0.0890).at(0, h / 2, 0.0110))
    # A tiny side-scroller, paused
    node.add(screen, "led", (0.020, 0.030, 0.085))
    for rx, ry, rw, rh, tone in [(-0.020, -0.036, 0.118, 0.012, (0.02, 0.10, 0.07)), (0.052, -0.030, 0.050, 0.024, (0.02, 0.10, 0.07)), (-0.052, -0.012, 0.028, 0.006, (0.20, 0.10, 0.03)),
                                 (0.004, 0.002, 0.030, 0.006, (0.20, 0.10, 0.03)), (-0.030, -0.025, 0.007, 0.011, (0.40, 0.12, 0.05)), (0.046, 0.026, 0.017, 0.017, (0.42, 0.34, 0.16))]:
        node.add(put(quad(rw, rh).at(rx, h / 2 + ry, 0.0113)), "led", tone)
    for s in (-1, 1):
        stick = lambda shape: put(shape.rot(x=pi / 2).at(s * 0.1130, h / 2 + 0.020, 0.0100))
        node.add(stick(lathe([(0.0120, 0), (0.0116, 0.0014), (0.0070, 0.0016), (0.0050, 0.0050), (0.0088, 0.0066), (0.0090, 0.0084), (0, 0.0078)], 32)), "rubber")
        for k in range(4):
            a = k * pi / 2
            node.add(put(rod(0.0040, 0.0024, 18, 0.0005).rot(x=pi / 2).at(s * 0.1130 + 0.0095 * cos(a), h / 2 - 0.018 + 0.0095 * sin(a), 0.0098)), "gunmetal" if s < 0 else "white", (1, 1, 1))
    for s in (-1, 1):
        fold = np.array([(0.040, 0.000), (0.062, 0.000), (0.066, 0.026), (0.062, 0.027), (0.058, 0.004), (-0.050, 0.004), (0.004, 0.092), (0.000, 0.094), (-0.058, 0.0)])
        node.add(slab(fold, 0.016, 0.0004).rot(y=-pi / 2).at(s * 0.070 + 0.008, 0, -0.018).rot(y=turn).at(x, LOW, z), "gunmetal")


def trailing(node, x, y, z):
    """Pothos in a stoneware pot. Its longest stems hang over the edge of the counter."""
    node.add(lathe([(0.046, 0), (0.050, 0.004), (0.062, 0.088), (0.060, 0.092), (0.054, 0.090), (0.052, 0.078), (0, 0.078)], 40).at(x, y, z), "print", (0.40, 0.375, 0.335))
    rng = np.random.default_rng(21)
    for k in range(11):
        a = rng.uniform(-1.3, 1.5)
        out, fall = rng.uniform(0.070, 0.115), rng.uniform(0.0, 0.10) if k < 7 else rng.uniform(0.16, 0.34)
        way = np.array([sin(a), 0, cos(a)])
        base = np.array([x, y, z])
        path = curve([base + [0, 0.076, 0] + way * 0.018, base + [0, 0.125, 0] + way * out * 0.55, base + [0, 0.085, 0] + way * out * 1.02, base + [0, 0.070 - fall, 0] + way * (out * 1.12 + 0.02)], 22)
        # Stems rest on the counter until they pass its edge
        inside = path[:, 2] < DEPTH + 0.008
        path[inside, 1] = np.maximum(path[inside, 1], TABLE + 0.006)
        node.add(tube(path, 0.0014, 5), "print", (0.10, 0.17, 0.05))
        for i in range(3, 22, 3):
            size = rng.uniform(0.030, 0.046)
            blade = soften([(0, 0), (0.34, 0.22), (0.30, 0.62), (0, 1.05), (-0.30, 0.62), (-0.34, 0.22)], 0.10, 3) * size
            fold = np.abs(blade[:, 0]) * 0.35
            v = np.vstack([np.column_stack([blade[:, 0], fold, blade[:, 1]]), [[0, 0.0, 0.5 * size]]])
            n = len(blade)
            f = [(n, j, (j + 1) % n) for j in range(n)]
            leaf = Shape(v, f + [face[::-1] for face in f]).rot(x=rng.uniform(0.1, 1.1)).rot(y=a + rng.uniform(-1.2, 1.2)).at(*(path[i] + [0, 0.004, 0]))
            tone = np.array([0.055, 0.150, 0.040]) * rng.uniform(0.7, 1.6)
            node.add(leaf, "leaf", tuple(tone / 0.10))


def things(wall):
    """The counter is for hands: a lamp to read the back of a box by, books, a handheld and an arcade stick."""
    node = Node("things", parent=wall, tile=0.4)
    mushroom(node, -0.690, 0.000)
    high = books(node, -0.330, LOW + 0.0004, 0.030, 3, 4)
    # A die on the books
    die = lambda shape: shape.rot(y=0.5).at(-0.300, high, 0.030)
    node.add(die(box(0.034, 0.034, 0.034, 0.004).at(0, 0.017, 0)), "orange", (0.55, 0.32, 0.4))
    for px, py in ((-0.009, 0.026), (0.009, 0.008), (0, 0.017)):
        node.add(die(rod(0.0030, 0.0004, 14).rot(x=pi / 2).at(px, py, 0.0170)), "white")
    arcade(node, 0.080, 0.150, 0.10)
    handheld(node, 0.470, 0.060, -0.10)
    trailing(node, 0.800, TABLE, 0.180)
    return node


def make():
    wall = frame("games", "games")
    return [wall, *counter(wall), *recess(wall), *heroes(wall), *library(wall), things(wall)]
