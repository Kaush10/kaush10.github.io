"""The devices on the /work/ stages, lit in a studio and rendered on nothing, so that the page can put any light behind them.

Run it through scripts/render-stages.mjs, which draws what is on the screens first. It writes one PNG for each
project, and where its film goes: the numbers for the CSS perspective that lays a flat element on the screen.
"""
import json
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import film as reel  # noqa: E402
import keyboard  # noqa: E402
import kit  # noqa: E402
import materials  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from kit import Node, Shape, box, circle, curve, inset, join, ring, rod, rounded, slab, text, tube  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:]
PICTURES, OUT = Path(ARGS[0]), Path(ARGS[1])
SCALE = float(ARGS[2])
#: What scripts/shoot-stages.mjs filmed for the screens of a showcase.
TAKES = Path(ARGS[3])
PICKED = ARGS[4:]

#: Lies on its back: +z of a slab becomes +y, and its top edge points away from the viewer.
FLAT = {"x": -pi / 2}
LEGEND = (0.42, 0.42, 0.44)


def pane(w, h, r):
    """A flat screen facing +z with round corners, and a picture across the whole of it."""
    outline = rounded(w, h, r, 10)
    return Shape(np.column_stack([outline, np.zeros(len(outline))]), [tuple(range(len(outline)))], outline / (w, h) + 0.5)


# --- Devices --------------------------------------------------------------------------------------
# Each takes the names of its screens, and gives back its nodes. A node called "screen:<name>" shows
# pictures/<name>.png. Its size and corner radius are kept in SCREENS for the page.

SCREENS = {}


def screen(name, w, h, r, at, turn=(0.0, 0.0, 0.0), parent=None):
    SCREENS[name] = (w, h, r)
    node = Node(f"screen:{name}", at, turn, parent)
    node.add(pane(w, h, r), f"screen:{name}")
    return node


def laptop(name, metal, opened=108.0):
    """A 14-inch laptop at the origin, its front edge towards the viewer."""
    w, d, r, high, lid = 0.3126, 0.2125, 0.0118, 0.0106, 0.0044
    base = Node("base")
    flat = lambda shape, y=0.0: shape.rot(**FLAT).at(0, y, 0)
    foot = 0.0016
    base.add(flat(slab(rounded(w, d, r, 12), high - 0.0012, 0.0024), foot), metal)
    # The deck is a plate with wells for the keys and the trackpad
    keys, pad = rounded(0.2742, 0.1080, 0.0036, 5, 0, 0.0340), rounded(0.1310, 0.0800, 0.0042, 6, 0, -0.0600)
    deck = foot + high - 0.0013
    base.add(flat(slab(rounded(w, d, r, 12), 0.0013, 0.0005, [keys[::-1], pad[::-1]]), deck), metal)
    base.add(flat(slab(inset(keys, 0.00005), 0.0003), deck - 0.0002), "well")
    base.add(flat(slab(inset(pad, 0.00035), 0.0012, 0.0002), deck), metal, (0.94, 0.94, 0.94))
    for x in (-1, 1):
        base.add(flat(slab(rounded(0.0125, 0.0940, 0.002, 3, x * 0.1455, 0.0340), 0.00006), deck + 0.0013), "mesh")
        for z in (-1, 1):
            base.add(rod(0.0060, foot + 0.0004, 24, 0.0004).at(x * 0.128, 0, z * 0.082), "rubber")
    base.add(box(0.0360, 0.0013, 0.0011, 0.0005).at(0, deck + 0.0010, d / 2 - 0.0001), "well")
    # Fourteen and a half units across, six rows deep
    unit, top = 0.01862, 0.0340 + 0.0540 - 0.0092
    rows = [
        [("esc", 1.5), *((str(n), 1) for n in range(1, 13)), ("", 1)],
        [(c, 1) for c in "`1234567890-="] + [("delete", 1.5)],
        [("tab", 1.5)] + [(c, 1) for c in "QWERTYUIOP[]\\"],
        [("caps", 1.75)] + [(c, 1) for c in "ASDFGHJKL;'"] + [("return", 1.75)],
        [("shift", 2.25)] + [(c, 1) for c in "ZXCVBNM,./"] + [("shift", 2.25)],
        [("fn", 1), ("ctrl", 1), ("opt", 1), ("cmd", 1.25), ("", 5), ("cmd", 1.25), ("opt", 1), ("", 1), ("", 1), ("", 1)],
    ]
    for k, row in enumerate(rows):
        x, y = -7.25 * unit, top - k * 0.01755
        for word, width in row:
            wide = width * unit
            if word or width == 5 or k in (0, 5):
                base.add(flat(slab(rounded(wide - 0.0024, 0.0152, 0.0022, 4, x + wide / 2, y), 0.0010, 0.00025), deck + 0.0002), "key")
            if word:
                letter = len(word) == 1
                mark = text(word, 0.0034 if letter else 0.0019, 0.004)
                mark = mark.at(x + wide / 2, y, 0) if letter else mark.at(x + wide / 2, y - 0.0040, 0)
                base.add(flat(mark, deck + 0.00126), "legend")
            x += wide
    base.add(rod(0.0036, 0.2560, 24, 0.0006).rot(z=pi / 2).at(0.128, foot + high - 0.0016, -d / 2 + 0.0030), "well")
    # The lid turns about the hinge
    back = Node("lid", (0, foot + high - 0.0006, -d / 2 + 0.0030), (radians(90 - opened), 0, 0))
    tall, bezel = 0.2095, 0.0052
    high_screen = (w - 2 * bezel) / 1.6
    back.add(slab(rounded(w, tall, [0.004, r, r, 0.004], 12), lid, 0.0011).at(0, tall / 2 + 0.0006, -lid), metal)
    back.add(slab(rounded(w - 0.0018, tall - 0.0018, [0.003, r - 0.001, r - 0.001, 0.003], 12), 0.0004, 0.0002).at(0, tall / 2 + 0.0006, -0.0002), "gloss")
    show = screen(name, w - 2 * bezel, high_screen, 0.0042, (0, tall + 0.0006 - 0.0058 - high_screen / 2, 0.00026), parent=back)
    return [base, back, show]


