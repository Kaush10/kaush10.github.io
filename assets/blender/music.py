"""The music wall: records below, a turntable, an amplifier and a CD player between two speakers, and sleeves on the slats."""
from math import cos, pi, sin, tau

import numpy as np

from joinery import CLOTH, cabinet, flat, rail, records
from kit import Node, bar, block, box, circle, curve, join, lathe, quad, ring, rod, rounded, slab, soften, text, tube
from plan import FLOOR, ROOM, SOFFIT, TABLE, frame

WIDTH, DEPTH = 1.960, 0.450
TOP = TABLE + 0.0002
#: From the platter's centre to the tonearm's pivot. The page swings the arm with the same numbers.
PIVOT, ARM = ROOM["turntable"]["pivot"], ROOM["turntable"]["arm"]
#: The shelf for sleeves and the rack for discs hang at this height.
LEDGE = 0.380


def credenza(wall):
    node = Node("credenza", parent=wall, tile=0.8)
    for x, w, y, _ in cabinet(node, WIDTH, DEPTH, FLOOR, TABLE, [(1, "open"), (1, "open"), (0.62, "reeds"), (1, "open")]):
        records(node, x - w / 2 + 0.003, x + w / 2 - 0.003, y, DEPTH - 0.040, int(x * 100) + 200)
    return [node, Node("credenza-top", (0, TOP, DEPTH / 2), parent=wall, tile=1.0, dots=430).add(flat(WIDTH - 0.004, DEPTH - 0.004), "desk")]


def slats(wall):
    """Walnut battens from the cabinet to the ceiling, washed by a long picture light."""
    node = Node("slats", (0, TABLE, 0), parent=wall, tile=0.8)
    w, h, pitch = WIDTH, SOFFIT - TABLE, 0.0420
    node.add(rail(w, h, 0.0060, 0.001, 20).at(0, h / 2, 0.0036), "ink", (1.5, 1.4, 1.4))
    count = int(w / pitch)
    for k in range(count):
        tone = 0.86 + 0.24 * ((k * 104729) % 17) / 17
        node.add(bar(0.0270, h, 0.0200, 0.0016, 20).at((k - (count - 1) / 2) * pitch, 0, 0.0160), "walnut", (tone,) * 3)
    light = Node("sconce", (-0.030, 1.120, 0.026), parent=wall, tile=0.4)
    light.add(rail(1.300, 0.0220, 0.0220, 0.004, 24).at(0, 0, 0.1500), "brass")
    for x in (-0.420, 0.420):
        light.add(tube(curve([(x, -0.030, 0.0), (x, 0.012, 0.050), (x, 0.022, 0.110), (x, 0.006, 0.150)], 14), 0.0048, 10), "brass")
        light.add(rod(0.0240, 0.0080, 36, 0.0012).rot(x=pi / 2).at(x, -0.030, 0), "brass")
    glow = Node("sconce-light", (0, -0.0114, 0.1500), parent=light).add(box(1.270, 0.0020, 0.0120, 0.0008), "bulb", (0.8, 0.8, 0.8))
    return [node, light, glow]


