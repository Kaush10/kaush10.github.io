"""Build every model, bake the studio's light into it and write the files the page loads.

    blender --background --factory-startup --python-exit-code 1 --python assets/blender/build.py [-- --draft]

The page has no lamps. Each point of the room stores how much light reaches it from six sources, and
the page mixes those six numbers with the colours of the current mood:

    a = underglow, lamps, games recess        b = magenta LEDs, cyan LEDs and screens, night sky

Flat pieces of the room keep them in two lightmaps. Everything else keeps them in its corners.
"""
import os
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import desk  # noqa: E402
import furniture  # noqa: E402
import games  # noqa: E402
import keyboard  # noqa: E402
import kit  # noqa: E402
import materials  # noqa: E402
import music  # noqa: E402
import plan  # noqa: E402
import rig  # noqa: E402
import room  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, "..", "..", "public", "world", "models"))
MODELS = {"room": room, "furniture": furniture, "desk": desk, "rig": rig, "keyboard": keyboard, "music": music, "games": games}
DRAFT = "--draft" in sys.argv
#: The lightmaps are square. A draft makes do with a quarter of the pixels.
ATLAS = 1024 if DRAFT else 2048
#: Light is stored as a logarithm: `1 + log2(light / PEAK) / STOPS`. The page undoes it with the same numbers.
PEAK, STOPS = 4.0, 12.0
#: Tints go up to this value. A glTF colour stops at one, so the file holds a share of it.
TINT = 4.0
#: Materials whose UVs mean something. The rest drop them, which keeps their corners welded.
MAPPED = {*materials.TEXTURED, "cover", "screen", "pump", "city"}
UNLIT = {*materials.GLOW, "screen", "city"}


def log(*words):
    print(f"[{time.time() - START:6.1f}s]", *words, flush=True)


# --- Where light is measured ----------------------------------------------------------------------

def corners(thing):
    """One measuring point per vertex and normal, eased off the surface and away from its edges.

    Also gives the point each face corner reads, and the pairs of points that share an edge."""
    mesh = thing.data
    n = len(mesh.loops)
    vertex, normal = np.empty(n, int), np.empty(n * 3)
    mesh.loops.foreach_get("vertex_index", vertex)
    mesh.corner_normals.foreach_get("vector", normal)
    normal = normal.reshape(-1, 3)
    at = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", at)
    at = at.reshape(-1, 3)[vertex]
    count = np.empty(len(mesh.polygons), int)
    mesh.polygons.foreach_get("loop_total", count)
    face = np.repeat(np.arange(len(count)), count)
    centre = np.stack([np.bincount(face, at[:, k]) for k in range(3)], 1) / count[:, None]
    key = np.column_stack([vertex, np.round(normal * 24).astype(int)])
    _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    index = index.ravel()
    inward = centre[face] - at
    reach = np.linalg.norm(inward, axis=1, keepdims=True)
    inward *= np.minimum(0.0020, reach * 0.25) / np.maximum(reach, 1e-9)
    inward = np.stack([np.bincount(index, inward[:, k]) for k in range(3)], 1) / np.bincount(index)[:, None]
    point = at[first] + inward + normal[first] * 0.0005
    matrix = np.array(thing.matrix_world)
    after = np.arange(n) + 1
    after[np.cumsum(count) - 1] = np.cumsum(count) - count
    pairs = np.unique(np.sort(np.column_stack([index, index[after]]), axis=1), axis=0)
    return point @ matrix[:3, :3].T + matrix[:3, 3], normal[first] @ matrix[:3, :3].T, index, pairs


def settle(light, points, pairs, rounds):
    """Take the grain out of finely divided surfaces: each point leans on the neighbours within a few millimetres."""
    a, b = pairs[pairs[:, 0] != pairs[:, 1]].T
    near = np.exp(-(np.linalg.norm(points[a] - points[b], axis=1) / 0.006) ** 2)
    total = 1 + np.bincount(a, near, len(light)) + np.bincount(b, near, len(light))
    for _ in range(rounds):
        light = np.stack([(light[:, k] + np.bincount(a, near * light[b, k], len(light)) + np.bincount(b, near * light[a, k], len(light))) / total for k in range(3)], 1)
    return light


