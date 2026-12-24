"""What stands on the desk: two displays, a lamp, two mice, a controller on its dock and a pair of in-ears."""
from math import cos, pi, sin, tau

import numpy as np

from kit import (Node, Shape, box, capsule, circle, curve, dice, drape, ellipsoid, join, lathe, quad, ring, rod, rounded,
                 sculpt, slab, smax, smin, soften, text, tube, twist)

SCREEN_X = -0.13


def monitor():
    """LG 27GL850: a flat 27 inch panel with thin borders, on a square foot."""
    node = Node("monitor", (SCREEN_X, 0.0, -0.165), (0.0, 0.03, 0.0), tile=0.2)
    w, h, y = 0.6140, 0.3630, 0.3520
    node.add(slab(rounded(w, h, 0.004, 3), 0.0150, 0.0010).at(0, y, 0), "black")
    node.add(slab(rounded(w - 0.003, h - 0.003, 0.003, 2), 0.0016, 0.0004).at(0, y, 0.0150), "gloss")
    node.add(box(w, 0.0165, 0.0050, 0.0008).at(0, y - h / 2 + 0.0082, 0.0148), "matte")
    node.add(rod(0.0036, 0.0002, 28).rot(x=pi / 2).at(-0.0062, y - h / 2 + 0.0082, 0.0174), "print", (0.55, 0.55, 0.58))
    node.add(text("LG", 0.0058, 0.0003).at(0.0040, y - h / 2 + 0.0082, 0.0175), "print", (0.55, 0.55, 0.58))
    # The back swells round the electronics
    node.add(slab(rounded(0.420, 0.240, 0.030, 6), 0.034, 0.010).at(0, y - 0.020, -0.034), "black")
    node.add(ring(0.055, 0.0022, 64, 6).at(0, y - 0.02, -0.0345), "led", (0.10, 0.02, 0.10))
    # Neck and foot
    node.add(slab(rounded(0.078, 0.046, 0.006, 4), 0.300, 0.0015).rot(x=-pi / 2).at(0, 0.0095, -0.058), "matte")
    node.add(box(0.110, 0.100, 0.030, 0.004).at(0, y - 0.03, -0.045), "matte")
    node.add(slab(rounded(0.292, 0.232, 0.004, 3), 0.0095, 0.0012).rot(x=-pi / 2).at(0, 0, 0.004), "satin")
    screen = Node("screen", (0, y + 0.0070, 0.01675), parent=node).add(quad(0.5968, 0.3357), "screen")
    return [node, screen]


def strip():
    """The 1920 by 720 bar display. It leans back in the shadow of the monitor, on a wedge of folded steel."""
    node = Node("strip", (SCREEN_X, 0.0, -0.008), (0.0, 0.03, 0.0), tile=0.2)
    lean = -0.56
    w, h = 0.3080, 0.1180
    body = lambda shape: shape.rot(x=lean).at(0, 0.0085, 0.050)
    node.add(body(slab(rounded(w, h, 0.0060, 5), 0.0075, 0.0016).at(0, h / 2, -0.0085)), "graphite", (0.6, 0.6, 0.65))
    node.add(body(slab(rounded(w - 0.0016, h - 0.0016, 0.0052, 5), 0.0012, 0.0004).at(0, h / 2, -0.0010)), "gloss")
    side = soften([(0.044, 0.0), (0.052, 0.0), (0.050, 0.0120), (-0.0080, 0.1010), (-0.0140, 0.0980), (0.030, 0.0060), (-0.030, 0.0060), (-0.030, 0.0)], 0.0015, 2)
    for x in (-0.105, 0.105):
        node.add(slab(side, 0.0040, 0.0006).rot(y=-pi / 2).at(x + 0.002, 0.0, -0.0040), "gunmetal")
    node.add(tube(curve([(0.120, 0.030, 0.008), (0.135, 0.012, -0.012), (0.140, 0.0030, -0.050), (0.120, 0.0030, -0.110), (0.110, 0.0030, -0.200)], 30), 0.0019, 8), "rubber")
    glow = Node("strip-screen", (0, 0.0085 + h / 2 * cos(lean) + 0.0004 * -sin(lean), 0.050 + h / 2 * sin(lean) + 0.0005), (lean, 0.0, 0.0), node)
    glow.add(quad(0.2992, 0.1122), "screen")
    return [node, glow]