def macbook(name, at=(0.0, 0.0, 0.0), turn=0.0, opened=108.0):
    """A 14-inch MacBook Pro M3 in Space Black, its front edge towards the viewer. Sizes are Apple's."""
    w, d, r, high, lid = 0.3126, 0.2212, 0.0118, 0.0112, 0.0040
    metal, foot = "space-black", 0.0014
    top = foot + high
    base = Node(f"{name} base", at, (0, radians(turn), 0))
    lie = lambda shape, y=0.0: shape.rot(**FLAT).at(0, y, 0)
    # The body is milled from one block: a well for the keys, one for the trackpad and the scoop that a thumb opens it by
    middle, deck = 0.0400, top - 0.0016
    keys, pad = rounded(0.2730, 0.1135, 0.0042, 8, 0, middle), rounded(0.1300, 0.0810, 0.0036, 8, 0, -0.0641)
    quarter = np.linspace(0, pi / 2, 7)
    under, over = 0.0034, 0.0005
    body = kit.loft(rounded(w, d, r, 24), [*((under * (1 - sin(a)), under * (1 - cos(a))) for a in quarter),
                                           *((over * (1 - cos(a)), high - over * (1 - sin(a))) for a in quarter)])
    # The scoop is a spindle laid along the front edge. It thins out at both ends, so the cut fades into the edge
    reach = np.linspace(-1, 1, 65)
    ease = np.clip((1 - np.abs(reach)) / 0.30, 0, 1)
    spindle = kit.lathe([(0, -0.0310), *zip(0.00284 + 0.00330 * ease * ease * (3 - 2 * ease), 0.0310 * reach), (0, 0.0310)], 96)
    spindle = spindle.rot(z=-pi / 2).at(0, -d / 2 - 0.0024, high + 0.0015)
    well = lambda outline: slab(outline, 0.0040).at(0, 0, high - 0.0016)
    base.add(lie(kit.carve(body, well(keys), well(pad), spindle), foot), metal)
    # Under it, a tray that is set in so the body floats
    base.add(lie(slab(rounded(w - 0.0130, d - 0.0130, r - 0.0040, 16), 0.0012, 0.0005), foot - 0.0007), "rubber")
    for x in (-1, 1):
        for z in (-1, 1):
            base.add(rod(0.0076, foot, 32, 0.0004).at(x * 0.1240, 0, z * 0.0820), "rubber")
    base.add(lie(slab(inset(keys, 0.00005), 0.0003), deck), "well")
    base.add(lie(slab(inset(pad, 0.00026), 0.00152, 0.00016), deck), "trackpad")
    # A speaker at each side of the keys, drilled in rows
    dots = np.array([(x, y) for i, x in enumerate(np.arange(-0.0052, 0.0053, 0.0013)) for y in np.arange(-0.0535 + 0.00065 * (i % 2), 0.0536, 0.0013)])
    dot = circle(0.00036, 8)
    drill = join(*[slab(dot + (x, y), 0.00003, back=False) for x, y in dots])
    for side in (-1, 1):
        base.add(lie(drill.at(side * 0.1462, middle, 0), top), "mesh")
    keyboard_14(base, lie, deck + 0.0003, middle)
    ports(base, metal, w, foot + high * 0.50)
    # The barrel of the hinge, in the gap between the lid and the deck
    base.add(rod(0.0034, 0.2500, 32, 0.0006).rot(z=pi / 2).at(0.1250, top - 0.0010, -d / 2 + 0.0032), "well")

    # The lid turns about the hinge. A black sheet of glass runs to a thin edge of metal
    back = Node(f"{name} lid", (0, top - 0.0002, -d / 2 + 0.0032), (radians(90 - opened), 0, 0), base)
    tall, edge, bezel = 0.2150, 0.0010, 0.0036
    rim, face = 0.0016, 0.0004
    back.add(kit.loft(rounded(w, tall, [0.0030, r, r, 0.0030], 24), [*((rim * (1 - sin(a)), rim * (1 - cos(a))) for a in quarter),
                                                                   *((face * (1 - cos(a)), lid - face * (1 - sin(a))) for a in quarter)]).at(0, tall / 2 + 0.0008, -lid), metal)
    back.add(slab(rounded(w - 2 * edge, tall - 2 * edge, [0.0020, r - edge, r - edge, 0.0020], 24), 0.0004, 0.00015).at(0, tall / 2 + 0.0008, -0.0003), "obsidian")
    # The panel is 1512 by 982 points and lit from edge to edge, with the notch cut into the top of it
    wide = w - 2 * (edge + bezel)
    point = wide / 1512
    high_panel, ceiling, front = 982 * point, tall + 0.0008 - edge - bezel, 0.00012
    show = Node(f"panel:{name}", (0, ceiling - high_panel / 2, front), parent=back)
    show.add(pane(wide, high_panel, [0, 0.0062, 0.0062, 0]), f"panel:{name}")
    SCREENS[name] = (wide, high_panel, 0)
    half, deep = 93 * point, 32 * point
    notch = kit.soften([(-half - 6 * point, 0.0002), (-half, -5 * point), (-half, -deep), (half, -deep), (half, -5 * point), (half + 6 * point, 0.0002)],
                       [0, 5 * point, 10 * point, 10 * point, 5 * point, 0], 10)
    back.add(slab(notch, 0.00002, back=False).at(0, ceiling, front + 0.00002), "obsidian")
    # Behind the glass of the notch: the camera in its ring
    for k, (size, part, shift) in enumerate(((0.00140, "lens-ring", 0), (0.00100, "lens", 0), (0.00030, "glint", 0.00016))):
        back.add(slab(circle(size, 40), 0.00001, back=False).at(-shift, ceiling - deep / 2 + shift, front + 0.00002 * (k + 2)), part)
    return [base, back, show]


def keyboard_14(base, lie, floor, middle):
    """Apple's American layout: six rows of the same height, with a Touch ID ring at the end of the first."""
    unit, pitch, gap = 0.01868, 0.01868, 0.0030
    rows = [
        [("esc", 1.5), *((f"F{n}", 1) for n in range(1, 13)), ("", 1)],
        [(c, 1) for c in "`1234567890-="] + [("delete", 1.5)],
        [("tab", 1.5)] + [(c, 1) for c in "QWERTYUIOP[]\\"],
        [("caps lock", 1.75)] + [(c, 1) for c in "ASDFGHJKL;'"] + [("return", 1.75)],
        [("shift", 2.25)] + [(c, 1) for c in "ZXCVBNM,./"] + [("shift", 2.25)],
        [("fn", 1), ("control", 1), ("option", 1), ("command", 1.25), (" ", 5), ("command", 1.25), ("option", 1)],
    ]
    rise = 0.00115
    cap = lambda w, h, x, y: base.add(lie(slab(rounded(w, h, 0.0019, 6, x, y), rise, 0.00022), floor), "key")
    for k, row in enumerate(rows):
        x, y = -7.25 * unit, middle + (2.5 - k) * pitch
        for word, width in row:
            wide = width * unit
            at = x + wide / 2
            cap(wide - gap, pitch - gap, at, y)
            face = floor + rise + 0.00004
            if len(word) == 1 and word != " ":
                base.add(lie(text(word, 0.0033, 0.002).at(at, y, 0), face), "legend")
            elif word.startswith("F"):
                base.add(lie(text(word, 0.0015, 0.004).at(at, y - 0.0042, 0), face), "legend")
            elif word.strip():
                left, right = x + gap / 2 + 0.0016, x + wide - gap / 2 - 0.0016
                ends = {"LEFT": left, "RIGHT": right, "CENTER": at}
                align = "CENTER" if width == 1 else "RIGHT" if at > 0 or word == "command" and at < 0 else "LEFT"
                base.add(lie(text(word, 0.00155, 0.004, align).at(ends[align], y - 0.0042, 0), face), "legend")
            elif not word:
                base.add(lie(ring(0.0049, 0.00022, 64, 8).at(at, y, 0), face - 0.00006), "touch-id")
                base.add(lie(slab(circle(0.0047, 48, at, y), 0.00003, back=False), face), "well")
            x += wide
    # The arrows: up and down share one key, and all four are half as high
    half = (pitch - gap - 0.0006) / 2
    y = middle - 2.5 * pitch
    for column, row, way in ((4.75, -1, pi / 2), (5.75, 1, 0), (5.75, -1, pi), (6.75, -1, -pi / 2)):
        at, up = column * unit, y + row * (half + 0.0006) / 2
        cap(unit - gap, half, at, up)
        arrow = np.array([(0, 0.0011), (-0.0010, -0.0007), (0.0010, -0.0007)])
        base.add(lie(slab(arrow, 0.00002, back=False).rot(z=way).at(at, up, 0), floor + rise + 0.00004), "legend")