def speaker(wall, side):
    """A two-way monitor in walnut, turned in towards the listener."""
    node = Node(f"speaker-{side}", (side * 0.850, TOP, 0.215), (0.0, -side * 0.20, 0.0), wall, tile=0.5)
    w, h, d, base = 0.205, 0.345, 0.250, 0.012
    node.add(box(w * 0.86, base, d * 0.86, 0.003).at(0, base / 2, 0), "rubber")
    node.add(slab(rounded(w, h, 0.004, 3), d, 0.0014).at(0, base + h / 2, -d / 2), "walnut", (1.15, 1.10, 1.05))
    front = d / 2
    node.add(slab(rounded(w - 0.016, h - 0.016, 0.003, 3), 0.004, 0.0010).at(0, base + h / 2, front - 0.0020), "satin", (1.3, 1.3, 1.35))
    face = front + 0.0020
    # Woofer: rubber roll, pulp cone, a metal plug that points forward
    low = lambda shape: shape.rot(x=pi / 2).at(0, base + 0.122, face)
    node.add(low(lathe([(0.0860, 0), (0.0860, 0.0034), (0.0845, 0.0044), (0.0770, 0.0044), (0.0765, 0.0020)], 72)), "gunmetal", (0.8, 0.8, 0.8))
    node.add(low(lathe([(0.0770, 0.0016), (0.0745, 0.0056), (0.0705, 0.0066), (0.0665, 0.0050), (0.0650, 0.0010)], 72)), "rubber", (1.3, 1.3, 1.3))
    node.add(low(lathe([(0.0652, 0.0014), (0.0500, -0.0050), (0.0350, -0.0130), (0.0200, -0.0230), (0, -0.0230)], 72)), "print", (0.060, 0.056, 0.054))
    node.add(low(lathe([(0.0165, -0.0230), (0.0160, -0.0050), (0.0125, 0.0020), (0.0060, 0.0060), (0, 0.0070)], 40)), "brass")
    for k in range(6):
        a = k * tau / 6 + 0.26
        node.add(rod(0.0026, 0.0012, 12).rot(x=pi / 2).at(0.0814 * cos(a), base + 0.122 + 0.0814 * sin(a), face + 0.0044), "ink")
    # Tweeter in a shallow horn
    high = lambda shape: shape.rot(x=pi / 2).at(0, base + 0.268, face)
    node.add(high(lathe([(0.0520, 0), (0.0520, 0.0026), (0.0505, 0.0034), (0.0400, 0.0022), (0.0280, -0.0030), (0.0180, -0.0110), (0.0150, -0.0120)], 64)), "satin", (1.8, 1.8, 1.9))
    node.add(high(lathe([(0.0150, -0.0120), (0.0142, -0.0060), (0.0110, -0.0010), (0.0060, 0.0018), (0, 0.0026)], 36)), "gunmetal", (0.7, 0.7, 0.75))
    node.add(quad(0.0230, 0.0030).at(-w / 2 + 0.030, base + 0.018, face + 0.0003), "brass")
    return node


def amplifier(wall):
    """An integrated amplifier with two needle meters. The page draws their dials and moves the needles."""
    node = Node("amplifier", (0.010, TOP, 0.205), parent=wall, tile=0.4)
    w, h, d, y = 0.340, 0.104, 0.250, 0.012
    node.add(slab(rounded(w - 0.010, d, 0.004, 3), h - 0.004, 0.0014).rot(x=-pi / 2).at(0, y + 0.002, -0.004), "satin", (1.4, 1.4, 1.45))
    for x in (-0.130, 0.130):
        for z in (-0.090, 0.095):
            node.add(lathe([(0.0150, 0), (0.0165, 0.0015), (0.0165, 0.0110), (0.0145, 0.0125), (0, 0.0125)], 28).at(x, 0, z), "gunmetal")
    front = d / 2 - 0.004
    node.add(slab(rounded(w, h, 0.0035, 3), 0.0090, 0.0014).at(0, y + h / 2, front - 0.002), "silver", (0.80, 0.78, 0.74))
    face = front + 0.0070
    # Vents over the output stage
    for k in range(24):
        node.add(box(0.0034, 0.0010, 0.110, 0.0004).at(-0.120 + k * 0.0105, y + h - 0.0018, -0.030), "ink")
    dial = Node("vu", (0, 0, 0), parent=node)
    nodes = [node, dial]
    for k, x in enumerate((-0.1100, -0.0170)):
        node.add(slab(rounded(0.0860, 0.0560, 0.0030, 3), 0.0016, 0.0005).at(x, y + 0.060, face - 0.0008), "gloss")
        dial.add(quad(0.0780, 0.0480).at(x, y + 0.060, face + 0.0012), "screen")
        node.add(slab(rounded(0.0800, 0.0500, 0.0020, 3), 0.0010, 0.0003).at(x, y + 0.060, face + 0.0040), "clear", (0.5, 0.5, 0.5))
        needle = Node(f"needle-{k}", (x, y + 0.0385, face + 0.0022), parent=node)
        nodes.append(needle.add(box(0.0007, 0.0400, 0.0003, 0.0001).at(0, 0.0195, 0), "ink"))
        node.add(rod(0.0042, 0.0010, 20).rot(x=pi / 2).at(x, y + 0.0385, face + 0.0026), "ink")
    # Volume, and a row of small controls
    knob = circle(1, 72) * (0.0245 * (1 - 0.018 * (np.arange(72) % 2)))[:, None]
    node.add(slab(knob, 0.0200, 0.0016).at(0.1150, y + 0.060, face), "silver", (1.0, 0.98, 0.95))
    node.add(rod(0.0205, 0.0008, 40).rot(x=pi / 2).at(0.1150, y + 0.060, face + 0.0197), "silver", (0.8, 0.78, 0.76))
    node.add(box(0.0016, 0.0100, 0.0008, 0.0002).rot(z=0.75).at(0.1150 - 0.0115, y + 0.060 + 0.0120, face + 0.0208), "ink")
    for k in range(5):
        x = -0.1100 + k * 0.0300
        if k < 3:
            node.add(rod(0.0062, 0.0100, 28, 0.0010).rot(x=pi / 2).at(x, y + 0.0165, face), "silver", (0.95, 0.93, 0.9))
        else:
            node.add(rod(0.0030, 0.0016, 16).rot(x=pi / 2).at(x, y + 0.0165, face), "gunmetal")
            node.add(rod(0.0016, 0.0110, 12, 0.0006).rot(x=pi / 2 - 0.35).at(x, y + 0.0165, face), "steel")
    node.add(rod(0.0060, 0.0030, 28, 0.0008).rot(x=pi / 2).at(-0.1450, y + 0.0165, face), "gunmetal")
    node.add(rod(0.0017, 0.0012, 14).rot(x=pi / 2).at(-0.1330, y + 0.0165, face), "led", (1.0, 0.36, 0.06))
    return nodes


