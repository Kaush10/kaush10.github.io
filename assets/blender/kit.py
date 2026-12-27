"""Shapes for the studio, written the way the page reads them: metres, y up, z towards the viewer.

A Shape is plain arrays, so thousands of them can be placed before Blender sees one mesh.
A Node collects shapes into one object with materials, tints and clean normals.
"""
from dataclasses import dataclass, field
from math import cos, pi, sin, tau

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon


def turn(x=0.0, y=0.0, z=0.0):
    """Rotation matrix, applied x first, then y, then z."""
    cx, sx, cy, sy, cz, sz = cos(x), sin(x), cos(y), sin(y), cos(z), sin(z)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return rz @ ry @ rx


@dataclass
class Shape:
    v: np.ndarray
    f: list
    #: One UV per face corner, or None to project it from the box around the part.
    uv: np.ndarray | None = None

    def at(self, x=0.0, y=0.0, z=0.0):
        return Shape(self.v + np.array([x, y, z]), self.f, self.uv)

    def rot(self, x=0.0, y=0.0, z=0.0):
        return Shape(self.v @ turn(x, y, z).T, self.f, self.uv)

    def scale(self, x=1.0, y=None, z=None):
        y, z = x if y is None else y, x if z is None else z
        faces = self.f if x * y * z > 0 else [tuple(reversed(face)) for face in self.f]
        return Shape(self.v * np.array([x, y, z]), faces, self.uv)

    def bend(self, way):
        """Move every point with `way(points) -> points`."""
        return Shape(way(self.v.copy()), self.f, self.uv)


def join(*shapes):
    v, f, uv, base = [], [], [], 0
    keep = all(shape.uv is not None for shape in shapes)
    for shape in shapes:
        v.append(shape.v)
        f.extend(tuple(i + base for i in face) for face in shape.f)
        base += len(shape.v)
        if keep:
            uv.append(shape.uv)
    return Shape(np.concatenate(v), f, np.concatenate(uv) if keep else None)


# --- Outlines -------------------------------------------------------------------------------------

def rounded(w, h, r, steps=5, x=0.0, y=0.0):
    """Counter-clockwise rounded rectangle. `r` is one radius or four, from the bottom right round."""
    radii = [r] * 4 if np.isscalar(r) else r
    points = []
    for i, (sx, sy) in enumerate([(1, -1), (1, 1), (-1, 1), (-1, -1)]):
        c = max(radii[i], 1e-6)
        for k in range(steps + 1):
            a = (i - 1 + k / steps) * pi / 2
            points.append((x + sx * (w / 2 - c) + c * cos(a), y + sy * (h / 2 - c) + c * sin(a)))
    return np.array(points)


def circle(r, n=48, x=0.0, y=0.0, start=0.0):
    a = start + np.arange(n) * tau / n
    return np.stack([x + r * np.cos(a), y + r * np.sin(a)], 1)


def soften(points, radius, steps=4):
    """Round the corners of a counter-clockwise polygon. `radius` is one value or one per corner."""
    points = np.asarray(points, float)
    n = len(points)
    radii = [radius] * n if np.isscalar(radius) else radius
    out = []
    for i in range(n):
        p, a, b = points[i], points[i - 1], points[(i + 1) % n]
        u, w = a - p, b - p
        lu, lw = np.linalg.norm(u), np.linalg.norm(w)
        u, w = u / lu, w / lw
        half = np.arccos(np.clip(u @ w, -1, 1)) / 2
        reach = min(radii[i] / max(np.tan(half), 1e-6), 0.48 * lu, 0.48 * lw)
        if reach < 1e-7 or half > pi / 2 - 0.01:
            out.append(p)
            continue
        start, end = p + u * reach, p + w * reach
        for k in range(steps + 1):
            t = k / steps
            out.append((1 - t) ** 2 * start + 2 * t * (1 - t) * p + t ** 2 * end)
    return np.array(out)


