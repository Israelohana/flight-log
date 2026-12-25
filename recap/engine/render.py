"""Frame-by-frame compositor. Layers, back to front:

footage > year > routes > rider cut-out > counter and closing statistics
"""
import math
import subprocess

import cv2
import numpy as np
import skia

from .draw import font, hex_color, label_font, new_canvas, paint, route_path, text
from .footage import FPS, H, W, flow, read_clip, source_times, warp
from .timeline import plan

CONVERGE = 0.6  # seconds the routes need to reach the year


def pop(t):
    """Damped spring: visible on the hit itself, about 12% overshoot, settled within 0.4 s."""
    return 0.0 if t < 0 else 1 - 0.72 * math.exp(-11 * t) * math.cos(20 * t)


def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


class Clip:
    """Footage and mattes at any clip time; in-between frames use optical flow."""

    def __init__(self, member, seconds):
        self.frames = []
        for self.fps, rgb in read_clip(member, seconds):
            self.frames.append(cv2.imencode(".jpg", rgb[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 97])[1])
        self.mattes = sorted((member.build / "matte").glob("*.png"))
        if len(self.mattes) != len(self.frames):
            raise SystemExit("Mattes do not match the footage: run the matte stage again")
        self.cache = {}

    def frame(self, i):
        if i not in self.cache:
            rgb = cv2.imdecode(self.frames[i], cv2.IMREAD_COLOR)[..., ::-1].copy()
            m = cv2.imread(str(self.mattes[i]), cv2.IMREAD_GRAYSCALE)
            if len(self.cache) > 3:
                self.cache.pop(next(iter(self.cache)))
            self.cache[i] = rgb, m
        return self.cache[i]

    def at(self, t):
        x = min(t * self.fps, len(self.frames) - 1)
        i, k = int(x), x - int(x)
        if k < 0.04 or i + 1 >= len(self.frames):
            return self.frame(i)
        if k > 0.96:
            return self.frame(i + 1)
        (a, ma), (b, mb) = self.frame(i), self.frame(i + 1)
        ab, ba = flow(a, b), flow(b, a)
        return tuple(cv2.addWeighted(warp(p, -k * ab), 1 - k, warp(q, -(1 - k) * ba), k, 0)
                     for p, q in ((a, b), (ma, mb)))

    def busy(self, until):
        """Average subject coverage before the impact, small."""
        idx = np.linspace(0, min(len(self.mattes) - 1, until * self.fps), 24).astype(int)
        return np.mean([cv2.resize(cv2.imread(str(self.mattes[i]), 0), (108, 192), interpolation=cv2.INTER_AREA)
                        for i in idx], axis=0) / 255