def probes(points, normals):
    """A tiny white card at every measuring point. Each card fills two by two pixels of an image."""
    side = int(np.ceil(np.sqrt(len(points))))
    helper = np.where(np.abs(normals[:, 2:3]) < 0.9, [[0.0, 0.0, 1.0]], [[1.0, 0.0, 0.0]])
    u = np.cross(helper, normals)
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(normals, u)
    v = np.stack([points + (a * u + b * w) * 0.0002 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1).reshape(-1, 3)
    mesh = bpy.data.meshes.new("probes")
    mesh.from_pydata(v, [], np.arange(len(v)).reshape(-1, 4).tolist())
    cell = np.stack([np.arange(len(points)) % side, np.arange(len(points)) // side], 1)
    uv = (cell[:, None] + np.array([(0, 0), (1, 0), (1, 1), (0, 1)])) / side
    mesh.uv_layers.new(name="Light").data.foreach_set("uv", uv.astype(np.float32).ravel())
    return card("probes", mesh), side


def pack(nodes):
    """Lay the flat pieces out in one square, tallest first, and give each a second set of UVs."""
    margin, x, y, row = 3, 0, 0, 0
    sized = []
    for node in nodes:
        v = np.concatenate([shape.v for shape, _, _ in node.parts])
        size = np.ptp(v, axis=0)
        a, b = sorted([k for k in range(3) if k != int(size.argmin())])
        sized.append((node, a, b, v[:, [a, b]].min(0), size[[a, b]], np.ceil(size[[a, b]] * node.dots * ATLAS / 2048).astype(int)))
    for node, a, b, low, size, dots in sorted(sized, key=lambda item: -item[5][1]):
        if x + dots[0] + 2 * margin > ATLAS:
            x, y, row = 0, y + row, 0
        if y + dots[1] + 2 * margin > ATLAS:
            raise RuntimeError("The lightmap is full. Lower the dots of a flat node.")
        shape = node.parts[0][0]
        at = shape.v[np.concatenate([np.array(face) for face in shape.f])][:, [a, b]]
        uv = ((at - low) / size * dots + margin + np.array([x, y])) / ATLAS
        node.thing.data.uv_layers.new(name="Light").data.foreach_set("uv", uv.astype(np.float32).ravel())
        x, row = x + dots[0] + 2 * margin, max(row, dots[1] + 2 * margin)
    log(f"lightmap filled to {100 * (y + row) / ATLAS:.0f}%")


def sheets(nodes):
    """White copies of the flat pieces, a hair above the real ones."""
    v, f, uv, base = [], [], [], 0
    for node in nodes:
        mesh, matrix = node.thing.data, np.array(node.thing.matrix_world)
        normal = np.array(mesh.polygons[0].normal)
        for vertex in mesh.vertices:
            v.append(matrix[:3, :3] @ (np.array(vertex.co) + normal * 0.0004) + matrix[:3, 3])
        f += [tuple(i + base for i in p.vertices) for p in mesh.polygons]
        base = len(v)
        uv += [tuple(item.uv) for item in mesh.uv_layers["Light"].data]
    mesh = bpy.data.meshes.new("sheets")
    mesh.from_pydata(np.array(v), [], f)
    mesh.uv_layers.new(name="Light").data.foreach_set("uv", np.array(uv, np.float32).ravel())
    return card("sheets", mesh)


def card(name, mesh):
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(thing)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    mesh.materials.append(material)
    for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
        setattr(thing, f"visible_{ray}", False)
    return thing


# --- The two passes -------------------------------------------------------------------------------

def light(kind, at, aim, power, channel, **settings):
    lamp = bpy.data.lights.new("bake", kind)
    lamp.energy, lamp.color = power, tuple(1.0 if k == channel else 0.0 for k in range(3))
    for key, value in settings.items():
        setattr(lamp, key, value)
    thing = bpy.data.objects.new("bake", lamp)
    place = lambda p: kit.Vector((p[0], -p[2], p[1]))
    thing.location = place(at)
    thing.rotation_euler = (place(aim) - place(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(thing)
    return thing


def shader(material):
    return next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def switch(made, strengths):
    """Turn sources on. `strengths` gives material: (red, green, blue), or "own" for a tinted LED."""
    for name in (*materials.GLOW, "screen"):
        material, principled = made[name], shader(made[name])
        links, socket = material.node_tree.links, principled.inputs["Emission Color"]
        for link in list(socket.links):
            if link.from_node.name != "Image Texture":
                links.remove(link)
        value = strengths.get(name)
        principled.inputs["Emission Strength"].default_value = 0 if value is None else materials.GLOW.get(name, (0, 3.5))[1]
        if value is None:
            continue
        nodes = material.node_tree.nodes
        if value == "own":
            split, join = nodes.new("ShaderNodeSeparateColor"), nodes.new("ShaderNodeCombineColor")
            if name == "pump":
                source = nodes["Image Texture"].outputs["Color"]
            else:
                source = nodes.new("ShaderNodeVertexColor")
                source.layer_name = "tint"
                source = source.outputs["Color"]
            links.new(source, split.inputs["Color"])
            links.new(split.outputs["Red"], join.inputs["Red"])
            links.new(split.outputs["Green"], join.inputs["Green"])
            links.new(join.outputs["Color"], socket)
        else:
            socket.default_value = (*value, 1)


def tinted(made):
    """Let the baked bounce see the painted colours, and nothing perfectly black. Returns the way back."""
    before = []
    for name in (*materials.PLAIN, *materials.TEXTURED):
        material = made[name]
        nodes, links, base = material.node_tree.nodes, material.node_tree.links, shader(material).inputs["Base Color"]
        tint, mix = nodes.new("ShaderNodeVertexColor"), nodes.new("ShaderNodeMix")
        tint.layer_name, mix.data_type, mix.blend_type = "tint", "RGBA", "MULTIPLY"
        mix.inputs[0].default_value = 1
        before.append((links, base, base.links[0].from_socket if base.links else None))
        if base.links:
            links.new(base.links[0].from_socket, mix.inputs[6])
        else:
            mix.inputs[6].default_value = [max(c, 0.02) for c in base.default_value]
        links.new(tint.outputs["Color"], mix.inputs[7])
        links.new(mix.outputs[2], base)

    def undo():
        for links, base, source in before:
            links.remove(base.links[0])
            if source:
                links.new(source, base)
    return undo


def bake(thing, size, samples):
    scene = bpy.context.scene
    picture = bpy.data.images.new("bake", size, size, float_buffer=True, alpha=False)
    picture.colorspace_settings.name = "Non-Color"
    nodes = thing.data.materials[0].node_tree.nodes
    node = nodes.new("ShaderNodeTexImage")
    node.image = picture
    nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing
    scene.cycles.samples = samples
    scene.render.bake.margin = 0 if thing.name == "probes" else 6
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, uv_layer="Light", use_clear=True)
    out = np.empty(size * size * 4, np.float32)
    picture.pixels.foreach_get(out)
    nodes.remove(node)
    bpy.data.images.remove(picture)
    return out.reshape(size, size, 4)[..., :3]


def encode(value):
    return np.clip(1 + np.log2(np.maximum(value / PEAK, 2.0 ** -STOPS)) / STOPS, 0, 1)


def smooth(pixels):
    """A small blur takes the last grain out."""
    kernel = np.array([1, 4, 6, 4, 1]) / 16
    for axis in (0, 1):
        pixels = sum(k * np.roll(pixels, i - 2, axis) for i, k in enumerate(kernel))
    return pixels


def setup():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    settings = bpy.context.preferences.addons["cycles"].preferences
    # A draft takes few enough samples for the processor, and leaves a busy card alone
    for kind in () if DRAFT else ("HIP", "OPTIX", "CUDA", "ONEAPI", "METAL"):
        try:
            settings.compute_device_type = kind
            settings.get_devices()
        except TypeError:
            continue
        cards = [d for d in settings.devices if d.type == kind]
        if cards:
            # The processor's own graphics slow a real card down
            best = [d for d in cards if "RX" in d.name or "RTX" in d.name] or cards
            for device in settings.devices:
                device.use = device in best
            scene.cycles.device = "GPU"
            break
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces, scene.cycles.transparent_max_bounces = 6, 5, 16
    scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
    scene.cycles.sample_clamp_indirect = 4.0
    world = bpy.data.worlds.new("night")
    scene.world = world
    world.use_nodes = True
    return next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")


# --- Files ----------------------------------------------------------------------------------------

def export(name, nodes, made, owned):
    """Write one model. A texture ships in the first file that uses it; later files name the material only."""
    bpy.ops.object.select_all(action="DESELECT")
    for node in nodes:
        node.thing.select_set(True)
    used = {slot.name for node in nodes if node.parts for slot in node.thing.data.materials}
    for material in used & ({*materials.TEXTURED, "pump"} & owned):
        tree = made[material].node_tree
        for node in [n for n in tree.nodes if n.type == "TEX_IMAGE"]:
            tree.nodes.remove(node)
    owned |= used
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_skins=False, export_morph=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True,
        export_image_format="WEBP", export_image_quality=86,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=15,
        export_draco_normal_quantization=10, export_draco_texcoord_quantization=14, export_draco_color_quantization=10)
    log(f"{name}.glb {os.path.getsize(path) / 1024:.0f} KB")


def tidy(node):
    """Drop UVs that no texture reads, and leave the attributes in the order the page expects."""
    mesh = node.thing.data
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers["UVMap"].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    slot, count = np.empty(len(mesh.polygons), int), np.empty(len(mesh.polygons), int)
    mesh.polygons.foreach_get("material_index", slot)
    mesh.polygons.foreach_get("loop_total", count)
    mapped = np.array([material.name in MAPPED for material in mesh.materials])
    uv[~np.repeat(mapped[slot], count)] = 0
    mesh.uv_layers["UVMap"].data.foreach_set("uv", uv.ravel())
    tint = np.empty(len(mesh.loops) * 4, np.float32)
    mesh.color_attributes["tint"].data.foreach_get("color", tint)
    tint.reshape(-1, 4)[:, :3] /= TINT
    mesh.color_attributes["tint"].data.foreach_set("color", tint)
    mesh.color_attributes.active_color = mesh.color_attributes["tint"]
    mesh.color_attributes.render_color_index = 0


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    background = setup()
    os.makedirs(OUT, exist_ok=True)
    made = materials.create()
    log("materials")
    models = {name: module.make() for name, module in MODELS.items()}
    for nodes in models.values():
        for node in nodes:
            kit.build(node, made)
    bpy.context.view_layer.update()
    every = [node for nodes in models.values() for node in nodes]
    shaped = [node for node in every if node.parts]
    triangles = {name: sum(len(p.vertices) - 2 for node in nodes if node.parts for p in node.thing.data.polygons) for name, nodes in models.items()}
    log(f"{len(every)} nodes, {sum(triangles.values())} triangles", triangles)

    flat = [node for node in shaped if node.dots]
    solid = [node for node in shaped if not node.dots]
    pack(flat)
    points, normals, pairs, index, start = [], [], [], {}, 0
    for node in solid:
        if {m.name for m in node.thing.data.materials} <= UNLIT:
            continue
        p, n, i, near = corners(node.thing)
        points.append(p), normals.append(n), pairs.append(near + start)
        index[node.name], start = i + start, start + len(p)
    points, pairs = np.concatenate(points), np.concatenate(pairs)
    cards, side = probes(points, np.concatenate(normals))
    paper = sheets(flat)
    log(f"{start} measuring points")
    undo = tinted(made)

    results = []
    middle, high = (plan.WINDOW[0] + plan.WINDOW[1]) / 2, (plan.WINDOW[2] + plan.WINDOW[3]) / 2
    opening = {"shape": "RECTANGLE", "size": plan.WINDOW[1] - plan.WINDOW[0], "size_y": plan.WINDOW[3] - plan.WINDOW[2]}
    outside = plan.WALL - 0.300
    passes = [
        ({"tape": (1, 0, 0), "bulb": (0, 1, 0), "shade": (0, 1, 0), "lightbox": (0, 0, 1)}, 0.0, lambda: [
            light("SPOT", (x, plan.TRACK_Y - 0.070, plan.TRACK_Z), aim, watts, {"lamp": 1, "games": 2}[source], spot_size=0.80, spot_blend=0.9, shadow_soft_size=0.030)
            for x, aim, source, watts in plan.SPOTS]),
        # The sky is soft. The moon is not: it throws the window across the desk and the floor.
        ({"led": "own", "pump": "own", "keyglow": (0, 1, 0), "screen": (0, 1, 0)}, 0.050, lambda: [
            light("AREA", (middle, high, outside), (middle, high - 0.300, 1.0), 150, 2, **opening),
            light("SUN", (0.900, 1.250, -1.300), (0.0, 0.0, 0.0), 11.0, 2, angle=0.012),
            light("AREA", (0.0, plan.CEILING - 0.120, 2.6), (0.0, 0.0, 0.4), 45, 2, shape="RECTANGLE", size=4.0, size_y=1.6)]),
    ]
    for strengths, ambient, lamps in passes:
        switch(made, strengths)
        background.inputs[0].default_value, background.inputs[1].default_value = (0, 0, 1, 1), ambient
        lit = lamps()
        fine = bake(cards, side * 2, 16 if DRAFT else 384)
        fine = settle(fine.reshape(side, 2, side, 2, 3).mean((1, 3)).reshape(-1, 3)[:start], points, pairs, 8 if DRAFT else 3)
        log("corners baked")
        wide = bake(paper, ATLAS, 32 if DRAFT else 512)
        log("lightmap baked, peak", *np.round(np.percentile(wide.reshape(-1, 3), 99.9, 0), 2), "middle", *np.round(np.median(wide.reshape(-1, 3), 0), 4))
        results.append((fine, wide))
        for lamp in lit:
            bpy.data.objects.remove(lamp)

    rng = np.random.default_rng(0)
    for letter, (fine, wide) in zip("ab", results):
        coded = encode(fine)
        for node in solid:
            layer = node.thing.data.color_attributes.new(f"light-{letter}", "FLOAT_COLOR", "CORNER")
            value = coded[index[node.name]] if node.name in index else np.zeros((len(node.thing.data.loops), 3))
            layer.data.foreach_set("color", np.column_stack([value, np.ones(len(value))]).astype(np.float32).ravel())
        pixels = encode(smooth(wide)) + (rng.random(wide.shape) - 0.5) / 255
        picture = bpy.data.images.new(f"light-{letter}", ATLAS, ATLAS, alpha=False)
        picture.colorspace_settings.name = "Non-Color"
        picture.pixels.foreach_set(np.dstack([np.clip(pixels, 0, 1), np.ones(wide.shape[:2])]).astype(np.float32).ravel())
        picture.file_format, picture.filepath_raw = "WEBP", os.path.join(OUT, f"light-{letter}.webp")
        picture.save(quality=90)
        log(f"light-{letter}.webp {os.path.getsize(picture.filepath_raw) / 1024:.0f} KB")

    for thing in (cards, paper):
        bpy.data.objects.remove(thing)
    undo()
    owned = set()
    for name, nodes in models.items():
        for node in nodes:
            if node.parts:
                tidy(node)
        export(name, nodes, made, owned)


START = time.time()
main()