def ports(base, metal, w, y):
    """MagSafe, two Thunderbolt and the jack on the left. Card, Thunderbolt and HDMI on the right. Each is a dark mouth in a thin bright lip."""
    # Drawn facing the viewer, then turned to the side. z runs from the back edge of the body
    def side(shape, way, z, out, name, tint=(1, 1, 1)):
        base.add(shape.rot(y=way * pi / 2).at(way * (w / 2 + out), y, z), name, tint)
    def mouth(outline, way, z):
        rim = inset(outline, -0.00028)
        side(slab(rim, 0.00010, 0.00004, [outline[::-1]], back=False), way, z, 0, metal, (1.5, 1.5, 1.5))
        side(slab(outline, 0.00004, back=False), way, z, 0, "well")
    usb = rounded(0.0090, 0.0032, 0.0016, 8)
    tongue = slab(rounded(0.0064, 0.0008, 0.0003, 3), 0.00005, back=False)
    for way, z in ((-1, -0.0560), (-1, -0.0400), (1, -0.0560)):
        mouth(usb, way, z)
        side(tongue, way, z, 0.00004, "graphite-metal")
    mouth(rounded(0.0172, 0.0046, 0.0022, 8), -1, -0.0790)
    for k in range(-2, 3):
        side(slab(circle(0.00062, 16, k * 0.0026), 0.00006, back=False), -1, -0.0790, 0.00004, "gold")
    mouth(circle(0.0019, 32), -1, -0.0210)
    mouth(kit.soften([(-0.0060, -0.0024), (0.0060, -0.0024), (0.0075, -0.0004), (0.0075, 0.0024), (-0.0075, 0.0024), (-0.0075, -0.0004)], 0.0005), 1, -0.0790)
    mouth(rounded(0.0250, 0.0026, 0.0007, 4), 1, -0.0260)


def display(name, metal, size=1.0, clear=0.0960, lean=3.0):
    """A studio display on a bent metal stand, at the origin. `size` scales it, for the desk in front of it."""
    w, bezel, deep = 0.5400, 0.0105, 0.0185
    h = w / 1.6
    wide, tall = w + 2 * bezel, h + 2 * bezel
    grow = lambda shape: shape.scale(size)
    stand = Node("stand")
    foot, thick = 0.1720, 0.0070
    stand.add(grow(slab(rounded(foot, 0.1560, 0.0040, 6), thick, 0.0012).rot(**FLAT)), metal)
    arm = np.array([(-0.0690, 0.0010), (-0.0940, clear + 0.18), (-0.1010, clear + 0.18), (-0.0762, 0.0010)])
    # Drawn from the side, then turned to face the viewer
    stand.add(grow(slab(arm, foot, 0.0009).at(0, 0, -foot / 2).rot(y=-pi / 2)), metal)
    head = Node("head", (0, (clear + tall / 2) * size, -0.050 * size), (radians(-lean), 0, 0))
    head.add(grow(slab(rounded(wide, tall, 0.0100, 10), deep, 0.0016).at(0, 0, -deep)), metal)
    head.add(grow(slab(rounded(wide - 0.0024, tall - 0.0024, 0.0090, 10), 0.0006, 0.0003).at(0, 0, -0.0003)), "gloss")
    head.add(grow(box(0.09, 0.07, 0.030, 0.004).at(0, -0.015, -deep - 0.010)), metal)
    head.add(grow(slab(circle(0.0015, 24, 0, tall / 2 - bezel / 2), 0.00004).at(0, 0, 0.0003)), "lens")
    return [stand, head, screen(name, w * size, h * size, 0.0012 * size, (0, 0, 0.00036 * size), parent=head)]


def phone(name, at, turn):
    """A titanium phone about its own middle."""
    w, h, d, r = 0.0719, 0.1500, 0.0086, 0.0118
    body = Node("phone", at, turn)
    body.add(slab(rounded(w, h, r, 20), d, 0.0017).at(0, 0, -d / 2), "titanium")
    body.add(slab(rounded(w - 0.0020, h - 0.0020, r - 0.0010, 20), 0.0008, 0.0004).at(0, 0, d / 2 - 0.0004), "gloss")
    edge = 0.0029
    for x, y, long in ((-1, 0.0440, 0.0072), (-1, 0.0275, 0.0118), (-1, 0.0125, 0.0118), (1, 0.0215, 0.0190)):
        body.add(box(0.0016, long, 0.0030, 0.0007).at(x * (w / 2 + 0.0001), y, 0), "titanium", (0.9, 0.9, 0.9))
    for x in (-1, 1):
        for y in (-0.0590, 0.0590):
            body.add(box(0.00012, 0.0011, d - 0.0030, 0.00005).at(x * w / 2, y, 0), "band")
    body.add(box(0.0011, 0.00012, d - 0.0030, 0.00005).at(-0.0200, h / 2, 0), "band")
    tall = (w - 2 * edge) * 2000 / 920
    return [body, screen(name, w - 2 * edge, tall, r - edge + 0.0006, (0, 0, d / 2 + 0.00046), parent=body)]


