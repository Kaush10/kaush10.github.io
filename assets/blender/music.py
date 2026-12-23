"""The listening table: a turntable, a top-loading CD player and a two-tier rack of jewel cases."""
from math import pi, tau

import numpy as np

from kit import Node, box, circle, curve, join, lathe, quad, ring, rod, rounded, slab, soften, text, tube

TOP = -0.060
#: From the platter's centre to the tonearm's pivot. The page swings the arm with the same numbers.
PIVOT = (0.1830, -0.1080)
ARM = 0.2300


def turntable():
    node = Node("deck", (-1.945, TOP, -0.215), (0.0, 0.05, 0.0), tile=0.5)
    node.add(slab(rounded(0.440, 0.350, 0.012, 6), 0.046, 0.0022).rot(x=-pi / 2).at(0, 0.014, 0), "satin")
    node.add(slab(rounded(0.4408, 0.3508, 0.0124, 6), 0.010, 0.0005).rot(x=-pi / 2).at(0, 0.0195, 0), "walnut")
    for x in (-0.180, 0.180):
        for z in (-0.135, 0.135):
            node.add(lathe([(0.0190, 0), (0.0205, 0.0020), (0.0205, 0.0120), (0.0175, 0.0145), (0, 0.0145)], 32).at(x, 0, z), "gunmetal")
    top, cx = 0.060, -0.045
    node.add(ring(0.1545, 0.0010, 96, 6).rot(x=pi / 2).at(cx, top, 0), "gunmetal")
    # Tonearm base, rest and controls
    px, pz = cx + PIVOT[0], PIVOT[1]
    node.add(lathe([(0.0310, 0), (0.0310, 0.0050), (0.0295, 0.0065), (0.0170, 0.0065), (0.0165, 0.0260), (0.0150, 0.0275), (0, 0.0275)], 48).at(px, top, pz), "steel", (0.75, 0.75, 0.78))
    node.add(rod(0.0034, 0.0300, 16, 0.0005).at(px + 0.0165, top, pz + 0.105), "gunmetal")
    node.add(box(0.0110, 0.0030, 0.0060, 0.0008).at(px + 0.0125, top + 0.0302, pz + 0.105), "gunmetal")
    node.add(rod(0.0135, 0.0060, 40, 0.0010).at(0.182, top, 0.135), "steel", (0.8, 0.8, 0.84))
    for k, x in enumerate((0.118, 0.140)):
        node.add(slab(rounded(0.0165, 0.0095, 0.0016, 4), 0.0032, 0.0008).rot(x=-pi / 2).at(x, top, 0.146), "steel", (0.7, 0.7, 0.74))
    node.add(text("33", 0.0032, 0.01).rot(x=-pi / 2).at(0.118, top + 0.0003, 0.1355), "print", (0.5, 0.5, 0.5))
    node.add(text("45", 0.0032, 0.01).rot(x=-pi / 2).at(0.140, top + 0.0003, 0.1355), "print", (0.5, 0.5, 0.5))
    lamp = Node("deck-lamp", (0.182, top + 0.0066, 0.135), parent=node).add(lathe([(0.0030, 0), (0.0026, 0.0010), (0, 0.0013)], 24), "signal")

    platter = Node("platter", (cx, top, 0.0), parent=node, tile=0.3)
    platter.add(lathe([(0.1480, 0.0030), (0.1525, 0.0045), (0.1530, 0.0150), (0.1515, 0.0172), (0, 0.0172)], 128), "steel", (0.80, 0.80, 0.84))
    for row, count in enumerate((150, 166)):
        a = np.arange(count) * tau / count
        dots = [box(0.0022, 0.0022, 0.0010, 0.0002).at(0, 0.0078 + row * 0.0042, 0.1528).rot(y=k) for k in a]
        platter.add(join(*dots), "steel", (1.25, 1.25, 1.3))
    platter.add(rod(0.1495, 0.0022, 96, 0.0005).at(0, 0.0172, 0), "rubber")
    platter.add(rod(0.0035, 0.0140, 16, 0.0010).at(0, 0.0190, 0), "steel")
    record = Node("record", (0, 0.0194, 0), parent=platter, tile=0.3)
    grooves = [(0.1505, 0.0002), (0.1508, 0.0010), (0.1500, 0.0020), (0.1465, 0.0019)]
    for edge in (0.1230, 0.1010, 0.0835, 0.0640):
        grooves += [(edge + 0.0008, 0.00190), (edge + 0.0004, 0.00172), (edge - 0.0004, 0.00172), (edge - 0.0008, 0.00190)]
    record.add(lathe([*grooves, (0.0520, 0.0019), (0.0510, 0.0021), (0, 0.0021)], 128), "vinyl")
    label = circle(0.0500, 64)
    disc = slab(label, 0.0001, back=False).rot(x=-pi / 2)
    corners = disc.v[np.concatenate([np.array(face) for face in disc.f])]
    disc.uv = np.stack([0.5 + corners[:, 0] / 0.100, 0.5 - corners[:, 2] / 0.100], 1)
    cover = Node("label", (0, 0.0022, 0), parent=record).add(disc, "cover")

    arm = Node("arm", (px, top + 0.0345, pz), parent=node, tile=0.3)
    arm.add(rod(0.0130, 0.0150, 36, 0.0015).at(0, -0.0070, 0), "gunmetal")
    arm.add(box(0.0300, 0.0110, 0.0100, 0.0015), "gunmetal")
    bend = curve([(0, 0, 0.008), (0, 0, 0.060), (0.0115, 0, 0.115), (0.0065, -0.0010, 0.165), (0, -0.0020, 0.190)], 40)
    arm.add(tube(bend, 0.0042, 14), "steel")
    arm.add(rod(0.0050, 0.0420, 20, 0.0005).rot(x=-pi / 2).at(0, 0, -0.006), "steel")
    arm.add(lathe([(0.0150, 0), (0.0165, 0.0020), (0.0165, 0.0220), (0.0150, 0.0240), (0, 0.0240)], 40).rot(x=-pi / 2).at(0, -0.0010, -0.024), "gunmetal")
    shell = np.array([(-0.0062, 0), (0.0062, 0), (0.0090, 0.012), (0.0090, 0.042), (-0.0090, 0.042), (-0.0090, 0.012)])
    arm.add(slab(soften(shell, 0.002, 3), 0.0022, 0.0005).rot(x=pi / 2).at(0, 0.0010, 0.188), "satin")
    arm.add(box(0.0150, 0.0100, 0.0220, 0.0012).at(0, -0.0065, 0.2170), "orange", (0.75, 0.55, 0.55))
    arm.add(box(0.0022, 0.0040, 0.0022, 0.0003).at(0, -0.0125, ARM - 0.0040), "steel")
    lift = tube(curve([(0.0085, 0.0005, 0.224), (0.0150, 0.0010, 0.226), (0.0200, 0.0040, 0.231)], 10), 0.0009, 6)
    arm.add(lift, "steel")
    jacket = Node("sleeve", (-1.985, TOP, -0.4080), (-0.055, 0.0, 0.0), tile=0.5)
    jacket.add(box(0.3150, 0.3150, 0.0035, 0.0008).at(0, 0.1575, 0), "print", (0.35, 0.35, 0.35))
    front = Node("sleeve-art", (0, 0.1575, 0.0019), parent=jacket).add(quad(0.3130, 0.3130), "cover")
    return [node, lamp, platter, record, cover, arm, jacket, front]


