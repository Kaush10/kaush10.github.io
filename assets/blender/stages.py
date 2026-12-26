"""The devices on the /projects/ stages, lit in a studio and rendered on nothing, so that the page can put any light behind them.

Run it through scripts/render-stages.mjs, which draws what is on the screens first. It writes one PNG for each
project, and where its film goes: the numbers for the CSS perspective that lays a flat element on the screen.
"""
import json
import sys
from math import pi, radians
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import keyboard  # noqa: E402
import kit  # noqa: E402
import materials  # noqa: E402
from kit import Node, Shape, box, circle, curve, inset, join, ring, rod, rounded, slab, text, tube  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:]
PICTURES, OUT = Path(ARGS[0]), Path(ARGS[1])
SCALE = float(ARGS[2])
PICKED = ARGS[3:]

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
        if name.startswith("screen:"):
            picture = nodes.new("ShaderNodeTexImage")
            picture.image = bpy.data.images.load(str(PICTURES / f"{name[7:]}.png"))
            picture.interpolation = "Cubic"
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


def scene(slug, nodes, size, view, lights, ground=None, glow=None, live=None, world=0.05, soft=0.06):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = bpy.context.scene
    nodes = nodes()
    names = list(dict.fromkeys(name for node in nodes for _, name, _ in node.parts))
    made = dress(names, glow or {})
    for node in nodes:
        kit.build(node, made)
    for light in lights:
        softbox(*light)
    camera(*view)
    if ground:
        catcher(*ground)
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


KEY, COOL, WARM = (1.0, 0.98, 0.95), (0.80, 0.90, 1.0), (1.0, 0.82, 0.62)

STAGES = {
    # Black metal against the night: rims from both sides, and little from the front.
    "vinskal": lambda: scene(
        "vinskal", lambda: turned(laptop("vinskal", "graphite-metal"), 13), (2000, 1400),
        ((0, 0.270, 1.30), (0.006, 0.094, 0), 122),
        [((-0.62, 0.42, -0.30), (0, 0.10, 0), (0.20, 0.9), 22, WARM), ((0.66, 0.42, -0.22), (0, 0.10, 0), (0.20, 0.9), 16, COOL),
         ((0, 0.80, -0.55), (0, 0.10, -0.05), (1.2, 0.25), 5, WARM), ((-0.55, 0.75, 0.45), (0, 0, 0.05), (0.35, 0.35), 4, KEY)],
        ("floor", 0), live="vinskal"),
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