def thor(top, bottom, at, turn, opened=152.0):
    """An AYN Thor: two flush screens, one full-width hinge, and the cable at the bottom centre."""
    w, d, r, high = 0.1500, 0.0920, 0.0068, 0.0140
    deck = Node("deck", at, turn)
    lie = lambda shape, y=0.0: shape.rot(**FLAT).at(0, y, 0)
    deck.add(lie(slab(rounded(w, d, r, 10), high, 0.0016)), "shell")
    up = high
    # The face: satin at the sides, black glass across the middle
    face = rounded(w - 0.0044, d - 0.0150, 0.0052, 8, 0, -0.0052)
    deck.add(lie(slab(face, 0.0005, 0.0002), up - 0.0002), "face")
    glass = kit.soften([(-0.0400, -0.0420), (0.0400, -0.0420), (0.0400, 0.0010), (0.0718, 0.0200), (0.0718, 0.0322), (-0.0718, 0.0322), (-0.0718, 0.0200), (-0.0400, 0.0010)], 0.0008)
    deck.add(lie(slab(glass, 0.00012), up + 0.0003), "gloss")
    parts = [screen(bottom, 0.0752, 0.0655, 0.0012, (0, up + 0.00046, 0.0058), (-pi / 2, 0, 0), deck)]
    # y runs from the front lip to the hinge
    for x, y in ((-0.0563, 0.0195), (0.0563, -0.0115)):
        deck.add(lie(slab(circle(0.0128, 56, x, y), 0.0006, 0.0002), up + 0.0001), "well")
        deck.add(lie(ring(0.0108, 0.0008, 72, 10).at(x, y, 0), up + 0.0009), "halo")
        stick = kit.lathe([(0.0052, 0), (0.0052, 0.0030), (0.0080, 0.0040), (0.0083, 0.0050), (0.0080, 0.0058), (0.0060, 0.0056), (0, 0.0050)], 56)
        deck.add(stick.at(x, up + 0.0006, -y), "matte", (1.5, 1.5, 1.6))
    x, y = -0.0563, -0.0115
    deck.add(lie(slab(circle(0.0125, 56, x, y), 0.0005, 0.0002), up + 0.0001), "well")
    cross = kit.soften([(a, b) for a, b in ((0.0034, -0.0104), (0.0034, -0.0034), (0.0104, -0.0034), (0.0104, 0.0034), (0.0034, 0.0034), (0.0034, 0.0104), (-0.0034, 0.0104), (-0.0034, 0.0034), (-0.0104, 0.0034), (-0.0104, -0.0034), (-0.0034, -0.0034), (-0.0034, -0.0104))], 0.0009)
    deck.add(lie(slab(cross + (x, y), 0.0019, 0.0005), up + 0.0004), "matte", (1.5, 1.5, 1.6))
    x, y = 0.0563, 0.0195
    deck.add(lie(slab(circle(0.0138, 56, x, y), 0.0005, 0.0002), up + 0.0001), "well")
    for letter, dx, dy in (("X", 0, 0.0076), ("Y", -0.0076, 0), ("A", 0.0076, 0), ("B", 0, -0.0076)):
        deck.add(lie(slab(circle(0.0042, 40, x + dx, y + dy), 0.0020, 0.0006), up + 0.0004), "matte", (1.5, 1.5, 1.6))
        deck.add(lie(text(letter, 0.0034, 0.01).at(x + dx, y + dy, 0), up + 0.00246), "legend", (1.7, 1.7, 1.7))
    for side in (-1, 1):
        deck.add(lie(slab(circle(0.0026, 28, side * 0.0415, 0.0298), 0.0010, 0.0003), up + 0.0003), "matte")
        deck.add(lie(slab(circle(0.0026, 28, side * 0.0420, -0.0320), 0.0010, 0.0003), up + 0.0003), "matte")
        deck.add(lie(slab(rounded(0.0150, 0.0011, 0.0005, 4, side * 0.0590, -0.0310), 0.0002), up + 0.0002), "well")
        deck.add(box(0.0340, 0.0100, 0.0110, 0.0030).at(side * 0.0560, 0.0070, -d / 2 - 0.0020), "shell")
    # The chin, with its nameplate and two bumpers
    chin = kit.soften([(-0.0330, -0.0460), (0.0330, -0.0460), (0.0296, -0.0385), (-0.0296, -0.0385)], 0.0012)
    deck.add(lie(slab(chin, 0.0014, 0.0004), up - 0.0002), "shell", (1.5, 1.5, 1.5))
    plate = rounded(0.0120, 0.0046, 0.0008, 4, 0, -0.0424)
    deck.add(lie(slab(plate, 0.00008, 0, [inset(plate, 0.0002)[::-1]]), up + 0.0012), "legend", (0.8, 0.8, 0.8))
    deck.add(lie(text("AYN", 0.0022, 0.004, spacing=1.15).at(0, -0.0424, 0), up + 0.00125), "legend")
    for x in (-0.0215, 0.0215):
        deck.add(lie(slab(circle(0.0019, 24, x, -0.0424), 0.0007, 0.0003), up + 0.0011), "rubber")
    # Along the front edge: volume, power, USB-C in the middle, the jack, the card
    front = lambda shape: shape.at(0, 0.0068, d / 2)
    for x, long in ((-0.0480, 0.0150), (-0.0290, 0.0072), (0.0420, 0.0150)):
        deck.add(front(slab(rounded(long, 0.0036, 0.0017, 5, x, 0), 0.0006, 0.0002)), "matte", (1.4, 1.4, 1.4))
    deck.add(front(ring(0.0021, 0.0005, 32, 8).at(0.0190, 0, 0)), "steel")
    deck.add(front(slab(rounded(0.0098, 0.0040, 0.0019, 6), 0.0002)), "steel")
    deck.add(front(slab(rounded(0.0118, 0.0062, 0.0026, 6), 0.0170, 0.0012).at(0, 0, 0.0008)), "plug")
    deck.add(front(rod(0.0027, 0.0080, 20, 0.0008).rot(x=pi / 2).at(0, 0, 0.0176)), "plug")
    # The lid and the barrel it turns on
    hinge = Node("hinge", (0, up + 0.0022, -d / 2 + 0.0052), (0, 0, 0), deck)
    for a, b in ((-w / 2 + 0.0004, -0.0530), (-0.0526, 0.0526), (0.0530, w / 2 - 0.0004)):
        hinge.add(rod(0.0066, b - a, 40, 0.0006).rot(z=-pi / 2).at(a, 0, 0), "shell", (1.3, 1.3, 1.3))
    lid = Node("lid", (0, 0, 0), (radians(90 - opened), 0, 0), hinge)
    tall, thick = 0.0860, 0.0088
    lid.add(slab(rounded(w, tall, [0.002, r, r, 0.002], 10), thick, 0.0018).at(0, tall / 2 + 0.0048, -thick + 0.0046), "shell")
    lid.add(slab(rounded(w - 0.0036, tall - 0.0036, [0.001, r - 0.0018, r - 0.0018, 0.001], 10), 0.0006, 0.0003).at(0, tall / 2 + 0.0048, 0.0043), "gloss")
    parts.append(screen(top, 0.1376, 0.0774, 0.0022, (0, tall / 2 + 0.0052, 0.00502), parent=lid))
    return [deck, hinge, lid, *parts]


# --- Materials ------------------------------------------------------------------------------------

EXTRA = {
    # name: (base colour, roughness, metalness)
    "graphite-metal": ((0.052, 0.052, 0.058), 0.40, 1.0),
    # Anodised nearly to black, and blasted fine enough to draw a light out into a long soft edge
    "space-black": ((0.070, 0.071, 0.077), 0.33, 1.0),
    "trackpad": ((0.064, 0.065, 0.071), 0.30, 1.0),
    "obsidian": ((0.0016, 0.0016, 0.0019), 0.06, 0.0),
    "lens-ring": ((0.012, 0.012, 0.014), 0.22, 0.0),
    "touch-id": ((0.10, 0.10, 0.105), 0.25, 1.0),
    "gold": ((0.62, 0.42, 0.16), 0.35, 1.0),
    "aluminium": ((0.70, 0.70, 0.71), 0.34, 1.0),
    "titanium": ((0.40, 0.355, 0.305), 0.33, 1.0),
    "band": ((0.20, 0.18, 0.16), 0.55, 0.0),
    "well": ((0.006, 0.006, 0.007), 0.60, 0.0),
    "key": ((0.011, 0.011, 0.012), 0.50, 0.0),
    "mesh": ((0.018, 0.018, 0.020), 0.70, 0.2),
    "legend": (LEGEND, 0.60, 0.0),
    "shell": ((0.013, 0.013, 0.015), 0.42, 0.0),
    "face": ((0.020, 0.020, 0.022), 0.46, 0.0),
    "lens": ((0.004, 0.004, 0.010), 0.10, 0.0),
    "plug": ((0.045, 0.045, 0.050), 0.45, 0.0),
    "cable": ((0.50, 0.50, 0.52), 0.60, 0.0),
}

#: Black plastic that keeps its black under a light from behind.
DULL = ("key", "well", "mesh")
#: Milled metal. Its edges catch the light along a radius too fine to model.
MILLED = ("space-black", "trackpad")


def surface(made, name):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    made[name] = material
    nodes, links = material.node_tree.nodes, material.node_tree.links
    return nodes, links, next(n for n in nodes if n.type == "BSDF_PRINCIPLED")