def turntable(wall):
    node = Node("deck", (-0.450, TOP, 0.228), parent=wall, tile=0.5)
    node.add(slab(rounded(0.440, 0.350, 0.012, 6), 0.046, 0.0022).rot(x=-pi / 2).at(0, 0.014, 0), "walnut", (1.05, 1.0, 1.0))
    node.add(slab(rounded(0.4390, 0.3490, 0.0115, 6), 0.0040, 0.0010).rot(x=-pi / 2).at(0, 0.0563, 0), "satin")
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
    return [node, lamp, platter, record, cover, arm, dust_cover(node, top)]


def dust_cover(deck, top):
    """Smoked acrylic, propped open on two spring hinges."""
    w, d, h, t = 0.432, 0.334, 0.062, 0.0032
    lid = Node("dust-cover", (0, top + 0.006, -0.170), (-1.12, 0.0, 0.0), deck, tile=0.3)
    lid.add(slab(rounded(w, d, 0.010, 5), t, 0.0008).rot(x=-pi / 2).at(0, h - t, d / 2), "acrylic")
    for x in (-w / 2 + t / 2, w / 2 - t / 2):
        lid.add(box(t, h - t, d - 0.014, 0.0008).at(x, (h - t) / 2, d / 2), "acrylic")
    for z in (t / 2, d - t / 2):
        lid.add(box(w - 0.014, h - t, t, 0.0008).at(0, (h - t) / 2, z), "acrylic")
    # Polished edges catch the light and draw the shape of the lid
    line = rounded(w - 0.002, d - 0.002, 0.010, 5)
    line = np.vstack([line, line[:1]])
    for y in (0.001, h - 0.001):
        lid.add(tube(np.column_stack([line[:, 0], np.full(len(line), y), d / 2 - line[:, 1]]), 0.0010, 6), "gel", (1.3, 1.3, 1.4))
    for x in (-0.140, 0.140):
        deck.add(box(0.034, 0.026, 0.014, 0.002).at(x, top + 0.006, -0.1700), "gunmetal")
        deck.add(rod(0.0052, 0.040, 18, 0.0008).rot(z=pi / 2).at(x + 0.020, top + 0.012, -0.1640), "steel")
        lid.add(box(0.026, 0.040, 0.0030, 0.0008).at(x, 0.024, -0.0016), "gunmetal")
    return lid


