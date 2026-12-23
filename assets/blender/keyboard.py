"""NuPhy Halo65 HE: a silver milled case, white caps, and light that leaks out between them."""
from math import cos, pi, sin

import numpy as np

from kit import Node, Shape, box, curve, dice, join, quad, rod, rounded, slab, text, tube

U = 0.01905
#: Keys row by row: (code, legend, width). A negative width is a gap. Codes match KeyboardEvent.code.
ROWS = [
    [("Escape", "esc", 1), *((f"Digit{n}", n, 1) for n in "1234567890"), ("Minus", "-", 1), ("Equal", "=", 1), ("Backspace", "", 2), ("Delete", "del", 1)],
    [("Tab", "", 1.5), *((f"Key{c}", c, 1) for c in "QWERTYUIOP"), ("BracketLeft", "[", 1), ("BracketRight", "]", 1), ("Backslash", "\\", 1.5), ("End", "end", 1)],
    [("CapsLock", "", 1.75), *((f"Key{c}", c, 1) for c in "ASDFGHJKL"), ("Semicolon", ";", 1), ("Quote", "'", 1), ("Enter", "", 2.25), ("PageUp", "pg up", 1)],
    [("ShiftLeft", "", 2.25), *((f"Key{c}", c, 1) for c in "ZXCVBNM"), ("Comma", ",", 1), ("Period", ".", 1), ("Slash", "/", 1), ("ShiftRight", "", 1.75), ("ArrowUp", "up", 1), ("PageDown", "pg dn", 1)],
    [("ControlLeft", "ctrl", 1.25), ("MetaLeft", "win", 1.25), ("AltLeft", "alt", 1.25), ("Space", "", 6.25), ("AltRight", "alt", 1.25), ("Fn", "fn", 1.25), ("", "", -0.5),
     ("ArrowLeft", "left", 1), ("ArrowDown", "down", 1), ("ArrowRight", "right", 1)],
]
#: The sculpted profile: height and tilt of each row's crown.
PROFILE = [(0.0104, 0.115), (0.0094, 0.065), (0.0088, 0.010), (0.0090, -0.055), (0.0090, -0.055)]
#: Keys that carry a brush stroke in place of a word: (angle, sweep, weight)
BRUSH = {"Backspace": 0, "Tab": 1, "CapsLock": 2, "Enter": 3, "ShiftLeft": 4, "ShiftRight": 5, "ControlLeft": 6, "MetaLeft": 7, "AltLeft": 8, "AltRight": 9, "Fn": 10}
PLATE = 0.0135


def footprint(w, d, r, xs):
    """A rounded rectangle whose back and front edges share their x stations, so quads can span the crown."""
    x = np.concatenate([w / 2 - r + r * np.cos(np.linspace(0, pi / 2, 4)), xs * (w / 2 - r), -(w / 2 - r) - r * np.sin(np.linspace(0, pi / 2, 4))])
    y = d / 2 - r + r * np.sqrt(np.clip(1 - (np.maximum(np.abs(x) - (w / 2 - r), 0) / r) ** 2, 0, 1))
    return np.concatenate([np.column_stack([x, y]), np.column_stack([x, -y])[::-1]])