def lamp():
    """An articulated task lamp at the left end. Its warm disc is the one the studio lamp mood turns up."""
    node = Node("lamp", (-0.770, 0.0, -0.250), (0.0, 0.75, 0.0), tile=0.2)
    node.add(lathe([(0.074, 0), (0.0755, 0.0015), (0.0755, 0.0120), (0.0735, 0.0140), (0.016, 0.0160), (0.012, 0.0400), (0, 0.0400)], 64), "matte", (1.6, 1.6, 1.6))
    foot, elbow, wrist = np.array([0, 0.046, 0.0]), np.array([0, 0.335, -0.120]), np.array([0, 0.440, 0.205])
    across = np.array([1.0, 0, 0])
    # Twin rods on each arm, springs on the lower one, a brass pin at every joint
    for a, b in ((foot, elbow), (elbow, wrist)):
        way = (b - a) / np.linalg.norm(b - a)
        side = np.cross(way, across)
        for s in (-1, 1):
            node.add(tube(np.linspace(a, b, 8) + side * s * 0.0085, 0.0034, 10), "matte", (1.8, 1.8, 1.8))
        for t in (0.10, 0.90):
            at = a + (b - a) * t
            node.add(box(0.0090, 0.0260, 0.0100, 0.0015).rot(x=np.arctan2(way[2], way[1])).rot(x=pi / 2).at(*at), "matte", (1.8, 1.8, 1.8))
    way = (elbow - foot) / np.linalg.norm(elbow - foot)
    for s in (-1, 1):
        line = foot + np.outer(np.linspace(0.06, 0.46, 14), elbow - foot) + across * s * 0.0130
        node.add(tube(line[[0, -1]], 0.0009, 6), "steel")
        node.add(twist(line[2:-2], 0.0030, 1, 0.0034, 5, 7), "steel")
    for at in (foot, elbow, wrist):
        node.add(rod(0.0110, 0.0240, 28, 0.0020).rot(z=pi / 2).at(0.0120, at[1], at[2]), "brass")
        node.add(rod(0.0065, 0.0320, 20, 0.0010).rot(z=pi / 2).at(0.0160, at[1], at[2]), "gunmetal")
    # The shade hangs from the wrist and looks down at the notebook
    head = lambda shape: shape.rot(x=-0.30).at(wrist[0], wrist[1] - 0.012, wrist[2] + 0.010)
    shade = [(0.0660, -0.0860), (0.0665, -0.0840), (0.0560, -0.0480), (0.0400, -0.0240), (0.0280, -0.0150), (0.0265, 0.0100), (0.0230, 0.0140), (0, 0.0145)]
    node.add(head(lathe(shade, 64)), "matte", (1.8, 1.8, 1.8))
    node.add(head(lathe([(0, -0.0300), (0.0360, -0.0300), (0.0530, -0.0490), (0.0640, -0.0850), (0.0660, -0.0860)], 64)), "white", (0.8, 0.76, 0.70))
    node.add(head(lathe([(0, -0.0700), (0.0160, -0.0660), (0.0240, -0.0520), (0.0200, -0.0380), (0.0120, -0.0300)], 32)), "bulb")
    return [node]