def tint(nodes, links, socket, color):
    """The colour of the material times the colour of the part."""
    part, mix = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeMix")
    part.layer_name, mix.data_type, mix.blend_type = "tint", "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    mix.inputs[6].default_value = (*color, 1)
    links.new(part.outputs["Color"], mix.inputs[7])
    links.new(mix.outputs[2], socket)


def dress(names, glow):
    """Only the materials that this scene uses."""
    made = {}
    for name in names:
        nodes, links, shader = surface(made, name)
        if name.startswith("panel:"):
            # Black, without a reflection, that says where it is in the picture. What is on it is laid in later, and lights the deck meanwhile
            shader.inputs["Base Color"].default_value = (*EXTRA["obsidian"][0], 1)
            shader.inputs["Roughness"].default_value = EXTRA["obsidian"][1]
            shader.inputs["Specular IOR Level"].default_value = 0
            out, value = nodes.new("ShaderNodeOutputAOV"), nodes.new("ShaderNodeValue")
            out.aov_name, value.outputs[0].default_value = name[6:], 1
            links.new(value.outputs[0], out.inputs["Value"])
            ray, dim = nodes.new("ShaderNodeLightPath"), nodes.new("ShaderNodeMath")
            dim.operation = "SUBTRACT"
            dim.inputs[0].default_value = 1
            links.new(ray.outputs["Is Camera Ray"], dim.inputs[1])
            links.new(dim.outputs[0], shader.inputs["Emission Strength"])
        elif name.startswith("screen:"):
            picture = nodes.new("ShaderNodeTexImage")
            picture.image = bpy.data.images.load(str(PICTURES / f"{name[7:]}.png"))
            picture.interpolation, picture.extension = "Cubic", "EXTEND"
            emit = nodes.new("ShaderNodeEmission")
            links.new(picture.outputs["Color"], emit.inputs["Color"])
            links.new(emit.outputs[0], next(n for n in nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])
        elif name in glow:
            shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
            shader.inputs["Emission Color"].default_value = (*glow[name][0], 1)
            shader.inputs["Emission Strength"].default_value = glow[name][1]
        else:
            color, rough, metal = EXTRA.get(name) or materials.PLAIN[name][:3]
            tint(nodes, links, shader.inputs["Base Color"], color)
            shader.inputs["Roughness"].default_value = rough
            shader.inputs["Metallic"].default_value = metal
            if name in DULL:
                shader.inputs["Specular IOR Level"].default_value = 0.12
            if name in MILLED:
                round_ = nodes.new("ShaderNodeBevel")
                round_.samples, round_.inputs["Radius"].default_value = 6, 0.00035
                links.new(round_.outputs["Normal"], shader.inputs["Normal"])
    return made


# --- The studio -----------------------------------------------------------------------------------

place = lambda p: kit.Vector((p[0], -p[2], p[1]))