def inset(outline, d):
    """Move a counter-clockwise outline inwards by `d`."""
    before, after = np.roll(outline, 1, 0), np.roll(outline, -1, 0)
    def normal(a, b):
        e = b - a
        n = np.stack([-e[:, 1], e[:, 0]], 1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    n0, n1 = normal(before, outline), normal(outline, after)
    m = n0 + n1
    m /= np.maximum((m * n0).sum(1, keepdims=True), 0.3)
    return outline + m * d


# --- Solids ---------------------------------------------------------------------------------------

def box(w, h, d, r=0.0008):
    """A box with one chamfer along every edge. The weighted normals of a Node make it read as round."""
    r = min(r, 0.49 * min(w, h, d))
    half = np.array([w, h, d]) / 2
    index, v, f = {}, [], []
    for axis in range(3):
        for s in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).T.reshape(-1, 3):
            p = half - r
            p[axis] = half[axis]
            index[(axis, *s)] = len(v)
            v.append(p * s)
    for axis in range(3):
        a, b = (axis + 1) % 3, (axis + 2) % 3
        for side in (-1, 1):
            ring = []
            for sa, sb in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = [0, 0, 0]
                s[axis], s[a], s[b] = side, sa, sb
                ring.append(index[(axis, *s)])
            f.append(tuple(ring if side > 0 else ring[::-1]))
        # The edges that run along this axis, between faces `a` and `b`.
        for sa in (-1, 1):
            for sb in (-1, 1):
                def corner(face, along):
                    s = [0, 0, 0]
                    s[axis], s[a], s[b] = along, sa, sb
                    return index[(face, *s)]
                quad = (corner(a, -1), corner(b, -1), corner(b, 1), corner(a, 1))
                f.append(quad if sa * sb > 0 else quad[::-1])
    for s in np.array(np.meshgrid([-1, 1], [-1, 1], [-1, 1])).T.reshape(-1, 3):
        tri = tuple(index[(axis, *s)] for axis in range(3))
        f.append(tri if s.prod() > 0 else tri[::-1])
    return Shape(np.array(v), f)


def block(w, h, d):
    """Six plain faces, for things that come by the hundred."""
    v = np.array([(x, y, z) for z in (-d, d) for y in (-h, h) for x in (-w, w)]) / 2
    return Shape(v, [(4, 5, 7, 6), (1, 0, 2, 3), (5, 1, 3, 7), (0, 4, 6, 2), (6, 7, 3, 2), (0, 1, 5, 4)])


def slab(outline, depth, r=0.0, holes=(), back=True):
    """Extrude an outline from z = 0 to z = depth. `r` eases the outer rims, `holes` cut through and run clockwise."""
    outline = np.asarray(outline, float)
    r = min(r, depth * 0.49)
    rings = [(outline, 0.0), (outline, depth)] if r <= 0 else [
        (inset(outline, r), 0.0), (outline, r), (outline, depth - r), (inset(outline, r), depth)]
    n = len(outline)
    v = [np.column_stack([ring, np.full(n, z)]) for ring, z in rings]
    f = []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    base = len(rings) * n
    front = [np.arange(n) + (len(rings) - 1) * n]
    rear = [np.arange(n)]
    for hole in holes:
        hole = np.asarray(hole, float)
        m = len(hole)
        v += [np.column_stack([hole, np.zeros(m)]), np.column_stack([hole, np.full(m, depth)])]
        for i in range(m):
            j = (i + 1) % m
            f.append((base + i, base + j, base + m + j, base + m + i))
        rear.append(np.arange(m) + base)
        front.append(np.arange(m) + base + m)
        base += 2 * m
    v = np.concatenate(v)
    for loops, up in ((front, True), (rear, False)):
        if not up and not back:
            continue
        if len(loops) == 1:
            f.append(tuple(loops[0] if up else loops[0][::-1]))
            continue
        flat = np.concatenate(loops)
        for tri in tessellate_polygon([[Vector((*v[i][:2], 0)) for i in loop] for loop in loops]):
            a, b, c = (flat[i] for i in tri)
            area = np.cross(v[b][:2] - v[a][:2], v[c][:2] - v[a][:2])
            if abs(area) < 1e-14:
                continue
            f.append((a, b, c) if (area > 0) == up else (a, c, b))
    return Shape(v, f)


