"""A film of the devices themselves. Blender renders the hardware with its screens dark. Here the light goes behind it,
what was filmed for the screens goes into its glass, and the frames go to ffmpeg one at a time.
"""
import subprocess

import numpy as np
import OpenImageIO as oiio

FPS = 60
#: Seconds over which the end of a take turns into its start, so that the film has no seam.
FADE = 0.5

DECODE = np.where(np.arange(256) <= 10, np.arange(256) / 255 / 12.92, ((np.arange(256) / 255 + 0.055) / 1.055) ** 2.4).astype(np.float32)
STEPS = np.linspace(0, 1, 1 << 14)
ENCODE = (255 * np.where(STEPS <= 0.0031308, STEPS * 12.92, 1.055 * STEPS ** (1 / 2.4) - 0.055)).astype(np.float32)


def develop(light, grain):
    """From light to 8 bits. The grain breaks up the steps in the night, and stands still so that it costs the film nothing."""
    return np.clip(ENCODE[(np.clip(light, 0, 1) * (len(STEPS) - 1)).astype(np.int32)] + grain, 0, 255).astype(np.uint8)


def horizon(size, limb, radius, stops):
    """The limb of a planet across the middle at `limb`. `stops` go out from it: [(shares of the frame, colour), ...], below it first."""
    y, x = (np.mgrid[0:size, 0:size].astype(np.float32) + 0.5) / size
    out = np.hypot(x - 0.5, y - limb - radius) - radius
    at = [stop for stop, _ in stops]
    # Colours are mixed as the page's own gradients mix them, not as light
    coded = np.stack([np.interp(out, at, [int(hex_[i:i + 2], 16) / 255 for _, hex_ in stops]) for i in (1, 3, 5)], -1)
    return np.where(coded <= 0.04045, coded / 12.92, ((coded + 0.055) / 1.055) ** 2.4).astype(np.float32)


class Take:
    """What was filmed for one screen, a frame at a time and in order."""

    def __init__(self, path):
        size = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", path],
                              capture_output=True, text=True, check=True).stdout
        self.width, self.height = map(int, size.strip().split(","))
        self.pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=in_range=pc:out_range=pc:in_color_matrix=bt601,format=rgb24",
                                      "-fps_mode", "passthrough", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)

    def next(self):
        size = self.width * self.height * 3
        data = self.pipe.stdout.read(size)
        assert len(data) == size, "the take is shorter than the film"
        return np.frombuffer(data, np.uint8).reshape(self.height, self.width, 3)

    def close(self):
        self.pipe.kill()
        self.pipe.wait()


def onto(quad, width, height):
    """The projective map from the pixels of a picture to `quad`, its corners in the frame: top left, top right, bottom right, bottom left."""
    rows = []
    for (x, y), (u, v) in zip([(0, 0), (width, 0), (width, height), (0, height)], quad):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]
    rows = np.array(rows, float)
    return np.append(np.linalg.solve(rows[:, :8], rows[:, 8]), 1).reshape(3, 3)


def warp(picture, quads, size):
    """The picture on its screen, averaged over the time that the shutter is open. Returns the part of the frame that it covers as well."""
    low = np.maximum(np.floor(quads.min((0, 1))).astype(int) - 2, 0)
    high = np.minimum(np.ceil(quads.max((0, 1))).astype(int) + 2, size)
    if (high <= low).any():
        return None, None
    region = oiio.ROI(low[0], high[0], low[1], high[1])
    source, total = oiio.ImageBuf(picture), 0
    for quad in quads:
        # OpenImageIO multiplies a row by the matrix
        matrix = onto(quad, *picture.shape[1::-1]).T.ravel()
        total = total + oiio.ImageBufAlgo.warp(source, tuple(map(float, matrix)), "lanczos3", 0.0, False, "clamp", region).get_pixels(oiio.FLOAT)
    return np.clip(total / len(quads), 0, 1), (slice(low[1], high[1]), slice(low[0], high[0]))


def plate(path, screens):
    """The hardware as light and how much of it covers the frame, then where each screen shows."""
    file, layers, part = oiio.ImageInput.open(str(path)), {}, 0
    while file.seek_subimage(part, 0):
        name = file.spec().channelnames[0].split(".")[-2]
        if name in ("Combined", *screens):
            layers[name] = file.read_image(part, 0, 0, 4, oiio.FLOAT)
        part += 1
    file.close()
    light = layers.pop("Combined")
    return light[..., :3], light[..., 3:], layers


def encoder(path, size, crf):
    """Takes frames as raw 8-bit RGB. They are in sRGB and say so: Chrome shows a film with the transfer curve of BT.709 up to ten levels off its still.
    Without weighted prediction, as that takes a dissolve on one screen for a fade of the frame, and lifts the night around it."""
    return subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{size}x{size}", "-r", str(FPS), "-i", "-",
         "-vf", "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd+full_chroma_int,format=yuv420p,"
                "setparams=range=tv:color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709",
         "-an", "-threads", "6", "-c:v", "libx264", "-preset", "slower", "-crf", str(crf), "-weightp", "none", "-maxrate", "4M", "-bufsize", "8M",
         "-movflags", "+faststart", str(path)], stdin=subprocess.PIPE)


def cut(slug, size, frames, plates, quads, levels, takes, sky, show):
    """Lights the frames one by one and hands each to `show(frame, picture)`.

    `frames` pairs every frame with the one whose plate it shares. `takes` are what plays on each screen, as (file, the second of the
    film that it starts on). The first starts before the film does, and its beginning dissolves into its end.
    """
    back = horizon(size, *sky)
    grain = np.random.default_rng(7).uniform(0, 1, (size, size, 1)).astype(np.float32)
    lead, count = round(FADE * FPS), len(levels)
    rolling = {name: Take(str(path)) for name, (path, _) in takes.items()}
    head, seen, on = [], None, dict.fromkeys(takes)
    wanted = dict(frames)
    for name, (_, start) in takes.items():
        if start < 0:
            head = [rolling[name].next() for _ in range(lead)]
    for frame in range(max(wanted) + 1):
        for name, (_, start) in takes.items():
            if start * FPS <= frame and (start < 0 or levels[frame][name] > 0):
                on[name] = rolling[name].next()
        if frame not in wanted:
            continue
        if wanted[frame] != seen:
            seen = wanted[frame]
            metal, cover, screens = plate(plates / f"{seen:04}.exr", takes)
            still = back * (1 - cover) + metal
            picture = develop(still, grain)
        picture, lit = picture.copy(), []
        for k, name in enumerate(takes):
            if on[name] is None or not levels[frame][name]:
                continue
            showing, late = on[name], frame - (count - lead)
            if takes[name][1] < 0 and late >= 0:
                # Mixed as the eye sees it. Mixed as light, white would hold on to the last frame and then go out
                gone = (late + 1) / (lead + 1)
                showing = np.rint(showing + (head[late].astype(np.float32) - showing) * gone * gone * (3 - 2 * gone)).astype(np.uint8)
            laid, part = warp(DECODE[showing], quads[seen][:, k], size)
            if part:
                lit.append((part, laid * screens[name][part] * levels[frame][name]))
        for part, light in lit:
            still[part] += light
        for part, _ in lit:
            picture[part] = develop(still[part], grain[part])
        for part, light in lit:
            still[part] -= light
        show(frame, picture)
    for take in rolling.values():
        take.close()


def save(path, picture):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{picture.shape[1]}x{picture.shape[0]}", "-i", "-", str(path)],
                   input=picture.tobytes(), check=True)