def player(wall):
    """A top loader. The disc turns under a round window; the display is on the front."""
    node = Node("player", (0.400, TOP, 0.235), parent=wall, tile=0.3)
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


def sleeves(wall):
    """A shelf for what is playing. The page prints the live cover on the sleeve in the middle."""
    node = Node("ledge", (-0.470, LEDGE, 0.026), parent=wall, tile=0.5)
    w = 0.780
    node.add(rail(w, 0.016, 0.060, 0.0014, 16).at(0, -0.008, 0.030), "walnut", (1.2, 1.15, 1.1))
    node.add(rail(w, 0.022, 0.0030, 0.0008, 16).at(0, 0.0030, 0.0590), "brass")
    jacket = Node("sleeve", (-0.300, LEDGE, 0.0640), (-0.070, 0.0, 0.0), wall, tile=0.5)
    jacket.add(box(0.3150, 0.3150, 0.0035, 0.0008).at(0, 0.1575, 0), "print", (0.35, 0.35, 0.35))
    front = Node("sleeve-art", (0, 0.1575, 0.0019), parent=jacket).add(quad(0.3130, 0.3130), "cover")
    # A second sleeve with a printed sun and bars
    lean = lambda shape: shape.rot(x=-0.075).at(-0.200, 0, 0.0320)
    ink, sand, rust = (0.045, 0.050, 0.075), (0.62, 0.54, 0.40), (0.55, 0.13, 0.045)
    node.add(lean(box(0.3150, 0.3150, 0.0035, 0.0008).at(0, 0.1575, 0)), "print", sand)
    sheet = lambda shape, z=0.0020: lean(shape.at(0, 0.1575, z))
    node.add(sheet(slab(circle(0.0880, 64, 0, 0.036), 0.0001, back=False)), "print", rust)
    for k in range(7):
        node.add(sheet(quad(0.3130, 0.0030 + k * 0.0032).at(0, 0.0340 - k * 0.0230 - k * k * 0.0006), 0.0024), "print", ink)
    node.add(sheet(text("NIGHT DRIVE", 0.0110, 0.012, "LEFT", 1.35).at(-0.1400, 0.1360), 0.0024), "print", ink)
    return [node, jacket, front]


def crate(wall):
    """A crate of records on the floor, half pulled out for the evening."""
    node = Node("crate", (-0.600, FLOOR, 0.720), (0.0, 0.16, 0.0), wall, tile=0.5)
    w, d, h, t = 0.365, 0.420, 0.270, 0.014
    for side in (-1, 1):
        for k in range(3):
            node.add(box(t, 0.080, d, 0.0016).at(side * (w / 2 - t / 2), 0.048 + k * 0.093, 0), "walnut", (1.7, 1.55, 1.35))
            node.add(box(w - 2 * t, 0.080, t, 0.0016).at(0, 0.048 + k * 0.093, side * (d / 2 - t / 2)), "walnut", (1.75, 1.6, 1.4))
    for sx in (-1, 1):
        for sz in (-1, 1):
            node.add(bar(0.020, h, 0.020, 0.001, 4).at(sx * (w / 2 - 0.024), 0.006, sz * (d / 2 - 0.024)), "walnut", (1.4, 1.3, 1.2))
    node.add(box(w - 0.030, 0.010, d - 0.030, 0.001).at(0, 0.018, 0), "walnut", (1.2, 1.1, 1.0))
    node.add(slab(rounded(0.092, 0.026, 0.013, 5), 0.0006).at(0, 0.236, d / 2 + 0.0002), "ink")
    rng = np.random.default_rng(31)
    z = -d / 2 + 0.030
    k = 0
    while z < d / 2 - 0.040:
        tone = CLOTH[rng.integers(len(CLOTH))] * rng.uniform(0.7, 1.1)
        lean = -0.10 + 0.24 * (z / d + 0.5)
        node.add(block(0.3140, 0.3140, 0.0034).at(0, 0.157, 0).rot(x=lean).at(rng.uniform(-0.004, 0.004), 0.024 + 0.004 * rng.random(), z), "print", tuple(tone))
        z += rng.uniform(0.0050, 0.0085)
        k += 1
    last = lambda shape: shape.at(0, 0.157, 0.0022).rot(x=lean).at(0, 0.026, z - 0.006)
    node.add(last(quad(0.3100, 0.3100)), "print", (0.10, 0.20, 0.20))
    for k in range(6):
        node.add(last(slab(circle(0.130 - k * 0.022, 48, 0.030, 0.050), 0.0001, back=False).at(z=0.0004 + k * 0.0002)), "print", ((0.62, 0.56, 0.42), (0.10, 0.20, 0.20))[k % 2])
    return node