def clutter():
    """What a day at this desk leaves behind."""
    node = Node("clutter", tile=0.12)
    # Notebook with a band, and a pen across it
    note = lambda shape: shape.rot(y=0.34).at(-0.700, 0.0004, 0.150)
    node.add(note(box(0.148, 0.0030, 0.210, 0.0008).at(0, 0.0015, 0)), "leather", (1.7, 1.5, 1.4))
    node.add(note(box(0.142, 0.0110, 0.204, 0.0006).at(0.001, 0.0085, 0)), "print", (0.78, 0.74, 0.66))
    node.add(note(box(0.148, 0.0026, 0.210, 0.0008).at(0, 0.0152, 0)), "leather", (1.7, 1.5, 1.4))
    node.add(note(box(0.0060, 0.0006, 0.211, 0.0002).at(0.0560, 0.0168, 0)), "print", (0.42, 0.10, 0.05))
    pen = lambda shape: shape.rot(x=pi / 2).rot(y=-0.75).at(-0.735, 0.0217, 0.090)
    node.add(pen(lathe([(0.0006, 0), (0.0036, 0.0120), (0.0046, 0.0180), (0.0046, 0.1240), (0.0040, 0.1270), (0, 0.1270)], 20)), "brass")
    node.add(pen(box(0.0022, 0.0360, 0.0012, 0.0004).at(0, 0.1060, -0.0054)), "steel")
    # Coffee, on a cork coaster
    x, z = -0.560, -0.075
    node.add(rod(0.0480, 0.0050, 48, 0.0010).at(x, 0.0002, z), "print", (0.36, 0.23, 0.13))
    cup = [(0.0300, 0.0052), (0.0360, 0.0075), (0.0400, 0.0200), (0.0405, 0.0880), (0.0392, 0.0895), (0.0376, 0.0880), (0.0372, 0.0760)]
    node.add(lathe(cup, 56).at(x, 0, z), "print", (0.10, 0.12, 0.13))
    node.add(lathe([(0.0374, 0.0770), (0, 0.0772)], 40).at(x, 0, z), "gloss", (3.4, 1.8, 1.0))
    grip = curve([(0.0390, 0.0730, 0), (0.0600, 0.0720, 0), (0.0670, 0.0500, 0), (0.0580, 0.0290, 0), (0.0392, 0.0260, 0)], 22)
    node.add(tube(grip, 0.0050, 10, flat=1.3).rot(y=0.7).at(x, 0, z), "print", (0.10, 0.12, 0.13))
    # The router: a white tower that tapers, with one small light
    tower = lambda y: 0.034 + 0.012 * (1 - y / 0.215)
    levels = [(0.0, 0.92), (0.004, 1.0), (0.100, 1.0), (0.205, 1.0), (0.215, 0.90)]
    rings = [np.column_stack([o[:, 0], np.full(len(o), y), -o[:, 1]]) for y, k in levels for o in [rounded(2 * tower(y) * k, 2 * tower(y) * k, 0.018 * k, 6)]]
    n = len(rings[0])
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(rings) - 1) for i in range(n)]
    node.add(Shape(np.concatenate(rings), [*f, tuple(range((len(rings) - 1) * n, len(rings) * n))]).rot(y=0.4).at(0.440, 0, -0.300), "white", (0.92, 0.92, 0.92))
    node.add(rod(0.0016, 0.0006, 12).rot(x=pi / 2).at(0, 0.150, 0.0382).rot(y=0.4).at(0.440, 0, -0.300), "led", (0.5, 0.75, 1.0))
    # A snap pouch for the in-ears
    pouch = lambda shape: shape.rot(y=-0.45).at(0.790, 0.0002, 0.235)
    flap = soften([(-0.052, -0.038), (0.052, -0.038), (0.052, 0.036), (-0.052, 0.036)], 0.012, 5)
    node.add(pouch(slab(flap, 0.0170, 0.0070).rot(x=-pi / 2)), "leather", (3.6, 2.2, 1.5))
    lid = soften([(-0.0522, -0.006), (0.0, -0.022), (0.0522, -0.006), (0.0522, 0.0364), (-0.0522, 0.0364)], [0.006, 0.02, 0.006, 0.012, 0.012], 5)
    node.add(pouch(slab(lid, 0.0022, 0.0010).rot(x=-pi / 2).at(0, 0.0164, 0)), "leather", (3.9, 2.4, 1.6))
    node.add(pouch(lathe([(0.0056, 0), (0.0056, 0.0012), (0.0044, 0.0020), (0, 0.0022)], 24).at(0, 0.0184, 0.0100)), "brass")
    return node


# --- Mice -----------------------------------------------------------------------------------------