def softbox(at, aim, size, watts, color=(1, 1, 1)):
    lamp = bpy.data.lights.new("softbox", "AREA")
    lamp.shape, lamp.size, lamp.size_y = "RECTANGLE", *size
    lamp.energy, lamp.color = watts, color
    thing = bpy.data.objects.new("softbox", lamp)
    thing.location = place(at)
    thing.rotation_euler = (place(aim) - place(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(thing)
    return thing


def camera(at, aim, lens):
    data = bpy.data.cameras.new("camera")
    data.sensor_fit, data.sensor_width, data.lens = "HORIZONTAL", 36, lens
    thing = bpy.data.objects.new("camera", data)
    thing.location = place(at)
    thing.rotation_euler = (place(aim) - place(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(thing)
    bpy.context.scene.camera = thing


def catcher(kind, at):
    """A floor, or a wall behind, that shows nothing but the shadows on it."""
    mesh = bpy.data.meshes.new("catcher")
    s = 6.0
    corners = [(-s, at, -s), (-s, at, s), (s, at, s), (s, at, -s)] if kind == "floor" else [(-s, -s, at), (s, -s, at), (s, s, at), (-s, s, at)]
    mesh.from_pydata([place(p) for p in corners], [], [(0, 1, 2, 3)])
    thing = bpy.data.objects.new("catcher", mesh)
    thing.is_shadow_catcher = True
    bpy.context.scene.collection.objects.link(thing)
    return thing


def spare(lamp, floor):
    """Keep a lamp off the ground: a rim light from low behind draws long shadows across it."""
    lit = lamp.light_linking.receiver_collection = bpy.data.collections.new("lit")
    lit.objects.link(floor)
    lit.collection_objects[0].light_linking.link_state = "EXCLUDE"


def film(node, lens):
    """Where a flat element goes to lie on this screen, in shares of the picture's width. See Stage in ProjectStage.tsx."""
    w, h, r = SCREENS[node.name[7:]]
    outer, centre = node.world()
    lookout = bpy.context.scene.camera
    basis = np.array(lookout.matrix_world.to_3x3())
    swap = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
    # The camera's own axes are the page's: right, up, and towards the viewer
    axes = basis.T @ swap @ outer
    x, y, z = basis.T @ (swap @ centre - np.array(lookout.location))
    focal = lens / 36
    share = focal / -z
    flip = np.diag([1, -1, 1])
    turn = flip @ axes @ flip
    return {
        "width": w * share, "ratio": w / h, "radius": r * share, "perspective": focal,
        "x": x * share, "y": -y * share, "turn": [round(float(v), 6) for v in turn.T.ravel()],
    }


def scene(slug, nodes, size, view, lights, ground=None, glow=None, live=None, world=0.05, soft=0.06, rims=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = bpy.context.scene
    nodes = nodes()
    names = list(dict.fromkeys(name for node in nodes for _, name, _ in node.parts))
    made = dress(names, glow or {})
    for node in nodes:
        kit.build(node, made)
    lamps = [softbox(*light) for light in lights]
    camera(*view)
    if ground:
        floor = catcher(*ground)
        for lamp in lamps[:rims]:
            spare(lamp, floor)
    stage.world = bpy.data.worlds.new("studio")
    stage.world.use_nodes = True
    next(n for n in stage.world.node_tree.nodes if n.type == "BACKGROUND").inputs["Color"].default_value = (world, world, world * 1.05, 1)
    stage.render.engine = "CYCLES"
    stage.cycles.device = "CPU"
    stage.cycles.samples = 96 if SCALE == 1 else 40
    stage.cycles.use_adaptive_sampling, stage.cycles.adaptive_threshold = True, 0.02
    stage.cycles.use_denoising = True
    stage.cycles.max_bounces, stage.cycles.sample_clamp_indirect = 6, 4.0
    stage.cycles.caustics_reflective = stage.cycles.caustics_refractive = False
    stage.render.film_transparent = True
    stage.view_settings.view_transform = "Standard"
    stage.render.resolution_x, stage.render.resolution_y = size
    stage.render.resolution_percentage = round(100 * SCALE)
    stage.render.image_settings.file_format = "PNG"
    stage.render.image_settings.color_mode = "RGBA"
    stage.render.filepath = str(OUT / f"{slug}.png")
    bpy.context.view_layer.update()
    where = {"ratio": size[0] / size[1]}
    if live:
        where["film"] = film(next(n for n in nodes if n.name == f"screen:{live}"), view[2])
    bpy.ops.render.render(write_still=True)
    where["shift"] = round(feather(stage.render.filepath, soft), 4)
    (OUT / f"{slug}.json").write_text(json.dumps(where))
    print("rendered", slug, flush=True)


#: How much of the time between two frames the shutter is open.
SHUTTER = 0.5


def gpu():
    """Cycles draws a film on the graphics processor, or on the processor where there is none that it knows."""
    if "cycles" not in bpy.context.preferences.addons:
        bpy.ops.preferences.addon_enable(module="cycles")
    chosen = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP"):
        try:
            chosen.compute_device_type = kind
        except TypeError:
            continue
        chosen.refresh_devices()
        for device in chosen.devices:
            device.use = device.type == kind
        # A kernel cut to fit the scene draws a little faster, once it has taken minutes to compile
        chosen.kernel_optimization_level = "OFF"
        return "GPU"
    return "CPU"


def engine(stage, size):
    stage.render.engine = "CYCLES"
    stage.cycles.device = gpu()
    stage.cycles.samples, stage.cycles.use_adaptive_sampling, stage.cycles.adaptive_threshold = 48 if SCALE == 1 else 32, True, 0.02
    stage.cycles.use_denoising, stage.cycles.denoising_use_gpu = True, True
    stage.cycles.denoising_prefilter, stage.cycles.denoising_quality = "FAST", "BALANCED"
    stage.cycles.max_bounces, stage.cycles.sample_clamp_indirect = 5, 4.0
    stage.cycles.caustics_reflective = stage.cycles.caustics_refractive = False
    stage.render.film_transparent = True
    stage.view_settings.view_transform = "Standard"
    stage.render.resolution_x = stage.render.resolution_y = size
    stage.render.resolution_percentage = 100


def settle(t):
    """From 0 to 1: away gently, then a long time coming to rest."""
    s = 1 - (1 - t) ** 1.7
    return s ** 3 * (s * (6 * s - 15) + 10)


def showcase(slug, size, seconds, poses, rests, wakes, takes, lights, sky, crf, world=0.02):
    """One unbroken take of two laptops, `front` and `beside`. Between the `rests`, [(from, to, pose), ...], they and the camera are on the move.

    A pose is where the camera is (eye, aim, lens) and where each laptop is (at, turn, opened). Poses that a rest names
    after its own bend the way there towards them. `wakes` are what shines from each screen onto the metal around it, and how
    far the picture on it is faded up: [(second, shine, level), ...].
    """
    size = round(size * SCALE)
    macs = ("front", "beside")
    count = round(seconds * reel.FPS)
    flat_ = lambda pose: np.concatenate([np.ravel(value) for value in (*pose["camera"], *pose["front"], *pose["beside"])]).astype(float)
    def state(frame):
        """Everything that moves, as one row of numbers."""
        t = frame / reel.FPS
        after = next((rest for rest in rests if rest[1] >= t), (seconds, seconds, rests[0][2]))
        before = max((rest for rest in rests if rest[0] <= t), key=lambda rest: rest[0])
        ease = settle((t - before[1]) / (after[0] - before[1])) if t > before[1] else 0
        way = [flat_(poses[name]) for name in (before[2], *after[3:], after[2])]
        while len(way) > 1:
            way = [a * (1 - ease) + b * ease for a, b in zip(way, way[1:])]
        return np.append(way[0], [np.interp(t, [key[0] for key in wakes[name]], [key[k] for key in wakes[name]]) for name in macs for k in (1, 2)])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = bpy.context.scene
    nodes = {name: macbook(name) for name in macs}
    everything = [node for name in macs for node in nodes[name]]
    made = dress(list(dict.fromkeys(name for node in everything for _, name, _ in node.parts)), {"glint": ((0.05, 0.09, 0.22), 1.0)})
    for node in everything:
        kit.build(node, made)
    for light in lights:
        softbox(*light)
    camera((0, 0, 1), (0, 0, 0), 50)
    lookout = stage.camera
    lookout.rotation_mode = "QUATERNION"
    shine = {name: next(n for n in made[f"panel:{name}"].node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Emission Color"] for name in macs}
    stage.world = bpy.data.worlds.new("studio")
    stage.world.use_nodes = True
    next(n for n in stage.world.node_tree.nodes if n.type == "BACKGROUND").inputs["Color"].default_value = (world, world, world * 1.1, 1)

    def pose(row):
        """Puts everything in its place."""
        eye, aim, lens = row[0:3], row[3:6], row[6]
        lookout.location, lookout.data.lens = place(eye), lens
        lookout.rotation_quaternion = (place(aim) - place(eye)).to_track_quat("-Z", "Y")
        for name, (x, y, z, yaw, opened, light, _) in zip(macs, (np.append(row[7:12], row[17:19]), np.append(row[12:17], row[19:21]))):
            base, lid, _ = nodes[name]
            base.thing.location, base.thing.rotation_mode, base.thing.rotation_euler = place((x, y, z)), "XYZ", (0, 0, radians(yaw))
            lid.thing.rotation_mode, lid.thing.rotation_euler = "XYZ", (radians(90 - opened), 0, 0)
            shine[name].default_value = (light, light * 1.02, light * 1.03, 1)

    def corners():
        """Where the four corners of each screen are in the frame, in pixels."""
        bpy.context.view_layer.update()
        quads = []
        for name in macs:
            w, h, _ = SCREENS[name]
            panel = nodes[name][2].thing.matrix_world
            seen = [world_to_camera_view(stage, lookout, panel @ kit.Vector((x * w / 2, 0, y * h / 2))) for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            quads.append([(at.x * size, (1 - at.y) * size) for at in seen])
        return np.array(quads)

    # A frame that is like the one before it is drawn once. A draft draws each rest, and nothing between them
    rows = [state(frame) for frame in range(count)]
    same = [0]
    for frame in range(1, count):
        same.append(same[-1] if np.allclose(rows[frame], rows[same[-1]], atol=1e-7) else frame)
    frames = [round((a + b) / 2 * reel.FPS) for a, b, *_ in rests] if SCALE < 1 else range(count)
    drawn = sorted({same[frame] for frame in frames})

    for frame in range(-1, count + 1):
        pose(state(frame % count))
        for thing, what in [(lookout, "location"), (lookout, "rotation_quaternion"), (lookout.data, "lens"),
                            *((shine[name], "default_value") for name in macs),
                            *((nodes[name][k].thing, what) for name in macs for k, what in ((0, "location"), (0, "rotation_euler"), (1, "rotation_euler")))]:
            thing.keyframe_insert(what, frame=frame)

    engine(stage, size)
    for name in macs:
        aov = bpy.context.view_layer.aovs.add()
        aov.name, aov.type = name, "VALUE"
    stage.render.use_motion_blur, stage.render.motion_blur_shutter = True, SHUTTER
    stage.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    stage.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"
    stage.render.image_settings.exr_codec = "DWAA"

    quads = {}
    for frame in frames:
        moving = same.count(same[frame]) == 1
        opens = np.linspace(-SHUTTER / 2, SHUTTER / 2, 7) if moving else [0]
        if same[frame] not in quads:
            seen = []
            for shift in opens:
                stage.frame_set(frame + (-1 if shift < 0 else 0), subframe=shift % 1)
                seen.append(corners())
            quads[same[frame]] = np.array(seen)
    plates = OUT / f"{slug}-plates"
    plates.mkdir(exist_ok=True)
    for done, frame in enumerate(drawn, 1):
        path = plates / f"{frame:04}.exr"
        if not path.exists():
            stage.render.filepath = str(path)
            stage.frame_set(frame)
            bpy.ops.render.render(write_still=True)
        print(f"rendered {slug} {done}/{len(drawn)}", flush=True)
    levels = [dict(zip(macs, row[[18, 20]])) for row in rows]
    playing = {name: (TAKES / f"{slug}-{name}.mkv", start) for name, start in takes.items()}
    pairs = [(frame, same[frame]) for frame in frames]
    # Around the middle of the frame, what the hardware keeps to at rest. Close up the desk may run out of it, but never the screen
    edges = []
    for a, b, name, *_ in rests:
        frame = same[round((a + b) / 2 * reel.FPS)]
        if name == "close":
            edges.append(quads[frame][0, 0] / size)
        else:
            rows_, columns = np.nonzero(reel.plate(plates / f"{frame:04}.exr", macs)[1][..., 0] > 0.9)
            edges.append(np.array([(columns.min(), rows_.min()), (columns.max() + 1, rows_.max() + 1)]) / size)
        print(f"rendered {name} {np.round([edges[-1].min(0), edges[-1].max(0)], 3).tolist()}", flush=True)
    across, down = 2 * np.abs(np.concatenate(edges) - 0.5).max(0)
    (OUT / f"{slug}.json").write_text(json.dumps({"across": round(across, 4), "down": round(down, 4)}))
    if SCALE < 1:
        reel.cut(slug, size, pairs, plates, quads, levels, playing, sky, lambda frame, picture: reel.save(OUT / f"{slug}-{frame:04}.png", picture))
        return
    encoder = reel.encoder(OUT / f"{slug}.mp4", size, crf)
    def show(frame, picture):
        if not frame:
            reel.save(OUT / f"{slug}.png", picture)
        encoder.stdin.write(picture.tobytes())
    reel.cut(slug, size, pairs, plates, quads, levels, playing, sky, show)
    encoder.stdin.close()
    assert encoder.wait() == 0


def feather(path, share):
    """Leave no shadow where the picture ends: the faint shade that covers all of the ground goes, and the rest fades out. The device keeps its edges. Returns how far off centre it stands."""
    picture = bpy.data.images.load(path)
    w, h = picture.size
    pixels = np.empty(w * h * 4, np.float32)
    picture.pixels.foreach_get(pixels)
    pixels = pixels.reshape(h, w, 4)
    across = np.minimum(np.arange(w), np.arange(w)[::-1])[None, :]
    up = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None]
    alpha, edge = pixels[..., 3], np.concatenate([pixels[0, :, 3], pixels[-1, :, 3], pixels[:, 0, 3], pixels[:, -1, 3]])
    shade = float(np.median(edge))
    device = alpha > 0.985
    stands = np.flatnonzero(device.any(0))
    for axis in (0, 1):
        for step in (-1, 1, -2, 2):
            device = device | np.roll(device, step, axis)
    near = np.clip(np.minimum(across, up) / (share * w), 0, 1)
    fade = np.where(device, 1, near * near * (3 - 2 * near))
    pixels[..., 3] = np.where(alpha > 0.985, alpha, np.clip((alpha - shade) / (1 - shade), 0, 1) * fade)
    picture.pixels.foreach_set(pixels.ravel())
    picture.save()
    return 0.5 - float(stands[0] + stands[-1] + 1) / (2 * w)


def turned(nodes, y, at=(0.0, 0.0, 0.0)):
    """Everything on one turntable."""
    table = Node("table", at, (0, radians(y), 0))
    for node in nodes:
        node.parent = node.parent or table
    return [table, *nodes]


def desk_keyboard(at, y):
    """The studio's keyboard without its cable, which drops behind a desk that isn't here."""
    nodes = keyboard.make()
    nodes[0].parts = [part for part in nodes[0].parts if part[1] != "mint"]
    nodes[0].pivot, nodes[0].turn = at, (0, radians(y), 0)
    return nodes


def thor_scene():
    # It rests on a wedge, so that both of its screens face the viewer, and below the window on the display
    lean, base = radians(38), np.array([-0.030, 0.0530, 0.2700])
    handheld = thor("thor-top", "thor-bottom", tuple(base), (lean, 0, 0), 138)
    wedge = Node("wedge", (base[0], 0, base[2]))
    side = np.array([(0.030, 0), (0.026, 0.0280), (-0.024, 0.0680), (-0.036, 0)])
    wedge.add(slab(side, 0.076, 0.0010).at(0, 0, -0.038).rot(y=-pi / 2), "graphite-metal")
    # From the plug, along the desk and round behind the display
    way = kit.turn(lean)
    end = way @ np.array([0, 0.0068, 0.0460 + 0.0240]) + base
    path = curve([end, end + way @ np.array([0, 0, 0.007]), (base[0] + 0.016, 0.0022, base[2] + 0.088), (base[0] + 0.075, 0.0022, base[2] + 0.080), (0.118, 0.0022, 0.235), (0.128, 0.0022, 0.110), (0.105, 0.0022, 0.000), (0.080, 0.0022, -0.090)], 160)
    lead = Node("lead")
    lead.add(tube(path, 0.0017, 12), "cable")
    return turned([*display("thorddd", "graphite-metal", 0.62, 0.150, 10), *handheld, wedge, lead], 8)


KEY, COOL, WARM, SKY = (1.0, 0.98, 0.95), (0.80, 0.90, 1.0), (1.0, 0.82, 0.62), (0.93, 0.96, 1.0)

STAGES = {
    # Space Black against the night, over the limb of the planet. The sky's own colours rim the laptops.
    "vinskal": lambda: showcase(
        "vinskal", 1920, 17.8,
        poses={
            "hero": {"camera": ((0, 0.260, 1.18), (0, 0.0965, 0), (76,)), "front": ((0, 0, 0), (17,), (108,)), "beside": ((0.62, 0, 0.10), (-46,), (52,))},
            "light": {"camera": ((0, 0.370, 1.50), (0.0185, 0.0750, -0.05), (71,)), "front": ((-0.074, 0.022, -0.14), (18,), (108,)), "beside": ((0.066, -0.020, 0.13), (-20,), (106,))},
            # They go round each other, wide enough apart to pass
            "part": {"camera": ((0, 0.420, 2.00), (0, 0.0800, -0.05), (71,)), "front": ((-0.24, 0.030, -0.18), (-6,), (108,)), "beside": ((0.24, -0.030, 0.18), (6,), (106,))},
            "pass": {"camera": ((0, 0.420, 2.00), (0, 0.0800, -0.05), (71,)), "front": ((-0.24, -0.030, 0.18), (-6,), (108,)), "beside": ((0.24, 0.030, -0.18), (6,), (106,))},
            "dark": {"camera": ((0, 0.370, 1.50), (-0.0200, 0.0680, -0.05), (68,)), "front": ((-0.066, -0.020, 0.13), (20,), (108,)), "beside": ((0.074, 0.022, -0.14), (-18,), (106,))},
            "close": {"camera": ((-0.03, 0.190, 0.62), (0.028, 0.1080, -0.05), (56,)), "front": ((0, 0, 0), (-14,), (108,)), "beside": ((0.62, 0.022, -0.30), (-40,), (106,))},
        },
        rests=[(0, 1.3, "hero"), (3.3, 6.9, "light"), (8.8, 10.9, "dark", "part", "pass"), (12.9, 15.9, "close")],
        wakes={
            "front": [(0, 0.03, 1), (14.63, 0.03, 1), (14.82, 0.55, 1), (17.3, 0.55, 1), (17.8, 0.03, 1)],
            "beside": [(0, 0, 0), (1.6, 0, 0), (2.4, 0.6, 1), (12.8, 0.6, 1), (12.9, 0, 0)],
        },
        takes={"front": -reel.FADE, "beside": 1.6},
        # A rim from each side, a wide sheet over the decks, and two strips below the viewer's eye that draw the front edges
        lights=[((-0.72, 0.30, -0.42), (0, 0.08, 0), (0.26, 1.1), 13, WARM), ((0.72, 0.34, -0.38), (0, 0.09, 0), (0.24, 1.1), 22, COOL),
                ((-0.34, 0.98, -0.26), (0, 0.02, 0.04), (0.7, 0.40), 15, SKY), ((-0.20, 1.05, 0.40), (0, 0, 0.08), (1.2, 0.35), 5, SKY),
                ((0.52, -0.17, 0.80), (0, 0, 0.10), (0.9, 0.10), 2.6, SKY), ((-0.55, -0.17, 0.78), (0, 0, 0.05), (0.8, 0.10), 2.2, (1.0, 0.92, 0.84))],
        # The limb, how far the planet's middle is below it, and the colours from its night side out into the sky. Both ends are
        # the stage's own black, so that a tall stage shows no edge above or below the film
        sky=(0.665, 1.6, [(-0.235, "#05070e"), (-0.10, "#081222"), (-0.023, "#143354"), (-0.004, "#2f6a98"), (0, "#d9f9ff"), (0.004, "#fce8c7"),
                         (0.019, "#fdbc78"), (0.06, "#ee7b3c"), (0.13, "#a8443a"), (0.215, "#54273a"), (0.32, "#1f1729"), (0.46, "#05070e")]),
        crf=26),
    "corp": lambda: scene(
        "corp", lambda: turned(display("corp", "aluminium"), -15), (2000, 1700),
        ((0, 0.330, 1.75), (0, 0.218, 0), 106),
        [((-1.1, 1.3, 1.0), (0, 0.2, 0), (0.9, 0.9), 34, KEY), ((1.3, 0.8, 0.2), (0, 0.2, 0), (0.4, 1.2), 22, COOL), ((0, 1.6, -0.5), (0, 0.1, 0), (1.6, 0.6), 20, WARM)],
        ("floor", 0), live="corp", world=0.35),
    "ridu-station": lambda: scene(
        "ridu-station", lambda: [*phone("ridu-remielle", (0.0385, 0.0100, -0.050), (radians(-4), radians(16), radians(-5))),
                                 *phone("ridu-station", (-0.0215, -0.0060, 0.012), (radians(-5), radians(24), radians(4)))], (1700, 1900),
        ((0, 0.005, 0.62), (0.003, 0, 0), 122),
        [((-0.24, 0.42, 0.62), (0, 0, 0), (0.60, 0.60), 7.0, KEY), ((-0.55, 0.05, 0.05), (0, 0, 0), (0.12, 0.7), 4.5, WARM), ((0.55, 0.15, 0.10), (0, 0, 0), (0.12, 0.7), 4.0, KEY)],
        ("wall", -0.105), live="ridu-station", world=0.45, soft=0.09),
    "seoulwalk": lambda: scene(
        "seoulwalk", lambda: [*phone("seoulwalk-route", (0.0385, 0.0100, -0.050), (radians(-4), radians(16), radians(-5))),
                              *phone("seoulwalk", (-0.0215, -0.0060, 0.012), (radians(-5), radians(24), radians(4)))], (1700, 1900),
        ((0, 0.005, 0.62), (0.003, 0, 0), 122),
        [((-0.24, 0.42, 0.62), (0, 0, 0), (0.60, 0.60), 7.0, KEY), ((-0.55, 0.05, 0.05), (0, 0, 0), (0.12, 0.7), 4.5, WARM), ((0.55, 0.15, 0.10), (0, 0, 0), (0.12, 0.7), 4.0, KEY)],
        ("wall", -0.105), live="seoulwalk", world=0.45, soft=0.09),
    # Black on blue, so the rims are the drawing. The sticks light themselves.
    "thorddd": lambda: scene(
        "thorddd", thor_scene, (2000, 2240),
        ((0, 0.560, 1.42), (0, 0.108, 0.10), 106),
        [((-0.80, 0.70, -0.25), (0, 0.1, 0.05), (0.25, 0.9), 16, COOL), ((0.85, 0.65, -0.20), (0, 0.1, 0.05), (0.25, 0.9), 16, COOL),
         ((0, 1.1, 0.25), (0, 0, 0.08), (0.9, 0.5), 6, KEY), ((-0.45, 0.45, 1.1), (0, 0.08, 0.1), (0.6, 0.5), 3.2, KEY)],
        ("floor", 0), glow={"halo": ((0.22, 0.80, 1.0), 1.0)}, soft=0.17),
    "rr-custom-homes": lambda: scene(
        "rr-custom-homes", lambda: turned(laptop("rr-custom-homes", "aluminium"), -13), (2000, 1400),
        ((0, 0.270, 1.30), (-0.006, 0.094, 0), 122),
        [((0.60, 0.80, 0.60), (0, 0.05, 0), (0.6, 0.6), 9, KEY), ((-0.85, 0.45, 0.0), (0, 0.08, 0), (0.25, 0.9), 7, WARM), ((0, 0.9, -0.45), (0, 0.05, 0), (1.1, 0.4), 7, KEY)],
        ("floor", 0), live="rr-custom-homes", world=0.35),
    # The board in front is one of the six on the site.
    "thock-co": lambda: scene(
        "thock-co", lambda: turned([*display("thock-co", "graphite-metal"), *desk_keyboard((-0.036, 0, 0.215), 3)], 13), (2000, 1860),
        ((0, 0.520, 1.78), (0, 0.186, 0.04), 104),
        [((-1.2, 0.8, -0.3), (0, 0.2, 0), (0.35, 1.3), 20, (1.0, 0.42, 0.72)), ((1.2, 0.8, -0.3), (0, 0.2, 0), (0.35, 1.3), 20, (0.62, 0.52, 1.0)),
         ((0, 1.5, 0.5), (0, 0, 0.2), (1.0, 0.6), 7, KEY), ((-0.6, 0.7, 1.6), (0, 0.05, 0.2), (0.9, 0.6), 5, KEY)],
        ("floor", 0), glow={"led": ((0.85, 0.18, 0.70), 2.0), "keyglow": ((0.80, 0.16, 0.62), 0.45)}, live="thock-co"),
    # The storefront's own night: its pink from one side, and wet road from the other.
    "kslop": lambda: scene(
        "kslop", lambda: turned(display("kslop", "graphite-metal"), 15), (2000, 1700),
        ((0, 0.330, 1.75), (0, 0.218, 0), 106),
        [((-1.2, 0.8, -0.3), (0, 0.2, 0), (0.35, 1.3), 22, (1.0, 0.36, 0.62)), ((1.2, 0.8, -0.3), (0, 0.2, 0), (0.35, 1.3), 22, COOL),
         ((0, 1.5, 0.4), (0, 0, 0.1), (1.0, 0.6), 8, KEY), ((-0.7, 0.7, 1.5), (0, 0.1, 0.1), (0.9, 0.6), 5, KEY)],
        ("floor", 0), live="kslop", world=0.10),
}

for slug in PICKED or STAGES:
    STAGES[slug]()