def loft(outline, profile):
    """A closed solid through one outline, inset and lifted step by step along `profile`: [(inset, z), ...] from the bottom up."""
    outline = np.asarray(outline, float)
    n = len(outline)
    v = np.concatenate([np.column_stack([inset(outline, by), np.full(n, z)]) for by, z in profile])
    f = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(profile) - 1) for i in range(n)]
    return Shape(v, [*f, tuple(range(n))[::-1], tuple((len(profile) - 1) * n + i for i in range(n))])


def carve(shape, *cutters):
    """Cut solids out of a solid, the way a mill does."""
    things = []
    for solid_ in (shape, *cutters):
        mesh = bpy.data.meshes.new("carve")
        # In millimetres, as Blender merges what lies too close
        mesh.from_pydata(solid_.v * 1000, [], solid_.f)
        things.append(bpy.data.objects.new("carve", mesh))
        bpy.context.scene.collection.objects.link(things[-1])
    for cutter in things[1:]:
        cut = things[0].modifiers.new("cut", "BOOLEAN")
        cut.operation, cut.solver, cut.object = "DIFFERENCE", "EXACT", cutter
    done = things[0].evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", v)
    out = Shape(v.reshape(-1, 3) / 1000, [tuple(p.vertices) for p in done.polygons])
    things[0].to_mesh_clear()
    for thing in things:
        mesh = thing.data
        bpy.data.objects.remove(thing)
        bpy.data.meshes.remove(mesh)
    return out


def bar(w, length, d, r=0.0008, cuts=1):
    """An upright on y = 0 with a chamfered section, cut along its length so that baked light can fall off."""
    e = min(r, 0.45 * min(w, d))
    outline = np.array([(w / 2, e - d / 2), (w / 2, d / 2 - e), (w / 2 - e, d / 2), (e - w / 2, d / 2), (-w / 2, d / 2 - e), (-w / 2, e - d / 2), (e - w / 2, -d / 2), (w / 2 - e, -d / 2)])
    v = np.concatenate([np.column_stack([outline[:, 0], np.full(8, y), -outline[:, 1]]) for y in np.linspace(0, length, cuts + 1)])
    f = [(k * 8 + i, k * 8 + (i + 1) % 8, k * 8 + 8 + (i + 1) % 8, k * 8 + 8 + i) for k in range(cuts) for i in range(8)]
    return Shape(v, [*f, tuple(range(8))[::-1], tuple(cuts * 8 + i for i in range(8))])


def lathe(profile, n=48, sweep=tau):
    """Turn [radius, y] points round the y axis. List them from the bottom outside up to the top centre."""
    profile = np.asarray(profile, float)
    whole = abs(sweep - tau) < 1e-6
    cols = n if whole else n + 1
    a = np.arange(cols) * sweep / n
    v, rows = [], []
    for r, y in profile:
        if r < 1e-7:
            rows.append([sum(len(part) for part in v)] * cols)
            v.append(np.array([[0, y, 0]]))
        else:
            start = sum(len(part) for part in v)
            rows.append([start + i for i in range(cols)])
            v.append(np.stack([r * np.sin(a), np.full(cols, y), r * np.cos(a)], 1))
    f = []
    for low, high in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % cols
            face = tuple(dict.fromkeys((low[i], low[j], high[j], high[i])))
            if len(face) > 2:
                f.append(face)
    return Shape(np.concatenate(v), f)


def rod(r, length, n=24, ease=0.0):
    """A cylinder on y = 0."""
    e = min(ease, r * 0.5, length * 0.4)
    side = [(r, 0), (r, length)] if e <= 0 else [(r - e, 0), (r, e), (r, length - e), (r - e, length)]
    return lathe([(0, 0), *side, (0, length)], n)