class Scene:
    def __init__(self, member, clip):
        self.cfg, self.cues = member.cfg, member.load("cues.json")
        data, self.totals = member.load("routes.json"), member.load("dataset.json")["totals"]
        self.routes = data["routes"]
        # Chronological order: the first beat is January, the last one before the impact is today.
        self.paths = [route_path(r["parts"]) for r in self.routes]
        self.km = np.cumsum([r["km"] for r in self.routes])
        self.km[-1] += data["hidden_km"]
        self.white, self.orange = (hex_color(self.cfg["style"][k]) for k in ("white", "orange"))
        self.impact, self.clip = self.cues["impact"], clip
        y = self.cfg["layout"]["counter_y"]
        self.born, self.power, self.levels = plan(self.routes, self.cues, self.cfg, clip.busy(self.impact),
                                                  [(0, y - 175, 640, y + 65)])
        self.year = str(self.cfg["year"])
        f = font(100)
        b = skia.Rect()
        f.measureText(self.year, bounds=b)
        self.year_font = font(100 * (W - 50) / b.width())
        self.year_font.measureText(self.year, bounds=b)
        self.year_box = b
        self.year_base = self.cfg["layout"]["year_top"] + b.height()
        self.targets = self.glyph_points(len(self.routes))
        later = [h["t"] for h in self.cues["hits"] if h["t"] > self.impact + CONVERGE and h["strength"] > 0.2]
        self.reveal = []
        for i in range(4):  # each closing line lands on a hit when there is one near its turn
            want = self.impact + CONVERGE + 0.15 + 0.38 * i
            near = [t for t in later if abs(t - want) < 0.19 and t not in self.reveal]
            self.reveal.append(min(near, key=lambda t: abs(t - want)) if near else want)

    def glyph_points(self, n):
        a, c = new_canvas(W, H)
        text(c, self.year, W / 2 - self.year_box.centerX() + self.year_font.measureText(self.year) / 2,
             self.year_base, self.year_font, paint(skia.ColorWHITE), "center")
        ys, xs = np.nonzero(a[::6, ::6, 3] > 128)
        pts = np.column_stack([xs, ys]) * 6.0
        return pts[np.random.default_rng(1).choice(len(pts), n, replace=len(pts) < n)]

    def draw_year(self, c, t):
        first = self.born[0]
        since = t - self.impact - CONVERGE * 0.8
        s = 1.25 - 0.25 * pop(t - first) if t >= first else 0
        if not s:
            return
        s += 0.07 * math.exp(-5 * since) * math.cos(9 * since) if since > 0 else 0
        flash = math.exp(-3.5 * since) if since > 0 else 0
        c.save()
        cy = self.year_base - self.year_box.height() / 2
        c.translate(W / 2, cy)
        c.scale(s, s)
        c.translate(-W / 2, -cy)
        x = W / 2 - self.year_box.centerX()
        c.drawString(self.year, x, self.year_base, self.year_font, paint(self.orange, min(1, (t - first) * 15 + .3)))
        if flash > 0.02:
            c.drawString(self.year, x, self.year_base, self.year_font, paint(self.white, flash))
        c.restore()

    def place(self, i, t):
        """Slot and cell size; routes spring to a tighter wall when a new level starts."""
        pos = size = None
        for lv in self.levels:
            if t < lv["start"]:
                break
            if np.isnan(lv["pos"][i][0]):
                continue
            if pos is None:
                pos, size = lv["pos"][i], lv["cell"]
            else:
                k = 1 - math.exp(-9 * (t - lv["start"])) * math.cos(6 * (t - lv["start"]))
                pos, size = pos + (lv["pos"][i] - pos) * k, size + (lv["cell"] - size) * k
        return pos, size

    def draw_routes(self, c, t):
        for i, path in enumerate(self.paths):
            age = t - self.born[i]
            if age < 0:
                break
            (x, y), cell = self.place(i, t)
            s, fade = pop(age), 1.0
            hot = math.exp(-7 * age)
            if t > self.impact:
                k = min(1, max(0, (t - self.impact - 0.12 * (i * 37 % 100) / 100) / (CONVERGE - 0.12)))
                if k >= 1:
                    continue
                k = k ** 2.4
                tx, ty = self.targets[i]
                bend = math.sin(math.pi * k) * 60 * (1 if i % 2 else -1)
                x, y = x + (tx - x) * k + bend, y + (ty - y) * k
                s, fade = s * (1 - 0.7 * k), 1 - k ** 6
            art = cell * 0.74 * s
            c.save()
            c.translate(x, y - cell * 0.12)
            c.scale(art / 100, art / 100)
            width = (max(2.8, cell * 0.022) * (1 + 1.1 * hot * self.power[i])) / max(art / 100, 0.05)
            c.drawPath(path, paint(skia.ColorBLACK, 0.28 * fade, width * 2.1))
            c.drawPath(path, paint(self.white, fade, width))
            c.restore()
            label = max(0, fade - max(0, t - self.impact) * 5) * min(1, age * 12 + .2)
            if label > 0:
                f = label_font(max(17, cell * 0.17))
                yy = y + cell * 0.12 + cell * 0.41
                shade = paint(skia.ColorBLACK, 0.45 * label, max(2, cell * 0.022))
                for p in (shade, paint(self.white, label)):
                    text(c, f"{self.routes[i]['km']:.1f} KM", x, yy, f, p, "center")

    def draw_counter(self, c, t):
        alpha = 1 - ease((t - self.impact) / 0.25)
        if t < self.born[0] or alpha <= 0:
            return
        # Runs up to each new total in three frames, so the digits move with the hit.
        value = 0.0
        for i in np.flatnonzero(self.born <= t):
            step = self.km[i] - (self.km[i - 1] if i else 0)
            value += step * min(1, (t - self.born[i]) * FPS / 3 + 0.34)
        recent = max((self.power[i] * math.exp(-12 * (t - self.born[i])) for i in np.flatnonzero(self.born <= t)[-12:]),
                     default=0)
        y = self.cfg["layout"]["counter_y"]
        s = 1 + 0.06 * recent
        c.save()
        c.translate(60, y)
        c.scale(s, s)
        w = text(c, f"{round(value):,}", 0, 0, font(150), paint(self.white, alpha))
        text(c, "KM", w + 18, 0, font(64), paint(self.orange, alpha))
        c.restore()

    def draw_finale(self, c, t):
        if t < self.reveal[0]:
            return
        a, o, ind = self.totals["all"], self.totals["outdoor"], self.totals["indoor"]
        k = ease((t - self.reveal[1]) / 0.7)
        km = o["km"] + ind["km"] * k
        minutes = round(a["moving_s"] / 60)
        rows = [(f"{a['rides']}", "RIDES"), (f"{round(km):,}", "KM"),
                (f"{minutes // 60}H {minutes % 60:02}M", ""), (f"{round(a['elevation_m']):,}", "M ELEVATION")]
        y = 1090
        for i, (big, unit) in enumerate(rows):
            age = t - self.reveal[i]
            size = 170
            y += size * 0.98
            if age >= 0:
                c.save()
                c.clipRect(skia.Rect.MakeLTRB(0, y - size * 1.02, W, y + 12))
                dy = size * math.exp(-13 * age)
                w = text(c, big, 60, y + dy, font(size * 0.86), paint(self.white))
                text(c, unit, 60 + w + 20, y + dy, font(size * 0.4), paint(self.orange))
                if i == 1 and age > 0.2:
                    note = min(1, (age - 0.2) * 5)
                    f = label_font(34)
                    x = 60 + w + 118
                    text(c, f"{round(o['km']):,} OUTDOOR", x, y - 44, f, paint(self.white, note))
                    text(c, f"+ {round(a['km']) - round(o['km']):,} INDOOR", x, y - 4, f, paint(self.white, note))
                c.restore()

    def frame(self, t, src, watermark=None):
        rgb, matte = self.clip.at(src)
        back, c = new_canvas(W, H)
        self.draw_year(c, t)
        if t < self.impact + CONVERGE:
            self.draw_routes(c, t)
        img = rgb.astype(np.float32)
        hold = 1 - matte[..., None].astype(np.float32) / 255
        img = img * (1 - back[..., 3:] / 255 * hold) + back[..., :3] * hold
        dark = self.cfg["style"]["finale_scrim"] * ease((t - self.impact - 0.3) / 0.7)
        if dark > 0:  # keeps the closing numbers readable on bright footage; set to 0 to disable
            ramp = np.clip((np.arange(H) - 900) / 500, 0, 1)[:, None, None]
            img *= 1 - dark * ramp
        front, c = new_canvas(W, H)
        self.draw_counter(c, t)
        self.draw_finale(c, t)
        if watermark:
            text(c, watermark, W / 2, 110, label_font(40), paint(self.white, 0.8), "center")
        img = img * (1 - front[..., 3:] / 255) + front[..., :3]
        return np.clip(img + 0.5, 0, 255).astype(np.uint8)