def mouse(length, height, half, waist, grooves):
    """A distance function for a mouse shell. The buttons point to -z. `t` runs from the nose to the palm."""
    at, up = np.array(height).T
    way, out = np.array(half).T

    def distance(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        t = np.clip(z / length + 0.5, 0, 1)
        top = np.interp(t, np.linspace(0, 1, 200), smooth(at, up))
        side = np.interp(t, np.linspace(0, 1, 200), smooth(way, out))
        side = side * (1 - waist * np.exp(-((y - 0.0105) / 0.0090) ** 2) * np.exp(-((t - 0.42) / 0.26) ** 2))
        ends = np.maximum(np.abs(z) - length / 2, 0)
        q = (np.abs(x) / side) ** 2.7 + (np.maximum(y, 0) / top) ** 2.5
        body = (q ** (1 / 2.6) - 1) * np.minimum(top, side) * 0.8 + ends
        body = smax(body, 0.0012 - y, 0.0024)
        for near, depth in grooves:
            body = body + depth * np.exp(-(near(x, y, z, t) / 0.00042) ** 2) * (y > 0.004)
        return body
    return distance


def smooth(at, value):
    """Monotone-enough interpolation through a few hand-placed stations."""
    path = curve(np.stack([at, np.asarray(value) * 20, np.zeros(len(at))], 1), 400)
    order = np.maximum.accumulate(path[:, 0])
    return np.interp(np.linspace(0, 1, 200), order, path[:, 1] / 20)


def wheel(node, y, z, tone=(0.5, 0.5, 0.55)):
    groove = circle(1, 60) * (0.0108 * (1 - 0.035 * (np.arange(60) % 2)))[:, None]
    node.add(slab(groove, 0.0066, 0.0010).rot(y=pi / 2).at(-0.0033, y, z), "rubber")
    for x in (-0.0034, 0.0030):
        node.add(slab(circle(0.0088, 40), 0.0005, 0.0001).rot(y=pi / 2).at(x, y, z), "steel", tone)


def superlight():
    node = Node("superlight", (0.335, 0.0032, 0.150), (0.0, 0.10, 0.0), tile=0.05)
    length = 0.125
    grooves = [(lambda x, y, z, t: np.where(t < 0.43, np.abs(np.abs(x) - 0.0052), 1), 0.0007),
               (lambda x, y, z, t: np.where(np.abs(x) > 0.0050, np.abs(t - 0.43 - 0.018 * (np.abs(x) / 0.03) ** 2) * length, 1), 0.0006),
               (lambda x, y, z, t: np.where(t < 0.60, np.abs(y - 0.0168 - 0.0085 * np.clip(t, 0, 0.6)), 1), 0.0006)]
    shell = mouse(length, [(0, .0070), (.03, .0150), (.12, .0215), (.30, .0305), (.46, .0368), (.60, .0396), (.74, .0378), (.87, .0285), (.95, .0180), (1, .0060)],
                  [(0, .0130), (.03, .0232), (.12, .0292), (.32, .0296), (.52, .0304), (.74, .0318), (.87, .0288), (.95, .0212), (1, .0080)], 0.10, grooves)
    node.add(sculpt(shell, (-0.036, -0.001, -0.066), (0.036, 0.043, 0.066), 0.00052, 11000), "white")
    # The slot for the wheel, sunk into the middle strip
    node.add(drape(dice(quad(0.0088, 0.0300).rot(x=-pi / 2).at(0, 0.05, -0.0385), 0.004), shell, 0.00010), "ink")
    wheel(node, 0.0198, -0.0385)
    node.add(drape(dice(quad(0.0017, 0.0017).rot(x=-pi / 2).at(0, 0.05, -0.0170), 0.001), shell, 0.0002), "led", (0.10, 0.60, 1.0))
    arc = [(0.0062 * cos(a), 0.0062 * sin(a)) for a in np.linspace(0.62, tau - 0.35, 30)]
    inner = [(0.0040 * cos(a), 0.0040 * sin(a)) for a in np.linspace(tau - 0.35, 0.62, 30)]
    logo = join(slab(np.array(arc + inner), 0.0001), box(0.0052, 0.0021, 0.0001, 0.00001).at(0.0036, -0.0002, 0.0001))
    node.add(drape(dice(logo.rot(x=-pi / 2).at(0, 0.06, 0.022), 0.0025), shell, 0.00012), "gunmetal")
    # Grip tape on both flanks, printed with marker patterns
    for side in (-1, 1):
        outline = soften([(-0.0330, 0.0046), (0.0300, 0.0046), (0.0345, 0.0110), (0.0265, 0.0176), (0.0040, 0.0158), (-0.0180, 0.0150), (-0.0330, 0.0132)], 0.003, 3)
        flat = dice(slab(outline if side > 0 else outline[::-1], 0.0001, back=False), 0.0030)
        sheet = Shape(np.stack([np.full(len(flat.v), side * 0.045), flat.v[:, 1], flat.v[:, 0]], 1), flat.f)
        sheet = drape(sheet, shell, 0.00045, (side, 0, 0))
        corners = sheet.v[np.concatenate([np.array(face) for face in sheet.f])]
        sheet.uv = corners[:, [2, 1]] / 0.052
        node.add(facing(sheet, (side, 0, 0)), "grip")
        for z, w in ((-0.0135, 0.0165), (0.0060, 0.0175)):
            button = slab(rounded(w, 0.0050, 0.0022, 4), 0.0001, back=False)
            button = dice(button, 0.003)
            cap = Shape(np.stack([np.full(len(button.v), -0.045), button.v[:, 1] + 0.0208, button.v[:, 0] + z], 1), button.f)
            if side < 0:
                node.add(facing(drape(cap, shell, 0.0008, (-1, 0, 0)), (-1, 0, 0)), "white", (0.92, 0.92, 0.95))
    return node


def facing(shape, way):
    """Flip any face that looks away from `way`."""
    way = np.array(way, float)
    faces, uv, at = [], [], 0
    for face in shape.f:
        a, b, c = shape.v[list(face[:3])]
        good = np.cross(b - a, c - a) @ way >= 0
        faces.append(face if good else tuple(reversed(face)))
        if shape.uv is not None:
            part = shape.uv[at:at + len(face)]
            uv.append(part if good else part[::-1])
            at += len(face)
    return Shape(shape.v, faces, np.concatenate(uv) if uv else None)


def viper():
    """The second mouse stands nose up on its charging puck beside the case."""
    node = Node("viper", (0.392, 0.0, -0.125), (0.0, -0.10, 0.0), tile=0.05)
    length = 0.1265
    grooves = [(lambda x, y, z, t: np.where(t < 0.40, np.abs(np.abs(x) - 0.0058 - 0.004 * t), 1), 0.0008),
               (lambda x, y, z, t: np.abs(t - 0.40 + 0.10 * np.abs(x) / 0.03) * length, 0.0007),
               (lambda x, y, z, t: np.where(t > 0.38, np.abs(np.abs(x) - 0.0200 - 0.012 * np.abs(t - 0.66)), 1), 0.0006)]
    shell = mouse(length, [(0, .0100), (.03, .0165), (.14, .0230), (.32, .0310), (.50, .0368), (.62, .0378), (.76, .0350), (.89, .0255), (.96, .0160), (1, .0060)],
                  [(0, .0200), (.03, .0275), (.12, .0300), (.34, .0272), (.52, .0270), (.72, .0305), (.87, .0290), (.95, .0225), (1, .0100)], 0.07, grooves)
    pose = lambda shape: shape.rot(x=pi / 2 - 0.36).at(0, 0.0835, -0.004)
    node.add(pose(sculpt(shell, (-0.036, -0.001, -0.067), (0.036, 0.041, 0.067), 0.00055, 9000)), "white")
    node.add(pose(drape(dice(quad(0.0094, 0.0290).rot(x=-pi / 2).at(0, 0.05, -0.0400), 0.004), shell, 0.0001)), "ink")
    small = Node("tmp")
    wheel(small, 0.0205, -0.0400, (0.35, 0.36, 0.38))
    for shape, material, tint in small.parts:
        node.add(pose(shape), material, tint)
    # Three curling strokes
    strokes = []
    for k in range(3):
        a = k * tau / 3 + pi / 2
        line = curve([(0.0008, 0, 0), (0.0030, 0.0014, 0), (0.0040, 0.0040, 0), (0.0026, 0.0068, 0), (0.0044, 0.0088, 0)], 14)
        strokes.append(tube(line, np.linspace(0.00115, 0.00045, 14), 4, flat=0.05).rot(z=a))
    mark = join(*strokes)
    node.add(pose(drape(dice(mark.rot(x=-pi / 2).at(0, 0.055, 0.0230), 0.003), shell, 0.00015)), "graphite")
    puck = lathe([(0.0265, 0), (0.0275, 0.0012), (0.0262, 0.0095), (0.0235, 0.0118), (0, 0.0118)], 56).scale(1, 1, 1.05)
    node.add(puck.at(0, 0, 0.004), "white", (0.95, 0.95, 0.98))
    node.add(box(0.030, 0.030, 0.012, 0.003).rot(x=-0.36).at(0, 0.0200, -0.0085), "white", (0.92, 0.92, 0.95))
    node.add(ring(0.0268, 0.0006, 56, 5).rot(x=pi / 2).at(0, 0.0014, 0.004), "led", (0.12, 0.45, 0.30))
    return node


# --- Controller -----------------------------------------------------------------------------------

def pad(p):
    """The controller's body, lying on its back: x right, y out of the face, z towards the player."""
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    lobe = ellipsoid(q, (0.0440, -0.0010, -0.0060), (0.0330, 0.0195, 0.0330))
    middle = ellipsoid(q, (0.0, -0.0020, -0.0060), (0.0560, 0.0170, 0.0310))
    grip = capsule(q, (0.0540, -0.0060, 0.0060), (0.0650, -0.0150, 0.0560), 0.0212, 0.0150)
    shoulder = capsule(q, (0.0100, -0.0030, -0.0290), (0.0480, -0.0040, -0.0300), 0.0092, 0.0098)
    body = smin(smin(smin(lobe, middle, 0.016), grip, 0.018), shoulder, 0.010)
    # The face is one shallow plane that rolls off into the grips.
    face = q[..., 1] - 0.0136 + 0.10 * np.maximum(q[..., 2] - 0.004, 0) + 0.9 * np.maximum(q[..., 0] - 0.050, 0) ** 1.5
    body = smax(body, face, 0.0075)
    seam = np.abs(q[..., 1] + 0.0040 + 0.10 * np.maximum(q[..., 2], 0))
    return body + 0.0006 * np.exp(-(seam / 0.0005) ** 2)


def controller():
    """GameSir G7 Pro, Zenless Zone Zero edition, resting on the charging stand that came with it."""
    node = Node("controller", (0.268, 0.0, -0.090), (0.0, 0.16, 0.0), tile=0.05)
    pose = lambda shape: shape.rot(x=0.96).at(0, 0.0700, 0.0030)
    put = lambda shape, material, tint=(1, 1, 1): node.add(pose(shape), material, tint)
    put(sculpt(pad, (-0.090, -0.034, -0.046), (0.090, 0.022, 0.076), 0.00075, 15000), "satin", (1.5, 1.5, 1.7))

    def sheet(outline, material, tint=(1, 1, 1), lift=0.00055):
        flat = dice(slab(np.asarray(outline), 0.0001, back=False), 0.0050)
        laid = Shape(np.stack([flat.v[:, 0], np.full(len(flat.v), 0.03), -flat.v[:, 1]], 1), flat.f)
        put(facing(drape(laid, pad, lift), (0, 1, 0)), material, tint)

    # The faceplate: smoked plastic, crossed by broad matt bands on the slant
    plate = soften([(-0.060, 0.0215), (-0.046, 0.0300), (0.046, 0.0300), (0.060, 0.0215), (0.0665, 0.004), (0.0560, -0.0145), (0.0360, -0.0290),
                    (0.0240, -0.0330), (-0.0240, -0.0330), (-0.0360, -0.0290), (-0.0560, -0.0145), (-0.0665, 0.004)][::-1], 0.006, 4)
    sheet(plate, "smoke", (0.55, 0.55, 0.62), 0.00035)
    sheet(soften([(-0.0600, 0.0170), (-0.0480, 0.0282), (-0.0330, 0.0282), (-0.0600, -0.0060)][::-1], 0.002, 3), "smoke", (2.6, 2.5, 2.7))
    sheet(soften([(-0.0280, 0.0285), (-0.0130, 0.0285), (-0.0480, -0.0200), (-0.0560, -0.0110)][::-1], 0.002, 3), "smoke", (3.0, 2.9, 3.0))
    sheet(soften([(0.0050, 0.0040), (0.0140, 0.0040), (-0.0135, -0.0310), (-0.0225, -0.0310)][::-1], 0.002, 3), "smoke", (2.4, 2.3, 2.5))

    face = 0.0136
    up = lambda shape, x, z, y=face: shape.at(x, y, -z)
    for x, z in ((-0.0420, 0.0075), (0.0235, -0.0130)):
        put(up(lathe([(0.0122, -0.002), (0.0122, 0.0012), (0.0112, 0.0022), (0.0100, 0.0016), (0.0094, -0.0030)], 56), x, z), "orange")
        put(up(lathe([(0.0098, -0.0020), (0.0078, 0.0020), (0.0050, 0.0040), (0.0050, 0.0075), (0.0086, 0.0088), (0.0093, 0.0102), (0.0090, 0.0116), (0.0076, 0.0118),
                      (0.0058, 0.0108), (0, 0.0104)], 48), x, z), "rubber")
    # The round directional plate with its engraved star
    x, z = -0.0235, -0.0130
    put(up(lathe([(0.0112, -0.001), (0.0112, 0.0018), (0.0104, 0.0027), (0.0098, 0.0027), (0.0092, 0.0020), (0, 0.0014)], 56), x, z), "silver")
    for a in (0.0, pi / 2 + 0.45, pi / 2 - 0.45):
        put(up(box(0.0170, 0.0005, 0.0012, 0.0002).rot(y=a), x, z, face + 0.0019), "graphite")
    for k, letter in enumerate("BYXA"):
        a = k * pi / 2
        bx, bz = 0.0440 + 0.0098 * cos(a), 0.0105 + 0.0098 * sin(a)
        put(up(lathe([(0.0044, -0.001), (0.0044, 0.0030), (0.0038, 0.0038), (0, 0.0040)], 32), bx, bz), "silver")
        put(up(text(letter, 0.0040, 0.0003).rot(x=-pi / 2), bx, bz, face + 0.0041), "ink")
    put(up(lathe([(0.0062, -0.001), (0.0062, 0.0010), (0.0056, 0.0016), (0, 0.0018)], 40), 0.0, 0.0205), "white")
    for a in (pi / 4, -pi / 4):
        put(up(box(0.0088, 0.0003, 0.0013, 0.0001).rot(y=a), 0.0, 0.0205, face + 0.0019), "ink")
    for x, z in ((-0.0140, 0.0118), (0.0140, 0.0118), (0.0, 0.0060)):
        put(up(slab(rounded(0.0066, 0.0038, 0.0019, 5), 0.0016, 0.0004).rot(x=-pi / 2), x, z, face - 0.0002), "satin")
    put(up(text("GAMESIR", 0.0036, 0.0002, spacing=1.12).rot(x=-pi / 2), 0.0370, -0.0262, face + 0.0004), "print", (0.55, 0.55, 0.60))

    # Shoulder buttons and triggers
    for side in (-1, 1):
        put(sculpt(lambda p: smax(capsule(p, (side * 0.026, 0.0010, -0.0345), (side * 0.060, -0.0030, -0.0285), 0.0068, 0.0062), -p[..., 1] - 0.0055, 0.001),
                   (-0.075, -0.010, -0.048), (0.075, 0.012, -0.016), 0.0011, 900), "gloss", (2, 2, 2.4))
        put(sculpt(lambda p: smin(capsule(p, (side * 0.044, -0.0100, -0.0300), (side * 0.052, -0.0160, -0.0440), 0.0092, 0.0068),
                                  capsule(p, (side * 0.036, -0.0160, -0.0440), (side * 0.058, -0.0160, -0.0420), 0.0050), 0.006),
                   (-0.075, -0.032, -0.058), (0.075, 0.004, -0.018), 0.0013, 900), "satin")
        # Orange facets, etched along the grip
        points = [(0.0655, -0.0080), (0.0525, -0.0140), (0.0720, -0.0200), (0.0555, -0.0280), (0.0735, -0.0345), (0.0590, -0.0410), (0.0730, -0.0490), (0.0585, -0.0550), (0.0670, -0.0620)]
        for i, j in [(k, k + 1) for k in range(8)] + [(k, k + 2) for k in range(7)]:
            a, b = np.array(points[i]) * [side, 1], np.array(points[j]) * [side, 1]
            line = np.stack([np.linspace(a[0], b[0], 9), np.full(9, 0.03), -np.linspace(a[1], b[1], 9)], 1)
            for _ in range(24):
                line[:, 1] -= pad(line) * 0.8
            if np.abs(pad(line)).max() < 0.002:
                put(tube(line, 0.00030, 4), "orange")

    # The stand: one folded slab with the game's initials on the front
    lip = soften([(0.040, 0.0), (0.0425, 0.010), (0.0160, 0.0560), (-0.0020, 0.0600), (-0.0400, 0.0200), (-0.0440, 0.0)][::-1], [0.002, 0.004, 0.010, 0.008, 0.01, 0.002][::-1], 6)[::-1]
    if np.cross(lip[1] - lip[0], lip[2] - lip[1]) < 0:
        lip = lip[::-1]
    side = slab(lip, 0.086, 0.0045).rot(y=-pi / 2).at(0.043, 0, 0)
    node.add(side.at(z=0.0060), "satin", (1.3, 1.3, 1.45))
    normal = np.arctan2(0.0425 - 0.0160, 0.0560 - 0.010)
    front = lambda shape: shape.rot(x=-normal).at(0, 0.0320, 0.0060 + 0.0302)
    node.add(front(text("ZZZ", 0.0108, 0.0009, spacing=0.78, shear=0.28)), "print", (0.85, 0.85, 0.88))
    return node


# --- In-ears --------------------------------------------------------------------------------------

def hull(points):
    import bmesh
    mesh = bmesh.new()
    for p in points:
        mesh.verts.new(p)
    result = bmesh.ops.convex_hull(mesh, input=mesh.verts)
    bmesh.ops.delete(mesh, geom=[g for g in result["geom_interior"] if isinstance(g, bmesh.types.BMVert)], context="VERTS")
    bmesh.ops.dissolve_limit(mesh, angle_limit=0.02, verts=mesh.verts[:], edges=mesh.edges[:])
    bmesh.ops.bevel(mesh, geom=mesh.edges[:], offset=0.00035, segments=1, affect="EDGES", profile=0.5)
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces[:])
    mesh.verts.index_update()
    out = Shape(np.array([v.co[:] for v in mesh.verts]), [tuple(v.index for v in f.verts) for f in mesh.faces])
    mesh.free()
    return out


