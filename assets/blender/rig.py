"""The desktop: a Jonsbo Z20 seen through its glass side. The glass faces +z and the front of the case faces +x."""
from math import cos, pi, sin, tau

import numpy as np

from kit import (Node, Shape, box, circle, curve, join, lathe, paint, quad, ring, rod, rounded, screw, slab, soften, 
                 text, tube)

W, H, D = 0.370, 0.288, 0.186
FEET = 0.011
LEFT, RIGHT, BACK, FRONT = -W / 2, W / 2, -D / 2, D / 2
#: The tray that carries the motherboard.
TRAY = BACK + 0.024

MAGENTA, VIOLET, BLUE, CYAN = (1.0, 0.06, 0.62), (0.42, 0.10, 1.0), (0.10, 0.22, 1.0), (0.02, 0.80, 0.95)


def rim(p):
    """The light round a fan: cyan that deepens to blue on one side."""
    share = 0.5 + 0.5 * np.sin(np.arctan2(p[:, 1], p[:, 0]) + 0.6)
    return np.outer(share, (0.02, 0.80, 1.0)) + np.outer(1 - share, (0.10, 0.34, 1.0))


def sail(size):
    """Three sails, the maker's mark, on the plane z = 0."""
    strokes = [((-0.0052, -0.0030), (0.0010, -0.0036), (-0.0022, 0.0002)), ((-0.0040, 0.0006), (0.0034, -0.0036), (-0.0002, 0.0026)),
               ((-0.0020, 0.0032), (0.0060, -0.0034), (0.0024, 0.0052))]
    return [slab(np.array([a, b, ((b[0] + c[0]) / 2 + 0.0004, (b[1] + c[1]) / 2 + 0.0004), c]) * size, 0.0004) for a, b, c in strokes]


def pixels(w, h, pitch, hole, keep, depth=0.0016, margin=0.006, corner=0.012):
    """A steel sheet with the case's rounded square holes. `keep(column, row, columns, rows)` picks them."""
    nx, ny = int((w - 2 * margin) / pitch), int((h - 2 * margin) / pitch)
    square = rounded(hole, hole, hole * 0.2, 2)[::-1]
    holes = [square + np.array([(i - (nx - 1) / 2) * pitch, (j - (ny - 1) / 2) * pitch])
             for j in range(ny) for i in range(nx) if keep(i, j, nx, ny)]
    return slab(rounded(w, h, corner, 5), depth, 0.0004, holes, back=False)


