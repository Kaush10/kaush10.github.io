"""Materials and the textures they use. Every texture is computed here, so the pipeline has no source images."""
from math import tau

import bpy
import numpy as np

# --- Tiling noise ---------------------------------------------------------------------------------

def noise(u, v, px, py, seed=0):
    """Value noise that repeats after `px` by `py` cells across the tile."""
    table = np.random.default_rng(seed).random((py, px))
    x, y = (u % 1) * px, (v % 1) * py
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - i, y - j
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    at = lambda a, b: table[b % py, a % px]
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy


def fbm(u, v, px, py, seed=0, octaves=5):
    total, gain = 0.0, 0.5
    for k in range(octaves):
        total = total + gain * noise(u, v, px << k, py << k, seed + k)
        gain /= 2
    return total / (1 - 0.5 ** octaves)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = t[..., None]
    return np.array(a) * (1 - t) + np.array(b) * t


def tile(size, aspect=1):
    v, u = np.mgrid[0:size // aspect, 0:size]
    return (u + 0.5) / size, (v + 0.5) / (size // aspect)


def relief(height, strength):
    """A tangent-space normal map from a tiling height map in texels."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


# --- Textures: colour, roughness and normals ------------------------------------------------------

def wood(size, dark, pale, rings, seed, planks=0):
    """Grain runs along u. `planks` splits the tile into boards that do not line up."""
    u, v = tile(size)
    board = np.floor(v * planks) if planks else np.zeros_like(v)
    shift = np.random.default_rng(seed + 90).random(max(planks, 1))[board.astype(int)]
    uu, vv = u + shift, v
    drift = fbm(uu, vv, 2, 3, seed) - 0.5
    phase = (vv + drift * 0.2) * rings + 1.8 * fbm(uu, vv, 1, 4, seed + 7)
    figure = (0.5 + 0.5 * np.sin(tau * phase)) ** 2.0
    fibre = 0.6 * noise(uu, vv, 10, 260, seed + 11) + 0.4 * noise(uu, vv, 24, 512, seed + 12)
    pore = smoothstep(0.7, 0.92, noise(uu, vv, 30, 420, seed + 13)) * (0.4 + 0.6 * figure)
    color = mix(pale, dark, np.clip(figure * 0.62 + (fibre - 0.5) * 0.5 + 0.1, 0, 1))
    color = color * (1 + 0.3 * drift - 0.45 * pore + (0.3 * (shift - 0.5) if planks else 0))[..., None]
    height = 0.5 * fibre - 0.9 * pore
    if planks:
        edge = np.abs((v * planks) % 1 - 0.5)
        ends = np.abs((u + shift * 7) % 1 - 0.5)
        gap = np.maximum(smoothstep(0.488, 0.497, edge), smoothstep(0.4985, 0.4995, ends))
        color = color * (1 - 0.85 * gap)[..., None]
        height = height - 3 * gap
    return color, 0.5 + 0.22 * pore - 0.1 * (fibre - 0.5), relief(height, 1.4)


def cloud(size, slope, seed, stretch=1.0, low=1.0):
    """Tiling noise with a natural spectrum and no grid in it. `stretch` draws it out along u."""
    fy, fx = np.meshgrid(np.fft.fftfreq(size) * size, np.fft.rfftfreq(size) * size, indexing="ij")
    f = np.hypot(fx * stretch, fy)
    spectrum = np.fft.rfft2(np.random.default_rng(seed).normal(size=(size, size))) * np.where(f < low, 0, 1 / np.maximum(f, 1) ** slope)
    out = np.fft.irfft2(spectrum, s=(size, size))
    return (out - out.mean()) / out.std()


def plaster(size, seed=3):
    """Lime plaster worked with a wide brush: soft clouds, and strokes that cross."""
    broad = cloud(size, 1.9, seed)
    across, down = cloud(size, 1.5, seed + 1, 0.45, 3), cloud(size, 1.5, seed + 2, 0.45, 3).T
    which = smoothstep(-0.5, 0.5, cloud(size, 2.2, seed + 3, low=2))
    stroke = across * which + down * (1 - which)
    fine = cloud(size, 0.7, seed + 4, low=40)
    tone = 1 + 0.13 * broad + 0.045 * stroke + 0.018 * fine
    color = np.array([0.096, 0.100, 0.112]) * np.clip(tone, 0.4, 1.8)[..., None]
    return color, np.clip(0.80 + 0.03 * stroke, 0, 1), relief(0.26 * stroke, 1.0)


def hide(size, seed=60):
    """Leather: small cells with soft creases between them."""
    rng = np.random.default_rng(seed)
    u, v = tile(size)
    count = 900
    points = rng.random((count, 2))
    first = np.full((size, size), 9.0)
    second = first.copy()
    for x, y in points:
        d = np.hypot((u - x + 0.5) % 1 - 0.5, (v - y + 0.5) % 1 - 0.5)
        second = np.minimum(second, np.maximum(first, d))
        first = np.minimum(first, d)
    crease = 1 - smoothstep(0.0, 0.009, second - first)
    drift = cloud(size, 1.6, seed + 1)
    tone = 1 + 0.10 * drift - 0.35 * crease
    return np.array([0.0270, 0.0240, 0.0250]) * tone[..., None], np.clip(0.44 + 0.05 * drift + 0.2 * crease, 0, 1), relief(-2.2 * crease + 0.3 * drift, 1.0)


def knots(wide, seed=70):
    """The whole rug: a dark wool ground, a hand-drawn lattice in cream and a rust band at each end."""
    high = wide * 2 // 3
    v, u = np.mgrid[0:high, 0:wide]
    x, y = (u + 0.5) / wide * 2.7, (v + 0.5) / high * 1.8
    wobble = lambda s: 0.010 * np.sin(x * 9.1 + s) + 0.008 * np.sin(y * 11.7 + 2 * s) + 0.006 * np.sin((x + y) * 23 + 3 * s)
    cell, line = 0.450, np.zeros((high, wide))
    a, b = x + wobble(1.0), y * 1.0 + wobble(2.0)
    for way in (1, -1):
        phase = ((a + way * b * 0.75) / cell) % 1
        gap = np.minimum(phase, 1 - phase) * cell
        line = np.maximum(line, 1 - smoothstep(0.0080, 0.0125, gap))
        line = np.maximum(line, 0.75 * (1 - smoothstep(0.0030, 0.0070, np.abs(gap - 0.036))))
    rng = np.random.default_rng(seed)
    tuft = rng.random((high // 3 + 1, wide // 3 + 1)).repeat(3, 0).repeat(3, 1)[:high, :wide]
    border = np.minimum(x, 2.7 - x)
    line = line * smoothstep(0.200, 0.206, border)
    color = mix((0.044, 0.038, 0.046), (0.340, 0.295, 0.240), line * (0.72 + 0.28 * tuft))
    band = smoothstep(0.060, 0.064, border) * (1 - smoothstep(0.120, 0.124, border))
    teeth = (np.abs(((y / 0.060) % 1) - 0.5) * 0.058 + 0.150 > border) & (border > 0.140)
    color = color * (1 - band[..., None]) + np.array([0.170, 0.050, 0.026]) * band[..., None]
    color = np.where(teeth[..., None], np.array([0.250, 0.205, 0.160]), color)
    shade = 0.62 + 0.55 * tuft + 0.10 * np.sin(y * 260)
    return color * shade[..., None], np.full((high, wide), 0.95), None


def ebony(size, seed=21):
    """The desk: black stain with the oak grain just showing through."""
    u, v = tile(size)
    fibre = 0.55 * noise(u, v, 8, 240, seed) + 0.45 * noise(u, v, 20, 480, seed + 1)
    pore = smoothstep(0.74, 0.93, noise(u, v, 26, 380, seed + 2))
    drift = fbm(u, v, 2, 5, seed + 3)
    tone = 0.75 + 0.4 * drift + 0.35 * (fibre - 0.5) - 0.5 * pore
    return np.array([0.0125, 0.0120, 0.0135]) * tone[..., None], 0.36 + 0.1 * (drift - 0.5) + 0.16 * pore, relief(0.4 * fibre - pore, 0.7)


def braid(size, seed=0):
    """Two families of threads, over and under. u goes round the cable."""
    u, v = tile(size)
    a, b = (u * 6 + v * 6) % 1, (u * 6 - v * 6) % 1
    over = (np.floor(u * 6 + v * 6) + np.floor(u * 6 - v * 6)) % 2
    thread = lambda x: np.sqrt(np.clip(1 - (2 * x - 1) ** 2, 0, 1))
    height = np.where(over > 0, 0.55 + 0.45 * thread(a), 0.55 + 0.45 * thread(b)) * np.minimum(thread(a), thread(b)) ** 0.3
    return np.ones((size, size, 3)) * (0.35 + 0.65 * height)[..., None], np.full((size, size), 0.55), relief(height * size / 40, 1.0)


def pump(size):
    """The cap of the liquid cooler: a lattice of thin blades between two circles, cyan at the top and magenta below."""
    v, u = np.mgrid[0:size, 0:size]
    x, y = (u + 0.5) / size * 2 - 1, (v + 0.5) / size * 2 - 1
    r, a = np.hypot(x, y), np.arctan2(y, x)
    lattice = 0.0
    blades = 44
    swirl = 1.75 * np.log(np.maximum(r, 0.1))
    for way in (-1, 1):
        phase = (a / tau * blades + way * swirl * blades / tau) % 1
        width = 0.12 + 0.05 * (r < 0.62)
        lattice = np.maximum(lattice, 1 - smoothstep(width, width + 0.12, np.abs(phase - 0.5) * 1.0))
    spoke = (a / tau * blades) % 1
    tips = 0.9 + 0.09 * (1 - smoothstep(0.05, 0.28, np.abs(spoke - 0.5)))
    mask = smoothstep(0.455, 0.47, r) * (1 - smoothstep(tips - 0.015, tips, r))
    lit = mask * (0.16 + 0.84 * lattice)
    across = smoothstep(-0.72, 0.62, y - 0.30 * x)
    color = mix((1.0, 0.05, 0.62), (0.03, 0.72, 1.0), across)
    violet = np.exp(-((across - 0.5) / 0.22) ** 2)
    color = color * (1 - 0.55 * violet[..., None]) + np.array([0.42, 0.16, 1.0]) * (0.55 * violet[..., None])
    return color * lit[..., None]


def graffiti(size, seed=8):
    """Grip tape for the mouse: black marker patterns on white."""
    rng = np.random.default_rng(seed)
    u, v = tile(size)
    ink = np.zeros((size, size))
    for k in range(46):
        cx, cy, s = rng.random(), rng.random(), 0.035 + 0.06 * rng.random()
        dx, dy = (u - cx + 0.5) % 1 - 0.5, (v - cy + 0.5) % 1 - 0.5
        a = rng.random() * tau
        p, q = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        within = (np.abs(p) < s) & (np.abs(q) < s * (0.5 + rng.random()))
        kind = k % 6
        if kind == 0:
            mark = np.abs(p * 60 % 1 - 0.5) < 0.2
        elif kind == 1:
            mark = (np.abs(p - q) < 0.008) | (np.abs(p + q) < 0.008)
        elif kind == 2:
            mark = np.abs(np.hypot(p, q) * 45 % 1 - 0.5) < 0.18
        elif kind == 3:
            mark = np.hypot((p * 40) % 1 - 0.5, (q * 40) % 1 - 0.5) < 0.25
        elif kind == 4:
            mark = np.abs((q * 30 + 0.6 * np.abs((p * 30) % 1 - 0.5)) % 1 - 0.5) < 0.18
        else:
            mark = np.ones_like(within)
        ink = np.where(within, np.where(mark, 1.0, 0.0), ink)
    return mix((0.78, 0.78, 0.77), (0.02, 0.02, 0.022), ink), np.full((size, size), 0.85), None


# --- Images and shaders ---------------------------------------------------------------------------

def image(name, pixels, data=False):
    """A packed image from linear values. Colour images are stored in sRGB."""
    h, w = pixels.shape[:2]
    out = np.ones((h, w, 4), np.float32)
    values = np.clip(pixels if pixels.ndim == 3 else np.repeat(pixels[..., None], 3, 2), 0, 1)
    out[..., :3] = values if data else np.where(values <= 0.0031308, values * 12.92, 1.055 * values ** (1 / 2.4) - 0.055)
    picture = bpy.data.images.new(name, w, h, alpha=False)
    picture.colorspace_settings.name = "Non-Color" if data else "sRGB"
    picture.pixels.foreach_set(out.ravel())
    picture.pack()
    return picture


#: name: (base colour, roughness, metalness, extras). Colours are linear.
PLAIN = {
    # Moulded and painted
    "black": ((0.012, 0.012, 0.014), 0.55, 0, {}),
    "matte": ((0.020, 0.020, 0.023), 0.72, 0, {}),
    "satin": ((0.016, 0.016, 0.018), 0.36, 0, {}),
    "gloss": ((0.006, 0.006, 0.007), 0.12, 0, {}),
    "rubber": ((0.014, 0.014, 0.015), 0.88, 0, {}),
    "smoke": ((0.060, 0.056, 0.064), 0.22, 0, {}),
    "white": ((0.74, 0.74, 0.76), 0.46, 0, {}),
    "cap": ((0.78, 0.77, 0.75), 0.62, 0, {}),
    "print": ((0.80, 0.80, 0.80), 0.6, 0, {}),
    "ink": ((0.008, 0.008, 0.009), 0.7, 0, {}),
    "orange": ((0.90, 0.17, 0.035), 0.5, 0, {}),
    "mint": ((0.18, 0.72, 0.62), 0.5, 0, {}),
    "gel": ((0.52, 0.52, 0.60), 0.3, 0, {}),
    "board": ((0.010, 0.011, 0.014), 0.5, 0.1, {}),
    "blind": ((0.110, 0.042, 0.022), 0.5, 0, {}),
    "leaf": ((0.10, 0.10, 0.10), 0.42, 0, {}),
    "vinyl": ((0.006, 0.006, 0.007), 0.22, 0, {}),
    # Metals
    "steel": ((0.62, 0.62, 0.65), 0.26, 1, {}),
    "silver": ((0.60, 0.61, 0.65), 0.38, 1, {}),
    "graphite": ((0.10, 0.10, 0.115), 0.42, 0.9, {}),
    "gunmetal": ((0.20, 0.20, 0.23), 0.4, 0.9, {}),
    "fins": ((0.26, 0.26, 0.29), 0.34, 1, {}),
    "brass": ((0.70, 0.44, 0.17), 0.3, 1, {}),
    "prism": ((0.80, 0.80, 0.84), 0.16, 1, {}),
    # Seen through or replaced by the page
    "glass": ((0.012, 0.013, 0.018), 0.05, 0, {"alpha": 0.2}),
    "clear": ((0.10, 0.10, 0.11), 0.06, 0, {"alpha": 0.14}),
    "acrylic": ((0.030, 0.024, 0.020), 0.05, 0, {"alpha": 0.30}),
    "screen": ((0.0, 0.0, 0.0), 0.3, 0, {}),
    "city": ((0.0, 0.0, 0.0), 1.0, 0, {}),
    "cover": ((0.5, 0.5, 0.5), 0.42, 0, {}),
}

#: Things that light up: name: (colour, strength in the bake, the light group they belong to).
#: The page multiplies the colour, so the tint of each part carries its own hue.
GLOW = {
    "led": ((1, 1, 1), 220.0, "rig"),
    "keyglow": ((1, 1, 1), 22.0, "screens"),
    "tape": ((1, 1, 1), 60.0, "underglow"),
    "bulb": ((1, 1, 1), 60.0, "lamp"),
    "shade": ((1, 1, 1), 3.0, "lamp"),
    "lightbox": ((1, 1, 1), 20.0, "games"),
    "pump": ((1, 1, 1), 90.0, "rig"),
    "signal": ((1, 1, 1), 0.0, None),
}

TEXTURED = {
    "walnut": lambda: wood(1024, (0.034, 0.014, 0.0065), (0.150, 0.068, 0.031), 7, 2),
    "floor": lambda: wood(1024, (0.0200, 0.0105, 0.0070), (0.085, 0.045, 0.026), 13, 30, planks=8),
    "plaster": lambda: plaster(1024),
    "desk": lambda: ebony(1024),
    "rug": lambda: knots(1536),
    "leather": lambda: hide(384),
    "sleeving": lambda: braid(128),
    "grip": lambda: graffiti(512),
}


def create():
    made = {}

    def start(name):
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        made[name] = material
        return material, shader

    def texture(material, name, pixels, data=False):
        node = material.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image(name, pixels, data)
        return node

    for name, (color, rough, metal, extra) in PLAIN.items():
        material, shader = start(name)
        shader.inputs["Base Color"].default_value = (*color, 1)
        shader.inputs["Roughness"].default_value = rough
        shader.inputs["Metallic"].default_value = metal
        if "alpha" in extra:
            shader.inputs["Alpha"].default_value = extra["alpha"]
            material.surface_render_method = "BLENDED"
    for name, (color, strength, group) in GLOW.items():
        material, shader = start(name)
        shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = 1
        if name == "pump":
            node = texture(material, "pump", pump(512))
            material.node_tree.links.new(node.outputs["Color"], shader.inputs["Emission Color"])
    for name, make in TEXTURED.items():
        material, shader = start(name)
        links, nodes = material.node_tree.links, material.node_tree.nodes
        color, rough, normal = make()
        links.new(texture(material, name, color).outputs["Color"], shader.inputs["Base Color"])
        if np.ptp(rough) > 0.01:
            packed = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
            split = nodes.new("ShaderNodeSeparateColor")
            links.new(texture(material, f"{name}-rough", packed, True).outputs["Color"], split.inputs["Color"])
            links.new(split.outputs["Green"], shader.inputs["Roughness"])
        else:
            shader.inputs["Roughness"].default_value = float(rough.mean())
        if normal is not None:
            bump = nodes.new("ShaderNodeNormalMap")
            links.new(texture(material, f"{name}-normal", normal, True).outputs["Color"], bump.inputs["Color"])
            links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return made