def ring(radius, tube, n=96, sides=8):
    """A torus lying in the xy plane."""
    a, b = np.arange(n) * tau / n, np.arange(sides) * tau / sides
    r = radius + tube * np.cos(b)
    v = np.stack([(np.cos(a)[:, None] * r).ravel(), (np.sin(a)[:, None] * r).ravel(), np.tile(tube * np.sin(b), n)], 1)
    f = [(i * sides + j, ((i + 1) % n) * sides + j, ((i + 1) % n) * sides + (j + 1) % sides, i * sides + (j + 1) % sides)
         for i in range(n) for j in range(sides)]
    return Shape(v, f)


def curve(points, n):
    """`n` points along a centripetal Catmull-Rom curve, evenly spaced."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        t0 = 0.0
        t1 = t0 + max(np.linalg.norm(b - a), 1e-9) ** 0.5
        t2 = t1 + max(np.linalg.norm(c - b), 1e-9) ** 0.5
        t3 = t2 + max(np.linalg.norm(d - c), 1e-9) ** 0.5
        t = np.linspace(t1, t2, 24, endpoint=False)[:, None]
        a1 = (t1 - t) / (t1 - t0) * a + (t - t0) / (t1 - t0) * b
        a2 = (t2 - t) / (t2 - t1) * b + (t - t1) / (t2 - t1) * c
        a3 = (t3 - t) / (t3 - t2) * c + (t - t2) / (t3 - t2) * d
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
        b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    dense = np.vstack([*out, p[-2]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(dense, axis=0), axis=1))])
    want = np.linspace(0, along[-1], n)
    return np.stack([np.interp(want, along, dense[:, k]) for k in range(3)], 1)


def frames(path):
    """Rotation-minimising normals along a path."""
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    normal = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < 0.9 else [1, 0, 0])
    normal /= np.linalg.norm(normal)
    side = [normal]
    for i in range(1, len(path)):
        normal = side[-1] - (side[-1] @ t[i]) * t[i]
        side.append(normal / np.linalg.norm(normal))
    side = np.array(side)
    return t, side, np.cross(t, side)


def tube(path, r, sides=10, lap=None, flat=1.0):
    """Sweep a circle along a path. `lap` metres of path is one turn of the texture in v. `r` may vary."""
    path = np.asarray(path, float)
    n = len(path)
    t, a, b = frames(path)
    angle = np.arange(sides) * tau / sides
    radius = np.broadcast_to(np.asarray(r, float), n)[:, None, None]
    v = path[:, None] + radius * (np.cos(angle)[None, :, None] * a[:, None] + flat * np.sin(angle)[None, :, None] * b[:, None])
    f, uv = [], []
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) / (lap or 1)
    for i in range(n - 1):
        for j in range(sides):
            k = (j + 1) % sides
            f.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
            u0, u1 = j / sides, (j + 1) / sides
            uv += [(u0, along[i]), (u1, along[i]), (u1, along[i + 1]), (u0, along[i + 1])]
    f += [tuple(range(sides))[::-1], tuple((n - 1) * sides + j for j in range(sides))]
    uv += [(0.5, 0.0)] * (2 * sides)
    return Shape(v.reshape(-1, 3), f, np.array(uv) if lap else None)


def twist(path, r, strands=2, pitch=0.012, sides=8, per_turn=10):
    """A braided cable: strands wound round one path."""
    length = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
    dense = curve(path, max(24, int(length / pitch * per_turn)))
    _, a, b = frames(dense)
    phase = np.linspace(0, length / pitch * tau, len(dense))[:, None]
    return join(*(tube(dense + r * (np.cos(phase + k * tau / strands) * a + np.sin(phase + k * tau / strands) * b), r * 1.02, sides)
                  for k in range(strands)))


def quad(w, h, uv=(0, 0, 1, 1)):
    """A plane facing +z with UVs, u to the right and v up."""
    u0, v0, u1, v1 = uv
    v = np.array([[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]]) / 2
    return Shape(v, [(0, 1, 2, 3)], np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], float))


def grid(w, h, nx, ny, uv=(0, 0, 1, 1)):
    """A plane like `quad`, cut into cells so that baked light has somewhere to land."""
    u0, v0, u1, v1 = uv
    x, y = np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1)
    v = np.array([(a, b, 0) for b in y for a in x])
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    st = np.array([(u0 + (u1 - u0) * a / nx, v0 + (v1 - v0) * b / ny) for b in range(ny + 1) for a in range(nx + 1)])
    return Shape(v, f, st[np.array(f).ravel()])


def text(words, size, bold=0.0, align="CENTER", spacing=1.0, shear=0.0, depth=0.0, detail=3):
    """Letters as flat geometry facing +z, so that a logo stays sharp from any distance. `size` is the cap height."""
    data = bpy.data.curves.new("text", "FONT")
    data.body, data.align_x, data.align_y = words, align, "CENTER"
    data.space_character, data.shear, data.offset, data.resolution_u = spacing, shear, bold, detail
    data.extrude = depth / 2
    thing = bpy.data.objects.new("text", data)
    bpy.context.scene.collection.objects.link(thing)
    mesh = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get("co", v)
    faces = [tuple(p.vertices) for p in mesh.polygons]
    v = v.reshape(-1, 3)
    thing.to_mesh_clear()
    bpy.data.objects.remove(thing)
    bpy.data.curves.remove(data)
    # The font is drawn on a unit em with capitals near 0.73.
    v = v * (size / 0.73)
    v[:, 2] += depth / 2
    faces = [face if np.cross(*(v[list(face[1:3])] - v[face[0]]))[2] >= 0 else face[::-1] for face in faces] if not depth else faces
    return Shape(v, faces)


# --- Sculpted parts -------------------------------------------------------------------------------

def smin(a, b, k):
    """Union with a fillet of about `k` metres."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def capsule(p, a, b, ra, rb=None):
    a, b = np.array(a, float), np.array(b, float)
    rb = ra if rb is None else rb
    h = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - h[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * h)