def ears():
    """Truthear Hexa: faceted black shells on a braided silver lead."""
    node = Node("ears", (-0.505, 0.0, 0.120), tile=0.05)
    ends = []
    for side in (-1, 1):
        lean = 0.35 * side
        place = lambda shape: shape.scale(side, 1, 1).rot(x=-0.18, y=lean - 0.2, z=0.10 * side).at(side * 0.024, 0.0078, -0.012 * (side > 0))
        # The outer plate is the hexagon that gives them their name
        rim = np.array([(-0.0100, -0.0075), (0.0040, -0.0095), (0.0110, -0.0020), (0.0085, 0.0085), (-0.0040, 0.0105), (-0.0115, 0.0030)])
        base = np.array([(-0.0070, -0.0050), (0.0040, -0.0065), (0.0085, 0.0000), (0.0050, 0.0070), (-0.0050, 0.0070), (-0.0080, 0.0020)])
        body = [(x, 0.0040, z) for x, z in rim] + [(x, 0.0062, z) for x, z in rim * 0.86] + [(x, -0.0062, z) for x, z in base]
        node.add(place(hull(body)), "black", (0.7, 0.7, 0.75))
        for k in range(5):
            node.add(place(box(0.0140 - 0.0012 * abs(k - 2), 0.00024, 0.0005, 0.0001).rot(y=0.35).at(-0.0006 + k * 0.0004, 0.0063, -0.0046 + k * 0.0023)), "gunmetal")
        nozzle = lambda shape: shape.rot(x=1.95, z=0.35).at(0.0030, -0.0020, 0.0040)
        node.add(place(nozzle(rod(0.0030, 0.0085, 24, 0.0004))), "satin")
        tip = [(0.0032, 0.0040), (0.0052, 0.0048), (0.0062, 0.0066), (0.0060, 0.0092), (0.0046, 0.0122), (0.0028, 0.0136), (0.0020, 0.0132), (0.0018, 0.0100)]
        node.add(place(nozzle(lathe(tip, 32))), "gel")
        node.add(place(box(0.0052, 0.0040, 0.0066, 0.0010).rot(y=0.35).at(-0.0080, 0.0014, -0.0072)), "gel", (0.9, 0.9, 1.0))
        hook = curve([(-0.0090, 0.0020, -0.0100), (-0.0135, 0.0060, -0.0190), (-0.0060, 0.0085, -0.0290), (0.0065, 0.0070, -0.0270), (0.0125, 0.0010, -0.0150), (0.0135, -0.0040, 0.0000)], 30)
        loop = place(tube(hook, 0.00125, 8))
        node.add(loop, "gel", (1.1, 1.1, 1.2))
        ends.append(loop.v[-8:].mean(0))
    split = np.array([0.012, 0.0022, 0.092])
    for side, end in zip((-1, 1), ends):
        path = curve([end, end + [side * 0.004, -0.004, 0.014], split + [side * 0.014, -0.0005, -0.040], split + [side * 0.002, 0, -0.004]], 40)
        path[:, 1] = np.maximum(path[:, 1], 0.0011)
        node.add(tube(path, 0.00085, 7), "prism", (0.75, 0.75, 0.80))
    node.add(rod(0.0027, 0.013, 20, 0.0005).rot(x=pi / 2, y=0.15).at(split[0], 0.0028, split[2] - 0.004), "prism")
    # One loose coil, so that the lead stays out of the way
    a = np.linspace(-1.9, 1.75 * tau, 70)
    r = 0.0360 + 0.0032 * np.sin(a * 0.73 + 0.6)
    coil = np.stack([-0.0310 + r * np.cos(a) * 1.12, 0.0018 + 0.0016 * (a - a[0]) / tau, 0.1330 + r * np.sin(a)], 1)
    lead = curve(np.vstack([split + [0.001, 0.0005, 0.010], split + [0.006, 0.0, 0.028], coil[2:]]), 260)
    node.add(twist(lead, 0.00080, 2, 0.0068, 6, 8), "prism", (0.80, 0.80, 0.86))
    end, before = lead[-1], lead[-4]
    way = np.arctan2(*(end - before)[[0, 2]])
    node.add(rod(0.0030, 0.020, 24, 0.0005).rot(x=pi / 2, y=way).at(*end), "prism")
    node.add(rod(0.0017, 0.0140, 16, 0.0006).rot(x=pi / 2, y=way).at(*(end + 0.020 * np.array([sin(way), 0, cos(way)]))), "brass")
    return node


