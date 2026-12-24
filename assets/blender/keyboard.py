"""NuPhy Halo65 HE: a silver milled case, white caps, and light that leaks out between them."""
from math import pi

import numpy as np

from kit import Node, Shape, box, curve, dice, join, quad, rod, rounded, slab, text, tube

U = 0.01905
#: Keys row by row: (code, legend, width). A negative width is a gap. Codes match KeyboardEvent.code.
ROWS = [
    [("Escape", "Esc", 1), *((f"Digit{n}", n, 1) for n in "1234567890"), ("Minus", "-", 1), ("Equal", "=", 1), ("Backspace", "", 2), ("Delete", "Del", 1)],
    [("Tab", "", 1.5), *((f"Key{c}", c, 1) for c in "QWERTYUIOP"), ("BracketLeft", "[", 1), ("BracketRight", "]", 1), ("Backslash", "\\", 1.5), ("End", "End", 1)],
    [("CapsLock", "", 1.75), *((f"Key{c}", c, 1) for c in "ASDFGHJKL"), ("Semicolon", ";", 1), ("Quote", "'", 1), ("Enter", "", 2.25), ("PageUp", "PgUp", 1)],
    [("ShiftLeft", "", 2.25), *((f"Key{c}", c, 1) for c in "ZXCVBNM"), ("Comma", ",", 1), ("Period", ".", 1), ("Slash", "/", 1), ("ShiftRight", "", 1.75), ("ArrowUp", "up", 1), ("PageDown", "PgDn", 1)],
    [("ControlLeft", "", 1.25), ("MetaLeft", "", 1.25), ("AltLeft", "", 1.25), ("Space", "", 6.25), ("AltRight", "", 1.25), ("Fn", "Fn", 1.25), ("", "", -0.5),
     ("ArrowLeft", "left", 1), ("ArrowDown", "down", 1), ("ArrowRight", "right", 1)],
]
#: The sculpted profile: height and tilt of each row's crown.
PROFILE = [(0.0104, 0.115), (0.0094, 0.065), (0.0088, 0.010), (0.0090, -0.055), (0.0090, -0.055)]
#: Keys that carry marker strokes in place of a word.
MARKED = ("Backspace", "Tab", "CapsLock", "Enter", "ShiftLeft", "ShiftRight", "ControlLeft", "MetaLeft", "AltLeft", "AltRight")
#: What each symbol key gives with shift, printed above its own symbol.
SHIFTED = dict(zip("1234567890-=[]\\;',./", '!@#$%^&*()_+{}|:"<>?'))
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
    if code in MARKED:
        flat = stroke(code, width)
    elif code.startswith("Arrow"):
        turn = {"left": 0, "down": pi / 2, "right": pi, "up": -pi / 2}[words]
        flat = arrow((-0.0021, 0), 0, 0.0042).rot(z=turn).at(-0.0008, 0.0008, 0)
    elif words in SHIFTED:
        flat = join(text(SHIFTED[words], 0.0030, 0.02, "LEFT").at(left, up, 0), text(words, 0.0030, 0.02, "LEFT").at(left, up - 0.0042, 0))
    elif len(words) == 1:
        flat = text(words, 0.0038, 0.02, "LEFT").at(left, up - 0.0002, 0)
    elif words:
        flat = text(words, 0.0027, 0.015, "LEFT").at(left, up - 0.0006, 0)
    else:
        return None
    flat = dice(flat, 0.0045)
    lay = np.column_stack([flat.v[:, 0], np.full(len(flat.v), height), -flat.v[:, 1] - 0.0008])
    return Shape(crown(lay, width, row) + [0, 0.00010, 0], flat.f)


def dash(a, b, thick=0.00042):
    """A thin straight line on the flat of a key."""
    a, b = np.array(a, float), np.array(b, float)
    way = (b - a) / np.linalg.norm(b - a)
    side = np.array([-way[1], way[0]]) * thick / 2
    return Shape(np.column_stack([[a - side, b - side, b + side, a + side], np.zeros(4)]), [(0, 1, 2, 3)])


def arrow(tip, turn, long, head=0.0015):
    """A drawn arrow. It points left before it turns."""
    x, y = tip
    return join(dash((long, 0), (0, 0)), dash((head, head * 0.9), (0, 0)), dash((0, 0), (head, -head * 0.9))).rot(z=turn).at(x, y, 0)