def run(member, stills=None, watermark=None):
    cues = member.load("cues.json")
    src = source_times(member.cfg, cues["duration"], cues["impact"])
    scene = Scene(member, Clip(member, src[-1] + 1 / FPS))
    if stills:
        for s in stills.split(","):
            i = min(len(src) - 1, round(float(s) * FPS))
            out = member.build / f"still-{i / FPS:05.2f}.png"
            cv2.imwrite(str(out), scene.frame(i / FPS, src[i], watermark)[..., ::-1])
            print(out)
        return
    out = member.build / f"recap-{member.cfg['year']}.mp4"
    p = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
         "-i", str(member.build / "audio.wav"), "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264",
         "-preset", "slow", "-crf", "16", "-profile:v", "high", "-pix_fmt", "yuv420p", "-colorspace", "bt709",
         "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-shortest",
         "-movflags", "+faststart", str(out)], stdin=subprocess.PIPE)
    for i, s in enumerate(src):
        # Half a frame ahead: a hit shows on the frame nearest to it, never a frame late.
        p.stdin.write(scene.frame((i + 0.5) / FPS, s, watermark).tobytes())
        if i % 60 == 0:
            print(f"frame {i}/{len(src)}", flush=True)
    p.stdin.close()
    if p.wait():
        raise SystemExit("ffmpeg failed")
    print(out)