def rack(wall):
    """Eight jewel cases on two steel ledges. The page fills them in order and pulls one out at a time."""
    node = Node("rack", (0.420, LEDGE - 0.022, 0.026), parent=wall, tile=0.5)
    w, rise = 0.690, 0.1720
    lean = -0.13
    for x in (-w / 2, w / 2):
        side = soften([(0, 0), (0.072, 0), (0.072, 0.016), (0.030, 0.330), (0, 0.330)], [0.002, 0.004, 0.006, 0.010, 0.002], 3)
        node.add(slab(side, 0.0120, 0.0010).rot(y=-pi / 2).at(x + 0.006, 0, 0), "walnut", (1.2, 1.15, 1.1))
    cases = []
    for tier in range(2):
        y, z = 0.0120 + tier * rise, 0.0480 - tier * 0.0160
        node.add(rail(w - 0.0125, 0.0040, 0.0400, 0.0008, 14).at(0, y, z - 0.004), "brass", (0.8, 0.8, 0.8))
        node.add(rail(w - 0.0125, 0.0120, 0.0024, 0.0006, 14).at(0, y + 0.0050, z + 0.0160), "brass", (0.8, 0.8, 0.8))
        for k in range(4):
            case = Node(f"cd-{tier * 4 + k}", (-0.2475 + k * 0.1650, y + 0.0024, z + 0.0040), (lean, 0.0, 0.0), node, tile=0.2)
            # The booklet lies on the black tray, under a clear lid that catches the light
            case.add(box(0.1410, 0.1240, 0.0062, 0.0008).at(0, 0.0625, -0.0016), "gloss", (2.0, 2.0, 2.2))
            for i in range(9):
                case.add(box(0.0011, 0.1180, 0.0007, 0.0002).at(-0.0688 + i * 0.0014, 0.0625, 0.0018), "gloss", (3.6, 3.6, 4.0))
            case.add(slab(rounded(0.1420, 0.1250, 0.0012, 2), 0.0014, 0.0005).at(0, 0.0625, 0.0042), "clear")
            for y_ in (0.0008, 0.1242):
                case.add(box(0.1420, 0.0014, 0.0090, 0.0004).at(0, y_, 0.0006), "clear", (1.6, 1.6, 1.7))
            for x_ in (-0.0702, 0.0702):
                case.add(box(0.0014, 0.1230, 0.0090, 0.0004).at(x_, 0.0625, 0.0006), "clear", (1.6, 1.6, 1.7))
            for y_ in (0.030, 0.095):
                case.add(box(0.0016, 0.0090, 0.0010, 0.0002).at(0.0690, y_, 0.0034), "clear", (2, 2, 2))
            art = Node(f"cd-art-{tier * 4 + k}", (0.0060, 0.0625, 0.0024), parent=case).add(quad(0.1240, 0.1210), "cover")
            cases += [case, art]
    return [node, *cases]


def make():
    wall = frame("music", "music")
    return [wall, *credenza(wall), *slats(wall), speaker(wall, -1), speaker(wall, 1), *amplifier(wall), *turntable(wall), *player(wall), *sleeves(wall), crate(wall), *rack(wall)]