def ellipsoid(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.array(r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def sculpt(distance, low, high, voxel, faces=None):
    """Mesh the zero surface of a signed distance function with surface nets, then thin it to `faces`."""
    low, high = np.array(low, float), np.array(high, float)
    n = np.ceil((high - low) / voxel).astype(int) + 1
    axes = [low[k] + np.arange(n[k]) * voxel for k in range(3)]
    field_ = np.empty(tuple(n))
    for i in range(0, n[0], 16):
        block = np.stack(np.meshgrid(axes[0][i:i + 16], axes[1], axes[2], indexing="ij"), -1)
        field_[i:i + 16] = distance(block)
    inside = field_ < 0
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cell = lambda a, c: a[c[0]:n[0] - 1 + c[0], c[1]:n[1] - 1 + c[1], c[2]:n[2] - 1 + c[2]]
    count = sum(cell(inside, c).astype(np.int8) for c in corners)
    active = (count > 0) & (count < 8)
    ids = np.full(active.shape, -1)
    ids[active] = np.arange(active.sum())
    where = np.argwhere(active)
    total, weight = np.zeros((len(where), 3)), np.zeros(len(where))
    value = {c: cell(field_, c)[active] for c in corners}
    for axis in range(3):
        for c in corners:
            if c[axis]:
                continue
            d = tuple(1 if k == axis else c[k] for k in range(3))
            a, b = value[c], value[d]
            crossing = (a < 0) != (b < 0)
            t = np.where(crossing, a / np.where(a == b, 1, a - b), 0)
            point = np.tile(np.array(c, float), (len(where), 1))
            point[:, axis] = t
            total += point * crossing[:, None]
            weight += crossing
    v = low + (where + total / weight[:, None]) * voxel
    f = []
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        a = inside[tuple(slice(0, n[k] - 1) for k in range(3))]
        shift = [slice(0, n[k] - 1) for k in range(3)]
        shift[axis] = slice(1, n[axis])
        b = inside[tuple(shift)]
        edges = np.argwhere(a != b)
        edges = edges[(edges[:, u] > 0) & (edges[:, w] > 0)]
        du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
        square = [ids[tuple((edges - s * du - t * dw).T)] for s, t in ((0, 0), (1, 0), (1, 1), (0, 1))]
        square = np.stack(square, 1)
        flip = b[tuple(edges.T)]
        square[flip] = square[flip][:, ::-1]
        f.append(square[(square >= 0).all(1)])
    f = np.concatenate(f)
    # Two Newton steps put every point on the true surface, which removes the voxel stairs.
    for _ in range(2):
        e = voxel * 0.25
        d = distance(v)
        g = np.stack([distance(v + np.eye(3)[k] * e) - distance(v - np.eye(3)[k] * e) for k in range(3)], -1) / (2 * e)
        v = v - g * np.clip(d / np.maximum((g * g).sum(-1), 0.2), -voxel, voxel)[:, None]
    shape = Shape(v, [tuple(face) for face in f])
    return thin(shape, faces) if faces else shape


def thin(shape, faces):
    mesh = bpy.data.meshes.new("thin")
    mesh.from_pydata(shape.v * 1000, [], shape.f)
    thing = bpy.data.objects.new("thin", mesh)
    bpy.context.scene.collection.objects.link(thing)
    thing.modifiers.new("t", "TRIANGULATE")
    modifier = thing.modifiers.new("d", "DECIMATE")
    modifier.ratio = min(1.0, faces / (2 * len(shape.f)))
    done = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", v)
    out = Shape(v.reshape(-1, 3) / 1000, [tuple(p.vertices) for p in done.polygons])
    thing.to_mesh_clear()
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(mesh)
    return out


def drape(shape, distance, lift=0.00012, way=(0, 1, 0), steps=24):
    """Press a flat drawing down onto a sculpted surface along `way`."""
    way = np.array(way, float)
    v = shape.v.copy()
    for _ in range(steps):
        v -= way * distance(v)[:, None] * 0.8
    return Shape(v + way * lift, shape.f, shape.uv)


def dice(shape, longest):
    """Split long edges of a flat drawing so that `drape` can bend it."""
    import bmesh
    mesh = bmesh.new()
    points = [mesh.verts.new(p) for p in shape.v]
    for face in shape.f:
        try:
            mesh.faces.new([points[i] for i in face])
        except ValueError:
            pass
    bmesh.ops.triangulate(mesh, faces=mesh.faces[:])
    for _ in range(6):
        long = [e for e in mesh.edges if e.calc_length() > longest]
        if not long:
            break
        bmesh.ops.subdivide_edges(mesh, edges=long, cuts=1)
        bmesh.ops.triangulate(mesh, faces=[f for f in mesh.faces if len(f.verts) > 3])
    mesh.verts.index_update()
    out = Shape(np.array([v.co[:] for v in mesh.verts]), [tuple(v.index for v in f.verts) for f in mesh.faces])
    mesh.free()
    return out


# --- Nodes ----------------------------------------------------------------------------------------

@dataclass
class Node:
    """One object in the exported file. Shapes are given in its own space, around `pivot`. Without shapes it is a frame for its children."""
    name: str
    pivot: tuple = (0.0, 0.0, 0.0)
    turn: tuple = (0.0, 0.0, 0.0)
    parent: "Node | None" = None
    parts: list = field(default_factory=list)
    #: Metres of surface that one texture tile covers. A part with its own UVs keeps them.
    tile: float = 1.0
    #: Lightmap pixels per metre for a flat node. Zero bakes light into the corners instead.
    dots: float = 0.0
    thing: object = None

    def add(self, shape, material, tint=(1, 1, 1)):
        self.parts.append((shape, material, tint))
        return self

    def world(self):
        matrix, at = turn(*self.turn), np.array(self.pivot, float)
        if self.parent:
            outer, origin = self.parent.world()
            return outer @ matrix, origin + outer @ at
        return matrix, at


def project(shape, tile, seed):
    """Box-project UVs with the texture's u along the longest side. Every part starts on fresh grain."""
    size = np.ptp(shape.v, axis=0)
    out = []
    for face in shape.f:
        p = shape.v[list(face)]
        # Newell's method copes with any polygon, and with slivers.
        q = np.roll(p, -1, 0)
        n = np.abs(np.cross(p, q).sum(0))
        a, b = sorted([k for k in range(3) if k != int(n.argmax())], key=lambda k: -size[k])
        out.append(p[:, [a, b]])
    return np.concatenate(out) / tile + np.array([seed * 0.377, seed * 0.731]) % 1


SHARP = 0.95


def build(node, materials):
    """Turn a node into a Blender object. The file is z up, so y and z trade places on the way in."""
    node.thing = bpy.data.objects.new(node.name, solid(node, materials) if node.parts else None)
    bpy.context.scene.collection.objects.link(node.thing)
    if node.parts:
        modifier = node.thing.modifiers.new("normals", "WEIGHTED_NORMAL")
        modifier.keep_sharp, modifier.weight, modifier.mode = True, 100, "FACE_AREA"
        bpy.context.view_layer.objects.active = node.thing
        with bpy.context.temp_override(object=node.thing, active_object=node.thing):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    x, y, z = node.pivot
    node.thing.location = (x, -z, y)
    node.thing.rotation_mode = "QUATERNION"
    swap = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)
    node.thing.rotation_quaternion = Matrix(swap @ turn(*node.turn) @ swap.T).to_quaternion()
    if node.parent:
        node.thing.parent = node.parent.thing


def solid(node, materials):
    slots, v, f, uv, mat, tint, base = [], [], [], [], [], [], 0
    for seed, (shape, name, color) in enumerate(node.parts):
        if name not in slots:
            slots.append(name)
        v.append(shape.v)
        f.extend(tuple(int(i) + base for i in face) for face in shape.f)
        base += len(shape.v)
        corners = sum(len(face) for face in shape.f)
        uv.append(shape.uv if shape.uv is not None else project(shape, node.tile, seed))
        mat += [slots.index(name)] * len(shape.f)
        color = np.asarray(color, float)
        tint.append(np.broadcast_to(color, (corners, 3)) if color.ndim == 1 else color)
    v = np.concatenate(v)
    mesh = bpy.data.meshes.new(node.name)
    mesh.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1), [], f)
    mesh.polygons.foreach_set("material_index", mat)
    mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(uv).astype(np.float32).ravel())
    layer = mesh.color_attributes.new("tint", "FLOAT_COLOR", "CORNER")
    layer.data.foreach_set("color", np.column_stack([np.concatenate(tint), np.ones(sum(map(len, tint)))]).astype(np.float32).ravel())
    for name in slots:
        mesh.materials.append(materials[name])
    mesh.validate()
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=SHARP)
    return mesh


def paint(shape, color):
    """Tint every face corner with `color(points) -> rgb`, given the corner positions."""
    corners = shape.v[np.concatenate([np.fromiter(face, int) for face in shape.f])]
    return np.asarray(color(corners), float)


def screw(r, h, slot=True):
    """A knurled thumbscrew standing on z = 0 and facing +z."""
    knurl = circle(1, 48) * (r * (1 - 0.05 * (np.arange(48) % 2)))[:, None]
    parts = [slab(knurl, h, 0.0004), rod(r * 0.74, h + 0.0004, 28, 0.0003).rot(x=pi / 2)]
    if slot:
        parts.append(box(r * 1.2, 0.0007, 0.0004, 0.0001).at(z=h + 0.0005))
    return parts