def player():
    """A top loader. The disc turns under a round window; the display is on the front."""
    node = Node("player", (-1.330, TOP, -0.120), (0.0, -0.05, 0.0), tile=0.3)
    w, d, h = 0.2600, 0.2100, 0.0600
    cx, cz, r = -0.045, -0.006, 0.0660
    well = circle(r + 0.0012, 72, cx, -cz)[::-1]
    node.add(slab(rounded(w, d, 0.0100, 6), 0.0220, 0.0018, [well]).rot(x=-pi / 2).at(0, 0.008 + h - 0.0220, 0), "satin", (1.15, 1.15, 1.25))
    node.add(slab(rounded(w, d, 0.0100, 6), h - 0.0220, 0.0010).rot(x=-pi / 2).at(0, 0.008, 0), "satin", (1.15, 1.15, 1.25))
    node.add(slab(rounded(w + 0.0006, d + 0.0006, 0.0103, 6), 0.0014, 0.0004).rot(x=-pi / 2).at(0, 0.008 + 0.0180, 0), "brass")
    for x in (-0.105, 0.105):
        for z in (-0.080, 0.080):
            node.add(rod(0.0105, 0.0082, 28, 0.0010).at(x, 0, z), "gunmetal")
    top = 0.008 + h
    node.add(lathe([(r + 0.0040, 0.0), (r + 0.0034, 0.0016), (r + 0.0012, 0.0016), (r + 0.0010, -0.004)], 80).at(cx, top, cz), "steel", (0.8, 0.8, 0.84))
    node.add(rod(r, 0.0004, 64).at(cx, top - 0.0218, cz), "matte")
    node.add(lathe([(0.0130, 0), (0.0120, 0.0090), (0.0075, 0.0110), (0, 0.0110)], 32).at(cx, top - 0.0215, cz), "satin")
    node.add(lathe([(0.0225, 0), (0.0225, 0.0110), (0.0212, 0.0125), (0, 0.0125)], 56).at(0.082, top, -0.0400), "steel", (0.85, 0.85, 0.9))
    node.add(box(0.0012, 0.0004, 0.0090, 0.0001).at(0.082, top + 0.0127, -0.0530), "ink")
    for k in range(4):
        node.add(lathe([(0.0062, 0), (0.0062, 0.0022), (0.0054, 0.0030), (0, 0.0028)], 28).at(0.0665 + (k % 2) * 0.031, top, 0.022 + (k // 2) * 0.030), "gunmetal")
    icons = [[(-0.0014, -0.0018), (0.0020, 0), (-0.0014, 0.0018)], [(-0.0016, -0.0016), (0.0016, -0.0016), (0.0016, 0.0016), (-0.0016, 0.0016)],
             [(0.0014, -0.0018), (0.0014, 0.0018), (-0.0020, 0)], [(-0.0014, -0.0018), (0.0020, 0), (-0.0014, 0.0018)]]
    for k, icon in enumerate(icons):
        node.add(slab(np.array(icon), 0.0001, back=False).rot(x=-pi / 2).at(0.0665 + (k % 2) * 0.031, top + 0.0030, 0.022 + (k // 2) * 0.030), "print")
    node.add(slab(rounded(0.1300, 0.0300, 0.0020, 3), 0.0010, 0.0003).at(-0.0400, 0.0475, d / 2 - 0.0002), "gloss")
    oled = Node("oled", (-0.0400, 0.0475, d / 2 + 0.0010), parent=node).add(quad(0.1240, 0.0248), "screen")
    lamp = Node("player-lamp", (0.0950, 0.0475, d / 2 + 0.0002), parent=node).add(lathe([(0.0020, 0), (0.0016, 0.0008), (0, 0.0010)], 20).rot(x=pi / 2), "signal")
    disc = Node("disc", (cx, top - 0.0098, cz), parent=node, tile=0.2)
    disc.add(slab(circle(0.0600, 96), 0.0012, 0.0002, [circle(0.0075, 32)[::-1]]).rot(x=-pi / 2), "prism")
    art = slab(circle(0.0575, 96), 0.0001, 0, [circle(0.0190, 48)[::-1]], back=False).rot(x=-pi / 2)
    corners = art.v[np.concatenate([np.array(face) for face in art.f])]
    art.uv = np.stack([0.5 + corners[:, 0] / 0.115, 0.5 - corners[:, 2] / 0.115], 1)
    print_ = Node("disc-art", (0, 0.0013, 0), parent=disc).add(art, "cover")
    lid = Node("lid", (cx, top + 0.0010, cz - r), parent=node, tile=0.2)
    lid.add(slab(circle(r, 72), 0.0022, 0.0006).rot(x=-pi / 2).at(0, 0, r), "clear")
    lid.add(ring(r - 0.0010, 0.0010, 80, 6).rot(x=pi / 2).at(0, 0.0014, r), "steel")
    lid.add(box(0.0200, 0.0030, 0.0040, 0.0008).at(0, 0.0014, 2 * r - 0.0010), "steel")
    return [node, oled, lamp, disc, print_, lid]


def rack():
    """Eight jewel cases on two ledges. The page fills them in order and pulls one out at a time."""
    node = Node("rack", (-1.335, TOP, -0.340), tile=0.5)
    w, rise = 0.640, 0.1500
    lean = -0.20
    for x in (-w / 2, w / 2):
        side = soften([(-0.050, 0), (0.060, 0), (0.060, 0.012), (-0.014, 0.310), (-0.050, 0.310)], [0.002, 0.002, 0.004, 0.010, 0.004], 3)
        node.add(slab(side, 0.0120, 0.0010).rot(y=-pi / 2).at(x + 0.006, 0, 0), "walnut")
    cases = []
    for tier in range(2):
        y, z = 0.0140 + tier * rise, 0.0370 - tier * 0.0400
        node.add(box(w - 0.0125, 0.0050, 0.0340, 0.0008).at(0, y, z), "gunmetal")
        node.add(box(w - 0.0125, 0.0120, 0.0024, 0.0006).at(0, y + 0.0050, z + 0.0170), "gunmetal")
        node.add(rod(0.0030, w - 0.0120, 14).rot(z=pi / 2).at(w / 2 - 0.006, y + 0.0900, z - 0.0330), "gunmetal")
        for k in range(4):
            case = Node(f"cd-{tier * 4 + k}", (-0.2310 + k * 0.1540, y + 0.0028, z + 0.0040), (lean, 0.0, 0.0), node, tile=0.2)
            case.add(box(0.1420, 0.1250, 0.0098, 0.0009).at(0, 0.0625, 0), "gloss", (2.2, 2.2, 2.5))
            ribs = [box(0.0011, 0.1180, 0.0006, 0.0002).at(-0.0692 + i * 0.0021, 0.0625, 0.0050) for i in range(5)]
            case.add(join(*ribs), "gloss", (3.5, 3.5, 4.0))
            art = Node(f"cd-art-{tier * 4 + k}", (0.0060, 0.0625, 0.00505), parent=case).add(quad(0.1240, 0.1210), "cover")
            cases += [case, art]
    return [node, *cases]


def make():
    return [*turntable(), *player(), *rack()]
