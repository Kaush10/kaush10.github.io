"""The games wall: three lit niches for the favourites over a drawer that holds the whole library."""
from math import pi

from kit import Node, Shape, bar, box, quad, rounded, slab, text

X, BOTTOM, WALL = 1.640, 0.080, -0.460
W, H, D = 1.140, 0.960, 0.250
SHELF = 0.330
EDGE = 0.018
NICHE = (W - 4 * EDGE) / 3
SLOTS = 8


def bay():
    node = Node("bay", (X, BOTTOM, WALL), tile=0.6)
    for x in (-W / 2 + EDGE / 2, W / 2 - EDGE / 2):
        node.add(bar(EDGE, H, D, 0.0012, 12).at(x, 0, D / 2), "satin")
    for k in (-0.5, 0.5):
        node.add(bar(EDGE, H - SHELF - EDGE, D - 0.004, 0.0012, 8).at(k * (NICHE + EDGE), SHELF + EDGE, D / 2 - 0.002), "satin")
    long = lambda y, deep=D: bar(EDGE, W - 2 * EDGE, deep, 0.0012, 18).rot(z=pi / 2).at(W / 2 - EDGE, y + EDGE / 2, deep / 2)
    for y in (0.0, SHELF, H - EDGE):
        node.add(long(y), "satin")
    # The back of the case catches most of the light, so it gets real lightmap dots
    sheet = quad(W - 0.02, H - 0.02)
    lining = Node("bay-lining", (X, BOTTOM + H / 2, WALL + 0.004), tile=0.6, dots=420).add(Shape(sheet.v, sheet.f), "walnut")
    strips = Node("bay-light", (X, BOTTOM, WALL), tile=0.6)
    for k in range(3):
        x = (k - 1) * (NICHE + EDGE)
        strips.add(box(NICHE - 0.030, 0.0040, 0.0090, 0.0010).at(x, H - EDGE - 0.0022, 0.0200), "lightbox")
        strips.add(box(NICHE - 0.030, 0.0030, 0.0060, 0.0008).at(x, H - EDGE - 0.0016, D - 0.0250), "lightbox", (0.6, 0.6, 0.6))
    strips.add(box(W - 0.080, 0.0040, 0.0090, 0.0010).at(0, SHELF - 0.0022, D - 0.0250), "lightbox")
    # A soft line behind the case lifts it off the wall
    halo = Node("bay-halo", (X, BOTTOM, WALL), tile=0.6)
    halo.add(box(W - 0.060, 0.0060, 0.0040, 0.0010).at(0, -0.0032, 0.030), "lightbox")
    halo.add(box(W - 0.060, 0.0060, 0.0040, 0.0010).at(0, H + 0.0032, 0.030), "lightbox")
    return [node, lining, strips, halo]


def heroes():
    """Boxed editions of the top three, first place in the middle."""
    nodes = []
    for rank, column in enumerate((0, -1, 1)):
        x = X + column * (NICHE + EDGE)
        y, lift = BOTTOM + SHELF + EDGE, 0.050 if rank == 0 else 0.026
        stand = Node(f"stand-{rank}", (x, y, WALL + 0.128), tile=0.4)
        stand.add(slab(rounded(0.250, 0.130, 0.004, 3), lift, 0.0012).rot(x=-pi / 2), "satin", (1.4, 1.4, 1.5))
        stand.add(box(0.2300, 0.0012, 0.0012, 0.0002).at(0, lift - 0.0050, 0.0652), "brass")
        stand.add(text(str(rank + 1), 0.0135, 0.02).at(0, (lift - 0.005) / 2 - 0.0005, 0.0652), "print", (1.6, 1.6, 1.6))
        size = (0.2050, 0.2900, 0.0480) if rank == 0 else (0.1900, 0.2690, 0.0440)
        nodes += [stand, *package(f"hero-{rank}", (x, y + lift, WALL + 0.128), size, (0.0, (0.0, 0.16, -0.16)[rank], 0.0))]
    return nodes


def package(name, pivot, size, turn=(0.0, 0.0, 0.0), parent=None, tray=0.0):
    """A game box. Front and spine are separate, so the page can print any cover on them."""
    w, h, d = size
    body = Node(name, pivot, turn, parent, tile=0.4)
    body.add(box(w, h, d, 0.0010 if tray else 0.0016).at(0, h / 2, 0), "gloss", (2.4, 2.4, 2.6))
    e = 0.0010 if tray else 0.0014
    front = Node(f"{name}-front", (0, h / 2, d / 2 + 0.0002), parent=body).add(quad(w - 2 * e, h - 2 * e), "cover")
    spine = Node(f"{name}-spine", (-w / 2 - 0.0002, h / 2, 0), (0.0, -pi / 2, 0.0), body).add(quad(d - 2 * e, h - 2 * e), "cover")
    return [body, front, spine]


def library():
    """The drawer. Cases stand on the slant so that both the cover and the spine can be read."""
    tray = Node("tray", (X, BOTTOM + EDGE, WALL + D / 2), tile=0.4)
    w = W - 2 * EDGE - 0.008
    tray.add(box(w, 0.0120, D - 0.030, 0.0010).at(0, 0.0080, 0.004), "satin", (1.3, 1.3, 1.4))
    tray.add(bar(0.0340, w, 0.0120, 0.0012, 14).rot(z=pi / 2).at(w / 2, 0.0190, D / 2 - 0.0070), "walnut")
    tray.add(box(0.1400, 0.0050, 0.0100, 0.0012).at(0, 0.0330, D / 2 + 0.0020), "brass")
    tray.add(text("LIBRARY", 0.0075, 0.015, "LEFT", 1.3).at(-w / 2 + 0.018, 0.0180, D / 2 - 0.0007), "print", (1.6, 1.6, 1.6))
    nodes = [tray]
    for k in range(SLOTS):
        x = (k - (SLOTS - 1) / 2) * 0.1270
        nodes += package(f"case-{k}", (x, 0.0142, 0.000), (0.1350, 0.1900, 0.0160), (0.0, 0.62, 0.0), tray, tray=1)
        tray.add(box(0.1300, 0.0050, 0.0210, 0.0008).rot(y=0.62).at(x, 0.0150, 0.0), "satin", (0.8, 0.8, 0.8))
    return nodes


def make():
    return [*bay(), *heroes(), *library()]