def smear(a, b, y, half, rng):
    """One pass of a broad marker: solid ink with straight sides, torn where the pen lands and lifts."""
    rows = np.linspace(-half, half, 10)
    left, right = a + rng.uniform(0, 0.0007, 9), b - rng.uniform(0, 0.0011, 9)
    parts = [Shape(np.array([(p, low, 0), (q, low, 0), (q, high, 0), (p, high, 0)]), [(0, 1, 2, 3)]) for p, q, low, high in zip(left, right, rows, rows[1:])]
    return join(*parts).rot(z=rng.uniform(-0.02, 0.05)).at(0, y, 0)


def stroke(code, width):
    """What the modifiers carry: the word is blacked out, and only an arrow is left beside it."""
    rng = np.random.default_rng(list(MARKED).index(code) + 40)
    reach = width * U * 0.5 - 0.0050
    if code == "Backspace":
        return join(arrow((-reach, 0), 0, 0.0030), smear(-reach + 0.0014, reach * 0.55, 0.0002, 0.0018, rng))
    if code == "Tab":
        return join(smear(-reach, reach * 0.35, 0, 0.0018, rng), arrow((reach - 0.0008, 0), pi, 0.0040), dash((reach, -0.0017), (reach, 0.0017)))
    if code == "Enter":
        return join(arrow((-reach, 0), 0, 0.0046), smear(-reach + 0.0034, reach * 0.12, 0.0002, 0.0020, rng))
    if code.startswith("Shift"):
        return join(arrow((-reach + 0.0014, 0.0022), -pi / 2, 0.0044), smear(-reach + 0.0024, reach * (0.10 if code == "ShiftLeft" else 0.45), 0, 0.0019, rng))
    if code == "CapsLock":
        return join(smear(-reach, 0.0012, 0.0012, 0.0013, rng), smear(-reach + 0.0004, -0.0010, -0.0014, 0.0013, rng))
    return smear(-reach * 0.92, reach * 0.92, 0, 0.0019, rng)


def case():
    node = Node("keyboard", (-0.135, 0.0, 0.205), (0.0, 0.03, 0.0), tile=0.1)
    w, d = 16 * U + 0.0150, 5 * U + 0.0270
    tilt = 0.075
    lean = lambda shape: shape.rot(x=tilt).at(0, 0.0062, 0)
    outer = rounded(w, d, 0.0100, 6)
    well = rounded(16 * U + 0.0016, 5 * U + 0.0016, 0.0028, 3, 0, -0.0055)
    # The frame reaches up between Fn and the arrows
    low, left, right = well[:, 1].min(), 4.5 * U + 0.0002, 5 * U - 0.0002
    well = np.concatenate([well, [(left, low), (left, low + U + 0.0006), (right, low + U + 0.0006), (right, low)]])
    flat = lambda shape: lean(shape.rot(x=-pi / 2))
    node.add(flat(slab(outer, 0.0215, 0.0014, [well[::-1]])), "silver", (1.25, 1.25, 1.27))
    # Lower half: a ribbed belt under the milled frame
    for k in range(4):
        node.add(flat(slab(rounded(w + 0.0014, d + 0.0014, 0.0107, 6), 0.0016, 0.0006).at(z=0.0014 + k * 0.0029)), "silver", (0.95, 0.95, 0.98))
    # The halo: a line of light under the belt that spills onto the desk
    node.add(flat(slab(rounded(w - 0.0010, d - 0.0010, 0.0096, 6), 0.0014)), "led", (0.22, 0.16, 0.62))
    node.add(flat(text("HALO65-HE", 0.0042, 0.02, spacing=1.05).at(w / 2 - 0.032, d / 2 - 0.0066, 0.02155)), "graphite")
    node.add(flat(quad(0.0125, 0.0030).at(-w / 2 + 0.026, d / 2 - 0.0066, 0.02156)), "led", (0.25, 0.30, 1.0))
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
    # The floor under the caps is the light itself
    glow.add(flat(slab(well, 0.0006).at(z=PLATE - 0.0014)), "keyglow")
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