def cap(width, row):
    """One keycap standing on y = 0. The crown is a shallow dish across its width."""
    height = PROFILE[row][0]
    w, d = width * U - 0.0011, U - 0.0011
    levels = [(0.0, 0.0, 0.0016), (0.0030, 0.00035, 0.0018), (height * 0.72, 0.0014, 0.0024), (height - 0.0007, 0.0019, 0.0030), (height, 0.0026, 0.0028)]
    xs, v, f = np.linspace(1, -1, 7)[1:-1], [], []
    for y, inn, r in levels:
        outline = footprint(w - 2 * inn, d - 2 * inn, r, xs)
        # The front leans in less than the back, as moulded caps do
        v.append(np.column_stack([outline[:, 0], np.full(len(outline), y), -outline[:, 1] - 0.0008 * (y / height)]))
    n = len(v[0])
    for k in range(len(levels) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    base = (len(levels) - 1) * n
    for i in range(n // 2 - 1):
        f.append((base + i, base + i + 1, base + n - 2 - i, base + n - 1 - i))
    return Shape(np.concatenate(v), f).bend(lambda p: crown(p, width, row))


def crown(p, width, row):
    height, tilt = PROFILE[row]
    share = np.clip((p[:, 1] - height * 0.6) / (height * 0.4), 0, 1)
    dish = 0.00042 * (1 - np.clip(np.abs(p[:, 0]) / (width * U / 2 - 0.0022), 0, 1) ** 2)
    p[:, 1] += share * (tilt * p[:, 2] - dish)
    return p


def legend(code, words, width, row):
    """Drawn flat, then laid onto the crown."""
    height = PROFILE[row][0]
    left, up = -width * U / 2 + 0.0048, 0.0036
    if code in BRUSH:
        flat = stroke(BRUSH[code], width)
    elif code.startswith("Arrow"):
        turn = {"up": 0, "left": pi / 2, "down": pi, "right": -pi / 2}[words]
        flat = Shape(np.array([(-0.0014, -0.0009, 0), (0.0014, -0.0009, 0), (0, 0.0013, 0)]), [(0, 1, 2)]).rot(z=turn).at(left + 0.0008, up, 0)
    elif code.startswith("Digit") or len(words) == 1:
        flat = text(words, 0.0030, 0.02, "LEFT").at(left, up, 0)
    elif words:
        flat = text(words, 0.0017, 0.015, "LEFT").at(left, up, 0)
    else:
        return None
    flat = dice(flat, 0.0045)
    lay = np.column_stack([flat.v[:, 0], np.full(len(flat.v), height), -flat.v[:, 1] - 0.0008])
    return Shape(crown(lay, width, row) + [0, 0.00010, 0], flat.f)


def stroke(seed, width):
    """A dry brush: a heavy pass that thins out and splits into hairs."""
    rng = np.random.default_rng(seed + 40)
    reach = min(width * U * 0.5 - 0.0046, 0.0150)
    start = np.array([-reach * 0.9, -0.0022 + 0.002 * rng.random()])
    bow = (rng.random() - 0.35) * 0.0050
    parts = []
    hairs = 9
    for k in range(hairs):
        s = (k / (hairs - 1) - 0.5) * 2
        x = np.linspace(0, 1, 16)
        first, last = 0.10 * rng.random() * abs(s), 1 - 0.42 * rng.random() * (0.3 + abs(s))
        x = first + (last - first) * x
        px = start[0] + x * reach * 1.8
        py = start[1] + 0.0040 * x + bow * np.sin(x * pi) + s * 0.00215 * (1 - 0.35 * x)
        half = 0.00040 * (np.sin(np.clip(np.linspace(0.02, 0.98, 16), 0, 1) * pi) ** 0.35) * (1.15 - 0.55 * np.linspace(0, 1, 16) * rng.random())
        v = np.concatenate([np.column_stack([px, py - half, np.zeros(16)]), np.column_stack([px, py + half, np.zeros(16)])])
        parts.append(Shape(v, [(i, i + 1, 16 + i + 1, 16 + i) for i in range(15)]))
    return join(*parts)


def case():
    node = Node("keyboard", (-0.135, 0.0, 0.205), (0.0, 0.03, 0.0), tile=0.1)
    w, d = 16 * U + 0.0150, 5 * U + 0.0270
    tilt = 0.075
    lean = lambda shape: shape.rot(x=tilt).at(0, 0.0062, 0)
    outer = rounded(w, d, 0.0100, 6)
    well = rounded(16 * U + 0.0016, 5 * U + 0.0016, 0.0028, 3, 0, -0.0055)
    flat = lambda shape: lean(shape.rot(x=-pi / 2))
    node.add(flat(slab(outer, 0.0215, 0.0014, [well[::-1]])), "silver", (1.25, 1.25, 1.27))
    # Lower half: a ribbed belt under the milled frame
    for k in range(4):
        node.add(flat(slab(rounded(w + 0.0014, d + 0.0014, 0.0107, 6), 0.0016, 0.0006).at(z=0.0014 + k * 0.0029)), "silver", (0.95, 0.95, 0.98))
    node.add(flat(slab(rounded(16 * U + 0.0014, 5 * U + 0.0014, 0.0028, 3, 0, -0.0055), 0.0010).at(z=PLATE - 0.0045)), "white", (0.75, 0.75, 0.80))
    node.add(flat(text("HALO65-HE", 0.0042, 0.02, spacing=1.05).at(-w / 2 + 0.034, d / 2 - 0.0066, 0.02155)), "graphite")
    node.add(flat(quad(0.0125, 0.0030).at(w / 2 - 0.030, d / 2 - 0.0066, 0.02156)), "led", (0.25, 0.30, 1.0))
    for x in (-w / 2 + 0.03, w / 2 - 0.03):
        node.add(rod(0.0050, 0.0140, 20, 0.0005).at(x, 0, -d / 2 + 0.016), "rubber")
        node.add(rod(0.0050, 0.0040, 20, 0.0005).at(x, 0, d / 2 - 0.014), "rubber")
    # The cable leaves from the back left and drops behind the desk
    start = np.array([-w / 2 + 0.040, 0.0150, -d / 2 - 0.0010])
    node.add(box(0.0110, 0.0068, 0.0200, 0.0018).at(start[0], start[1] + 0.0002, start[2] - 0.0085), "mint")
    path = curve([start + [0, 0, -0.018], start + [0, -0.003, -0.034], start + [-0.010, -0.0125, -0.075], start + [-0.060, -0.0125, -0.150], start + [-0.115, -0.0125, -0.260], start + [-0.105, -0.0125, -0.440], start + [-0.105, -0.055, -0.468], start + [-0.105, -0.28, -0.470]], 90)
    node.add(tube(path, 0.0019, 8, 0.02), "mint")
    # Light under the caps, one patch per key so that the page can ripple it
    glow = Node("keyglow", parent=node, tile=0.1)
    glow.add(flat(quad(16 * U, 5 * U).at(0, -0.0055, PLATE - 0.0033)), "keyglow")
    return node, glow, lean


def make():
    node, glow, lean = case()
    nodes = [node, glow]
    for row, keys in enumerate(ROWS):
        x = -8 * U
        for code, words, width in keys:
            if width < 0:
                x -= width * U
                continue
            # The cap's own origin sits at the plate, so the page presses it by moving it down
            at = lean(Shape(np.array([[x + width * U / 2, PLATE, 0.0055 + (row - 2) * U]]), [])).v[0]
            key = Node(f"key-{code}", tuple(at), (0.075, 0.0, 0.0), node, tile=0.05)
            key.add(cap(width, row), "cap")
            mark = legend(code, words, width, row)
            if mark:
                key.add(mark, "ink")
            nodes.append(key)
            x += width * U
    return nodes