def mat():
    """WALLHACK VA-005: a sheet of black glass and its clipped white label."""
    node = Node("mat", (0.345, 0.0, 0.165), tile=0.4)
    w, d = 0.490, 0.420
    node.add(slab(rounded(w, d, 0.010, 6), 0.0030, 0.0006, back=False).rot(x=-pi / 2).at(0, 0.0002, 0), "satin", (0.75, 0.75, 0.85))
    label = np.array([(0, 0), (0.0905, 0), (0.0955, 0.0050), (0.0955, 0.0130), (0, 0.0130)])
    lay = lambda shape: shape.rot(x=-pi / 2).at(-w / 2 + 0.0180, 0.0033, -d / 2 + 0.0220)
    node.add(lay(slab(label, 0.0003, back=False)), "print")
    node.add(lay(text("WALLHACK", 0.0058, 0.0003, "LEFT").at(0.0045, 0.0065, 0.0004)), "ink")
    node.add(lay(text("VA-005", 0.0058, 0.0001, "LEFT").at(0.0520, 0.0065, 0.0004)), "ink")
    for k in range(3):
        node.add(lay(quad(0.0013, 0.0068).bend(lambda v: v + np.outer(v[:, 1] * 0.55, [1, 0, 0])).at(0.0822 + k * 0.0032, 0.0065, 0.0004)), "ink")
    return node


def make():
    return [*monitor(), *strip(), *lamp(), mat(), superlight(), viper(), controller(), ears(), clutter()]