def fan():
    """A 120 mm fan facing +z. Returns the frame, the rotor and the light ring."""
    size = 0.120
    frame = [slab(rounded(size, size, 0.008, 3), 0.004, 0.0006, [circle(0.0572, 72)[::-1]]).at(z=0.021),
             slab(rounded(size, size, 0.008, 3), 0.004, 0.0006, [circle(0.0572, 48)[::-1]]),
             lathe([(0.0590, -0.0125), (0.0590, 0.0125), (0.0572, 0.0125), (0.0572, -0.0125)], 48).rot(x=pi / 2).at(z=0.0125)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            frame.append(rod(0.0048, 0.018, 10).rot(x=pi / 2).at(sx * 0.0525, sy * 0.0525, 0.0035))
    for k in range(4):
        frame.append(box(0.040, 0.004, 0.002, 0.0004).at(x=0.036).rot(z=k * pi / 2 + 0.5).at(z=0.002))
    blades = [lathe([(0.0195, 0.005), (0.0208, 0.020), (0.0196, 0.0222), (0.012, 0.0228), (0.0112, 0.0222), (0, 0.0222)], 40).rot(x=pi / 2)]
    for k in range(9):
        rows, across = 7, 5
        v = []
        for i in range(rows):
            r = 0.0195 + (0.0555 - 0.0195) * i / (rows - 1)
            for j in range(across):
                s = j / (across - 1) - 0.5
                a = k * tau / 9 + s * 0.62 + 0.30 * (i / (rows - 1)) ** 1.6
                v.append((r * cos(a), r * sin(a), 0.0125 + s * 0.0125 * (1 - 0.35 * i / rows) + 0.002 * cos(s * pi)))
        top = np.array(v)
        f = [(i * across + j, (i + 1) * across + j, (i + 1) * across + j + 1, i * across + j + 1)
             for i in range(rows - 1) for j in range(across - 1)]
        n = len(top)
        blades.append(Shape(np.vstack([top, top - [0, 0, 0.0011]]), f + [tuple(n + i for i in reversed(face)) for face in f]))
    halo = ring(0.0574, 0.00095, 120, 6).at(z=0.0252)
    return join(*frame), join(*blades), halo


def board(node):
    """The motherboard, its heatsinks and the memory."""
    at = TRAY + 0.006
    x0, x1, y0, y1 = LEFT + 0.020, 0.072, 0.036, 0.262
    node.add(slab(rounded(x1 - x0, y1 - y0, 0.003, 2), 0.0016).at((x0 + x1) / 2, (y0 + y1) / 2, at), "board")
    top = at + 0.0016
    rng = np.random.default_rng(4)

    # Two finned heatsinks round the socket, scored on the diagonal like the real ones.
    side = soften([(0, 0), (0.032, 0), (0.032, 0.075), (0.024, 0.088), (0.024, 0.118), (0, 0.118)], 0.0015, 2)
    node.add(slab(side, 0.017, 0.0012).at(x0 + 0.010, 0.112, top), "graphite")
    for k in range(9):
        node.add(box(0.030, 0.0009, 0.0006, 0.0001).rot(z=0.86).at(x0 + 0.025 + 0.0008 * (k % 2), 0.126 + k * 0.0115, top + 0.0172), "black")
    plate = np.array([(0.0020, 0.0220), (0.0300, 0.0020), (0.0300, 0.0300), (0.0020, 0.0500)])
    node.add(slab(plate, 0.0008, 0.0002).at(x0 + 0.010, 0.114, top + 0.0168), "gunmetal", (0.95, 0.95, 1.0))
    node.add(text("MSI", 0.0088, 0.0005, shear=0.15, spacing=0.95).rot(z=-0.62).at(x0 + 0.0262, 0.1400, top + 0.0179), "print", (0.82, 0.82, 0.86))
    for k in range(5):
        node.add(box(0.0028, 0.082, 0.017, 0.0005).at(x0 + 0.044 + k * 0.0040, 0.176, top + 0.0085), "black")
    node.add(slab(rounded(0.090, 0.018, 0.002, 2), 0.022, 0.001).at(x0 + 0.085, 0.247, top), "graphite")
    node.add(slab(soften([(0, 0), (0.056, 0), (0.056, 0.030), (0.040, 0.046), (0, 0.046)], 0.002, 2), 0.008, 0.0008).at(0.012, 0.042, top), "graphite")

    # Capacitors, chokes and small parts
    for k in range(9):
        node.add(rod(0.0031, 0.0085, 14, 0.0004).rot(x=pi / 2).at(x0 + 0.066 + k * 0.0082, 0.2265, top), "silver", (0.7, 0.7, 0.75))
        node.add(box(0.0058, 0.0066, 0.005, 0.0004).at(x0 + 0.066 + k * 0.0082, 0.2175, top + 0.0025), "matte")
    for k in range(5):
        node.add(rod(0.0030, 0.0080, 14, 0.0004).rot(x=pi / 2).at(x0 + 0.0635, 0.112 + k * 0.0098, top), "silver", (0.7, 0.7, 0.75))
    for _ in range(150):
        x, y = rng.uniform(x0 + 0.006, x1 - 0.006), rng.uniform(y0 + 0.006, y1 - 0.02)
        w, h = rng.uniform(0.0008, 0.0032), rng.uniform(0.0006, 0.0018)
        tone = rng.choice([0.05, 0.12, 0.5, 0.35])
        node.add(box(w, h, 0.0009, 0.0001).at(x, y, top + 0.0004), "print", (tone, tone * 0.95, tone * 0.85))
    for k in range(26):
        x, y, length = rng.uniform(x0 + 0.05, x1 - 0.01), rng.uniform(y0 + 0.02, y1 - 0.05), rng.uniform(0.008, 0.03)
        node.add(quad(length, 0.00025).rot(z=rng.choice([0, pi / 2, 0.785])).at(x, y, top + 0.0001), "print", (0.13, 0.13, 0.15))
    node.add(text("PRO B650M-A WIFI", 0.0032, 0.0001).rot(z=pi / 2).at(0.0015, 0.110, top + 0.0002), "print", (0.6, 0.6, 0.65))

    # Memory: four slots, two sticks, and the light bars that give this kit away
    for k in range(4):
        node.add(box(0.0062, 0.140, 0.0055, 0.0006).at(0.0095 + k * 0.0098, 0.164, top + 0.0027), "matte")
    for stick, x in enumerate((0.0193, 0.0389)):
        z = top + 0.047
        node.add(box(0.0078, 0.134, 0.040, 0.0008).at(x, 0.164, top + 0.026), "gunmetal", (0.35, 0.35, 0.4))
        for s in (-1, 1):
            node.add(box(0.0012, 0.134, 0.046, 0.0004).at(x + s * 0.0040, 0.164, top + 0.0245), "graphite")
        for k in range(12):
            node.add(box(0.0092, 0.0012, 0.0016, 0.0002).at(x, 0.1015 + k * 0.0113, z + 0.0002), "black")
        pattern = [CYAN, MAGENTA, BLUE, (0.9, 0.1, 0.8), CYAN, CYAN, VIOLET, BLUE, CYAN, (0.3, 0.6, 1.0)]
        for k in range(5):
            for y, tone in ((0.2240 - k * 0.0073, pattern[(k + stick * 2) % 10]), (0.1040 + k * 0.0073, pattern[(k + 5 + stick * 3) % 10])):
                node.add(slab(rounded(0.0050, 0.0050, 0.0009, 2), 0.0011, 0.0002).at(x, y, z - 0.0003), "led",
                         tuple(0.55 * c + 0.45 for c in tone) if k == 0 else tone)
        node.add(text("DOMINATOR", 0.0031, 0.00012, spacing=1.25).rot(z=pi / 2).at(x, 0.164, z + 0.0002), "led", (0.75, 0.55, 1.0))
        for k in range(30):
            node.add(box(0.0006, 0.0011, 0.0008, 0.0001).at(x + 0.0043, 0.101 + k * 0.0043, z + 0.0002), "led", (0.08, 0.20, 1.0))

    # The main power lead, combed along the right edge
    for k in range(12):
        y = 0.138 + k * 0.0046
        for j in range(2):
            path = curve([(0.071, y, top + 0.006 + j * 0.0045), (0.083, y + 0.001, top + 0.014 + j * 0.005),
                          (0.098, y - 0.006, top + 0.012 + j * 0.004), (0.118, y - 0.016, top - 0.002)], 10)
            node.add(tube(path, 0.0019, 6, 0.012), "sleeving", (0.10, 0.10, 0.12))
    node.add(box(0.011, 0.054, 0.014, 0.001).at(0.0685, 0.163, top + 0.007), "matte")
    for k in range(4):
        node.add(box(0.0035, 0.0018, 0.013, 0.0003).at(0.087, 0.141 + k * 0.0145, top + 0.0175), "led", (0.10, 0.45, 1.0))
    return top


def cooler(node, top):
    """The pump, and the two braided tubes that leave it on the left, hang in a loop and climb to the radiator."""
    x, y = -0.050, 0.170
    node.add(slab(rounded(0.074, 0.074, 0.0240, 8), 0.040, 0.0040).at(x, y, top + 0.010), "satin")
    node.add(slab(rounded(0.060, 0.098, 0.006, 3), 0.004, 0.0006).at(x, y, top + 0.005), "graphite")
    node.add(lathe([(0.0335, 0), (0.0335, 0.0030), (0.0325, 0.0042), (0.0312, 0.0042), (0.0308, 0.0022)], 80).rot(x=pi / 2).at(x, y, top + 0.049), "satin")
    for sx in (-1, 1):
        for sy in (-1, 1):
            for part in screw(0.0046, 0.014):
                node.add(part.at(x + sx * 0.0270, y + sy * 0.0445, top + 0.006), "steel")
    z = top + 0.032
    pair = []
    for k in range(2):
        s, near = k * 0.0068, k * 0.0092
        path = curve([(x - 0.030, y + 0.004 - s, z - 0.008 + near), (x - 0.044 - s * 0.4, y - 0.002 - s, z - 0.004 + near), (x - 0.050 - s * 0.6, y - 0.018 - s * 0.6, z + 0.004 + near),
                      (x - 0.038 - s * 0.6, y - 0.042 - s, z + 0.013 + near), (x - 0.008, y - 0.0600 - s, z + 0.018 + near), (x + 0.026, y - 0.0640 - s, z + 0.019 + near),
                      (x + 0.060 + s * 0.4, y - 0.0560 - s * 0.9, z + 0.018 + near), (x + 0.090 + s * 0.7, y - 0.0340 - s * 0.6, z + 0.015 + near), (x + 0.115 + s, y + 0.0040, z + 0.011 + near),
                      (x + 0.130 + s, y + 0.046, z + 0.007 + near), (x + 0.139 + s, y + 0.082, z + 0.003 + near), (x + 0.143 + s, y + 0.112, z + near)], 96)
        node.add(tube(path, 0.0056, 12, 0.0165), "sleeving", (0.030, 0.030, 0.034))
        pair.append(path)
    # Velcro holds the pair together at the bottom of the loop and on the way up
    middle = (pair[0] + pair[1]) / 2
    for at in (44, 72):
        node.add(tube(middle[at:at + 5], 0.0120, 24), "print", (0.036, 0.036, 0.040))
        node.add(tube(middle[at + 3:at + 5], 0.0123, 24), "print", (0.062, 0.062, 0.068))
    return x, y, top + 0.0512


def graphics(node):
    """The Gigabyte card, flat along the bottom with its fins to the glass."""
    x0, x1, z1 = LEFT + 0.015, 0.112, 0.066
    middle, length = (x0 + x1) / 2, x1 - x0
    z0 = TRAY + 0.010
    depth = z1 - z0
    node.add(box(length, 0.0024, depth, 0.0006).at(middle, 0.1035, (z0 + z1) / 2), "graphite")
    # The backplate folds over the edge and is notched for the power sockets.
    fold = soften([(x0, 0.0915), (-0.062, 0.0915), (-0.057, 0.0955), (-0.034, 0.0955), (-0.030, 0.0925), (x1, 0.0925), (x1, 0.1040), (x0, 0.1040)], 0.0008, 2)
    node.add(slab(fold, 0.0018, 0.0004).at(z=z1), "gunmetal", (1.05, 1.05, 1.15))
    for k in range(5):
        node.add(rod(0.0022, 0.0009, 14).at(x0 + 0.03 + k * 0.056, 0.1046, z1 - 0.024 - 0.03 * (k % 2)), "steel", (0.6, 0.6, 0.65))
    node.add(box(length - 0.010, 0.030, depth - 0.018, 0.001).at(middle, 0.0755, (z0 + z1) / 2 - 0.007), "matte", (0.3, 0.3, 0.3))
    for a, b in ((x0 + 0.010, -0.058), (-0.040, x1 - 0.010)):
        count = int((b - a) / 0.00215)
        for k in range(count):
            node.add(box(0.00042, 0.0275, 0.020, 0.0001).at(a + (k + 0.5) * (b - a) / count, 0.0765, z1 - 0.0098), "fins", (0.6, 0.62, 0.7))
        for y in (0.0660, 0.0765, 0.0860):
            node.add(box(b - a, 0.0009, 0.0006, 0.0001).at((a + b) / 2, y, z1 + 0.0002), "fins", (0.7, 0.7, 0.75))
    for y in (0.069, 0.081):
        node.add(rod(0.0032, 0.030, 14).rot(z=pi / 2).at(-0.049, y, z1 - 0.008), "steel", (0.85, 0.6, 0.45))
    # The shroud: a dark blade, a raised lip with the names, and a pale strut that braces each end
    shroud = soften([(x0, 0.0395), (x1, 0.0395), (x1, 0.0520), (x1 - 0.016, 0.0625), (-0.030, 0.0625), (-0.040, 0.0600), (-0.056, 0.0600), (-0.066, 0.0625), (x0, 0.0625)], 0.001, 2)
    node.add(slab(shroud, depth, 0.0010).at(z=z0 + 0.002), "satin")
    face = z1 + 0.0018
    for strut in ([(x0, 0.0690), (x0, 0.0540), (x0 + 0.0230, 0.0385), (x0 + 0.0420, 0.0385)], [(x1, 0.0540), (x1, 0.0700), (x1 - 0.0100, 0.0700), (x1 - 0.0480, 0.0385), (x1 - 0.0220, 0.0385)]):
        node.add(slab(soften(strut, 0.0008, 2), 0.0018, 0.0004).at(z=face), "gunmetal", (1.45, 1.47, 1.60))
    lip = soften([(-0.0840, 0.0388), (0.0600, 0.0388), (0.0730, 0.0560), (-0.0700, 0.0560)], 0.0010, 2)
    node.add(slab(lip, 0.0024, 0.0008).at(z=face - 0.0010), "graphite", (0.80, 0.80, 0.88))
    node.add(text("RADEON", 0.0074, 0.0002, spacing=1.10).at(x0 + 0.0640, 0.0500, face + 0.0004), "print", (0.55, 0.55, 0.60))
    node.add(text("GIGABYTE", 0.0058, 0.0003, spacing=1.06).at(-0.0180, 0.0474, face + 0.0018), "print", (0.62, 0.62, 0.66))
    node.add(slab(np.array([(0.0110, 0.0428), (0.0530, 0.0428), (0.0600, 0.0522), (0.0180, 0.0522)]), 0.0006).at(z=face + 0.0012), "gloss")
    lean = 0.0045
    for a, b in ((0.0170, 0.0425), (0.0452, 0.0480), (0.0504, 0.0522)):
        node.add(slab(np.array([(a, 0.0446), (b, 0.0446), (b + lean, 0.0504), (a + lean, 0.0504)]), 0.0010).at(z=face + 0.0014), "led", (0.86, 0.34, 1.0))

    # Three flat runs of sleeved wire plug into the edge, stand up off the glass side and bend away to the supply
    for run, x in enumerate((-0.0140, 0.0105, 0.0350)):
        node.add(box(0.0205, 0.0100, 0.0120, 0.0008).at(x, 0.0790, z1 - 0.002), "matte")
        for k in range(4):
            a, late = x + (k - 1.5) * 0.0048, 0.0028 * (3 - k) + 0.004 * run
            path = curve([(a, 0.0790, z1 + 0.002), (a + 0.0006, 0.0800, z1 + 0.0125), (a + 0.0060, 0.0930, z1 + 0.0170), (a + 0.0170, 0.1110 + late * 0.5, z1 + 0.0120),
                          (a + 0.0350, 0.1215 + late, z1 - 0.004), (a + 0.0620, 0.1210 + late, z1 - 0.024), (0.1040, 0.1130 + late, z1 - 0.044)], 24)
            node.add(tube(path, 0.00215, 8, 0.0085), "sleeving", (0.021, 0.021, 0.023))
        node.add(box(0.0200, 0.0034, 0.0064, 0.0008).rot(x=-0.35, z=-0.28).at(x + 0.0054, 0.0922, z1 + 0.0168), "gel", (0.10, 0.10, 0.12))


def shell(node):
    """The painted steel. Every vent is a real hole, so the light behind the desk shows through the back."""
    t = 0.0016
    pitch, hole = 0.0116, 0.0084

    def front(i, j, nx, ny):
        # Holes thin out towards the bottom in loose steps, more so on the far side.
        fall = 0.30 + 0.20 * (i / nx)
        height = j / ny
        if height > fall:
            return True
        return height > fall - 0.13 and (i * 7 + j * 5) % 3 == 0 or height > fall - 0.055 and (i + j) % 2 == 0

    middle = FEET + H / 2
    node.add(pixels(D, H, pitch, hole, front, corner=0.010).rot(y=pi / 2).at(RIGHT - t, middle, 0), "matte")
    node.add(pixels(W - 0.012, D - 0.010, pitch, hole, lambda *_: True, corner=0.004).rot(x=-pi / 2).at(0, FEET + H - t, 0), "matte")
    vent = lambda i, j, nx, ny: j < 0.30 * ny and i > 1
    node.add(pixels(D - 0.004, H - 0.006, 0.0095, 0.0066, vent, corner=0.006).rot(y=pi / 2).at(LEFT + 0.001, middle, 0), "matte", (0.6, 0.6, 0.6))
    for k in range(9):
        node.add(box(0.010, 0.0018, 0.0036, 0.0005).at(RIGHT - 0.026, FEET + H + 0.0001, FRONT - 0.020 - k * 0.0165), "ink")
    # Edge rails close the seams between the panels
    for y in (FEET + 0.003, FEET + H - 0.003):
        for z in (BACK + 0.003, FRONT - 0.005):
            node.add(box(W - 0.006, 0.006, 0.006, 0.002).at(0, y, z), "matte")
    for x in (LEFT + 0.003, RIGHT - 0.004):
        node.add(box(0.007, H - 0.004, 0.006, 0.002).at(x, middle, BACK + 0.003), "matte")
    node.add(box(W - 0.006, 0.0016, D - 0.006, 0.0004).at(0, FEET + 0.002, 0), "matte")
    # The far side and the tray in front of it, with the cable slots
    node.add(slab(rounded(W, H, 0.010, 4), 0.0016, 0.0004).at(0, middle, BACK), "matte")
    slots = [rounded(0.010, 0.056, 0.004, 3, 0.088, y)[::-1] for y in (-0.055, 0.020, 0.090)]
    node.add(slab(rounded(W - 0.010, H - 0.012, 0.004, 2), 0.0014, 0, slots, back=False).at(0, middle, TRAY), "matte", (0.7, 0.7, 0.75))
    for part in (box(0.030, 0.010, D - 0.040, 0.002), ):
        for x in (LEFT + 0.050, RIGHT - 0.050):
            node.add(part.at(x, FEET - 0.004, 0), "matte")
    for x in (LEFT + 0.050, RIGHT - 0.050):
        for z in (-0.060, 0.060):
            node.add(rod(0.0105, 0.008, 28, 0.0012).at(x, 0, z), "rubber")
    # A strip behind the border of the glass lights the parts and is not seen itself
    node.add(box(W - 0.090, 0.0024, 0.0050, 0.0008).at(-0.020, FEET + H - 0.0055, FRONT - 0.0060), "led", (1.25, 1.05, 1.60))
    # Sockets on the front edge
    for k, (h, r) in enumerate(((0.0095, 0.0016), (0.0140, 0.0010), (0.0068, 0.0034))):
        node.add(slab(rounded(0.0052 if k < 2 else 0.0068, h, r, 4), 0.0008, 0.0002).rot(y=pi / 2).at(RIGHT - 0.0001, FEET + 0.030 + k * 0.021, FRONT - 0.034), "ink")
    node.add(rod(0.0062, 0.0014, 30, 0.0003).rot(z=-pi / 2).at(RIGHT - 0.0002, FEET + 0.098, FRONT - 0.034), "satin")
    node.add(rod(0.0009, 0.0016, 10).rot(z=-pi / 2).at(RIGHT, FEET + 0.084, FRONT - 0.034), "led", (0.12, 0.25, 1.0))


def supply(node):
    """The power supply on end, the black plate that covers it, and the leads that nobody needed tucked in below."""
    x, y, face = 0.1300, FEET + 0.1660, 0.0500
    node.add(box(0.066, 0.156, 0.125, 0.002).at(x, y, face - 0.0625), "matte", (1.3, 1.3, 1.4))
    for k in range(8):
        node.add(box(0.0014, 0.0300, 0.0008, 0.0003).rot(z=0.62).at(x - 0.0160 + k * 0.0036, y + 0.0420 - k * 0.0046, face + 0.0003), "graphite", (1.4, 1.4, 1.5))
    node.add(quad(0.0010, 0.0950).at(x - 0.0270, y - 0.010, face + 0.0003), "print", (0.40, 0.32, 0.12))
    node.add(quad(0.070, 0.060).rot(y=-pi / 2).at(x - 0.0333, y - 0.030, face - 0.045), "print", (0.36, 0.35, 0.37))
    for k in range(6):
        node.add(quad(0.052 - 0.007 * (k % 3), 0.0022).rot(y=-pi / 2).at(x - 0.0335, y - 0.010 - k * 0.0072, face - 0.045), "print", (0.07, 0.07, 0.08))
    # The plate steps back to the right below the supply, on an angled cut
    a, b, top, low = 0.1270, RIGHT - 0.0050, FEET + H - 0.0040, FEET + 0.0080
    outline = [(b, low), (b, top), (a, top), (a, 0.1290), (a + 0.0040, 0.1230), (a + 0.0190, 0.1130), (a + 0.0225, 0.1060), (a + 0.0225, low + 0.0090), (a + 0.0130, low + 0.0060), (a + 0.0130, low)]
    spots = [(px, py) for px in (0.1376, 0.1644) for py in (0.2850, 0.2710, 0.2480, 0.2225)]
    node.add(slab(outline, 0.0020, 0.0006, [circle(0.0024, 16, *at)[::-1] for at in spots]).at(z=FRONT - 0.0110), "matte", (1.2, 1.2, 1.25))
    for k, (px, py) in enumerate(spots):
        node.add(ring(0.0028, 0.0006, 20, 6).at(px, py, FRONT - 0.0090), "graphite")
        if k % 3 == 0:
            node.add(rod(0.0022, 0.0012, 16, 0.0003).rot(x=pi / 2).at(px, py, FRONT - 0.0100), "steel", (0.5, 0.5, 0.55))
    rng = np.random.default_rng(12)
    for k in range(13):
        around = np.linspace(0, tau, 23)
        wide, tall = rng.uniform(0.012, 0.022), rng.uniform(0.026, 0.037)
        lie = rng.uniform(-0.25, 0.25)
        px, py = wide * np.cos(around), tall * np.sin(around)
        loop = np.column_stack([0.1240 + rng.uniform(-0.004, 0.006) + px * cos(lie) - py * sin(lie), 0.0590 + rng.uniform(-0.004, 0.004) + px * sin(lie) + py * cos(lie), 0.0300 + k * 0.0032 + 0.004 * np.sin(2 * around + k)])
        node.add(tube(loop, 0.0020, 6, 0.0085), "sleeving", (0.030, 0.030, 0.034))


def make():
    rig = Node("rig", (0.672, 0.0, -0.145), (0.0, -0.30, 0.0), tile=0.2)
    shell(rig)
    supply(rig)
    top = board(rig)
    x, y, z = cooler(rig, top)
    graphics(rig)

    frame, rotor, halo = fan()
    nodes = [rig]
    # One fan on the back wall, two under the radiator. Each light ring turns, which moves the colours round it.
    spots = [((LEFT + 0.006, FEET + 0.163, 0.022), (0.0, pi / 2, 0.0)),
             ((LEFT + 0.090, FEET + H - 0.0205, 0.018), (pi / 2, 0.0, 0.0)),
             ((LEFT + 0.211, FEET + H - 0.0205, 0.018), (pi / 2, 0.0, 0.0))]
    for k, (spot, facing) in enumerate(spots):
        rig.add(frame.rot(*facing).at(*spot), "satin")
        blades = Node(f"fan-{k}", spot, facing, rig, tile=0.2).add(rotor, "satin", (0.8, 0.8, 0.9))
        light = Node(f"halo-{k}", spot, facing, rig).add(
            halo, "led", paint(halo, rim))
        if k:
            light.add(rod(0.0105, 0.0006, 28).rot(x=pi / 2).at(z=0.0226), "led", (0.13, 0.05, 0.42))
        nodes += [blades, light]
    # The radiator, its end tank and the mark on its face
    rad, face = FEET + H - 0.0115, 0.0800
    rig.add(box(0.272, 0.0170, 0.1240, 0.0022).at(LEFT + 0.1560, rad, face - 0.0620), "matte", (0.42, 0.42, 0.45))
    rig.add(box(0.0210, 0.0176, 0.1250, 0.0026).at(LEFT + 0.2810, rad, face - 0.0620), "matte", (0.55, 0.55, 0.60))
    for part in sail(1.05):
        rig.add(part.at(LEFT + 0.1400, rad - 0.0032, face), "print", (0.80, 0.82, 0.86))
    # The sides of its two fans: ribs, and a plate in the middle
    for hub in (LEFT + 0.090, LEFT + 0.211):
        rig.add(box(0.0240, 0.0190, 0.0030, 0.0008).at(hub, FEET + H - 0.0330, 0.0770), "satin", (0.60, 0.60, 0.64))
        for s in (-1, 1):
            for k in range(3):
                rig.add(box(0.0360, 0.0014, 0.0030, 0.0004).rot(z=s * 0.05 * (k - 1)).at(hub + s * 0.0310, FEET + H - 0.0270 - 0.0060 * k, 0.0765), "satin", (1.15, 1.15, 1.2))

    nodes.append(Node("pump", (x, y, z), parent=rig).add(quad(0.0630, 0.0630), "pump"))
    for part in sail(1.3):
        rig.add(part.at(x, y, z + 0.0006), "led", (0.95, 0.92, 1.0))

    # Tempered glass with a printed black border, held by four thumbscrews
    pane = Node("rig-glass", parent=rig, tile=0.2)
    outline = rounded(W, H, 0.015, 8)
    window = rounded(W - 0.026, H - 0.020, 0.005, 3)
    rig.add(slab(outline, 0.0010, 0, [window[::-1]]).at(0, FEET + H / 2, FRONT - 0.0002), "gloss")
    pane.add(slab(outline, 0.0036, 0.0008, back=False).at(0, FEET + H / 2, FRONT + 0.0010), "glass")
    for sx in (-1, 1):
        for sy in (-1, 1):
            for part in screw(0.0066, 0.0062):
                rig.add(part.at(sx * (W / 2 - 0.0150), FEET + H / 2 + sy * (H / 2 - 0.0150), FRONT + 0.0046), "graphite")
    return [*nodes, pane]
