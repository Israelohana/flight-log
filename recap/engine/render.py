"""Frame-by-frame compositor. Layers, back to front:

footage > year > routes > rider cut-out > counter and statistics

Choreography: routes draw themselves on with the hits while the year fills from white to orange;
every route flashes, then all collapse into the year on the impact; the totals land around the rider.
"""
import math
import subprocess

import cv2
import numpy as np
import skia

from .draw import font, hex_color, label_font, new_canvas, paint, route_path, text
from .footage import FPS, H, W, flow, read_clip, source_times, warp
from .timeline import moments, plan

DRAW = 0.32  # seconds a route takes to draw itself
LABEL = 22


def spring(t, stiff=11, wobble=20):
    """0 to 1 with a light overshoot, settled within about 0.4 s."""
    return 0.0 if t < 0 else 1 - math.exp(-stiff * t) * math.cos(wobble * t)


def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def mix(a, b, k):
    k = min(1.0, max(0.0, k))
    return skia.Color(*(round(f(a) + (f(b) - f(a)) * k) for f in (skia.ColorGetR, skia.ColorGetG, skia.ColorGetB)))


class Backdrop:
    """Neutral stand-in while there is no footage (media.footage = null)."""

    def __init__(self, cfg):
        c = hex_color(cfg["style"]["background"])
        rgb = np.array([skia.ColorGetR(c), skia.ColorGetG(c), skia.ColorGetB(c)], np.float32)
        y, x = np.mgrid[0:H, 0:W].astype(np.float32)
        light = 1.25 - 0.75 * np.hypot((x - W / 2) / W, (y - H * 0.4) / H)
        grain = np.random.default_rng(0).normal(0, 1.2, (H, W, 1))  # hides banding
        self.still = np.clip(rgb * light[..., None] + grain, 0, 255).astype(np.uint8)
        self.matte = np.zeros((H, W), np.uint8)

    def at(self, t):
        return self.still, self.matte

    def busy(self, until):
        return np.zeros((192, 108))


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
        self.cfg, self.cues, self.clip = member.cfg, member.load("cues.json"), clip
        data, self.totals = member.load("routes.json"), member.load("dataset.json")["totals"]
        self.routes = data["routes"]  # chronological: the first hit is January
        self.km = np.cumsum([r["km"] for r in self.routes])
        self.km[-1] += data["hidden_km"]
        self.white, self.orange = (hex_color(self.cfg["style"][k]) for k in ("white", "orange"))
        self.impact = self.cues["impact"]
        self.flash, self.collapse = moments(self.cues)

        lay, self.year = self.cfg["layout"], str(self.cfg["year"])
        self.box = skia.Rect()
        font(100).measureText(self.year, bounds=self.box)
        self.year_font = font(100 * lay["year_width"] / self.box.width())
        self.year_font.measureText(self.year, bounds=self.box)
        self.cy, self.grow = lay["year_center_y"], lay["year_width_final"] / lay["year_width"]
        yw, yh = self.box.width(), self.box.height()

        self.labels = [f"{r['km']:.1f} km" for r in self.routes]
        f = label_font(LABEL)
        blocked = [((W - yw) / 2 - 14, self.cy - yh / 2 - 20, (W + yw) / 2 + 14, self.cy + yh / 2 + 16),
                   (W / 2 - 260, self.cy - yh / 2 - 175, W / 2 + 260, self.cy - yh / 2)]
        self.born, self.power, self.spots = plan(self.routes, self.cues, self.cfg, clip.busy(self.impact), blocked,
                                                 [f.measureText(s) for s in self.labels], LABEL)
        self.paths = [route_path(r["parts"]) for r in self.routes]
        self.tracks = []
        for r in self.routes:  # distance along each drawing, to steer the bright tip
            xy = np.vstack([np.array(p) - 50 for p in r["parts"]])
            step = np.hypot(*np.diff(xy, axis=0).T)
            step[np.cumsum([len(p) for p in r["parts"]])[:-1] - 1] = 0
            d = np.r_[0, np.cumsum(step)]
            self.tracks.append((d / d[-1], xy))
        self.targets = self.glyph_points(len(self.routes))

        # Closing lines wait for the hit nearest their turn; the strongest one wins.
        later = [h for h in self.cues["hits"] if h["t"] > self.impact + 0.2 and h["strength"] >= 0.35]

        def turn(want, reach=0.22):
            near = [h for h in later if abs(h["t"] - want) < reach]
            return max(near, key=lambda h: h["strength"])["t"] if near else want
        self.reveal = [turn(self.impact + d) for d in (0.32, 0.80, 1.30)]
        self.recap = turn(self.cues["duration"] - 1.15)

    def glyph_points(self, n):
        a, c = new_canvas(W, H)
        self.year_text(c, paint(skia.ColorWHITE))
        ys, xs = np.nonzero(a[::6, ::6, 3] > 128)
        pts = np.column_stack([xs, ys]) * 6.0
        return pts[np.random.default_rng(1).choice(len(pts), n, replace=len(pts) < n)]

    def year_text(self, c, p):
        c.drawString(self.year, W / 2 - self.box.centerX(), self.cy - self.box.centerY(), self.year_font, p)

    def value(self, t):
        """Outdoor km on screen; each route adds its distance while it draws."""
        n = np.flatnonzero(self.born <= t)
        if not len(n):
            return 0.0
        done = np.clip((t - self.born[n]) / 0.2, 0, 1)
        return float((np.diff(np.r_[0, self.km])[n] * done).sum())

    def draw_year(self, c, t):
        since = t - self.impact
        s = 1 + (self.grow - 1) * spring(since, 9, 15)
        beat = max((self.power[i] * math.exp(-14 * (t - self.born[i])) for i in np.flatnonzero(self.born <= t)[-8:]),
                   default=0)
        s += 0.008 * beat
        c.save()
        c.translate(W / 2, self.cy)
        c.scale(s, s)
        c.translate(-W / 2, -self.cy)
        heat = math.exp(-5 * since) if since >= 0 else ease((t - self.impact + 0.12) / 0.12)
        if heat > 0.02:  # bloom on the impact
            glow = paint(self.orange, 0.9 * heat)
            glow.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle, 38))
            self.year_text(c, glow)
        self.year_text(c, paint(self.white))
        level = self.value(t) / self.km[-1]
        if level > 0:
            top, bottom = self.cy - self.box.height() / 2, self.cy + self.box.height() / 2
            calm = math.sin(math.pi * min(1, level)) ** 0.5 if level < 1 else 0
            surface = bottom - (bottom - top) * level
            points = [skia.Point(0, bottom + 40)]
            for x in range(0, W + 1, 12):
                wave = 9 * math.sin(x / 150 + 4.2 * t) + 5 * math.sin(x / 67 - 5.5 * t)
                points.append(skia.Point(x, surface + calm * wave * (1 + beat) - (3 if level >= 1 else 0)))
            points.append(skia.Point(W, bottom + 40))
            c.save()
            c.clipPath(skia.Path.Polygon(points, True), skia.ClipOp.kIntersect, True)
            self.year_text(c, paint(mix(self.orange, skia.Color(255, 190, 120), heat * 0.8)))
            c.restore()
        c.restore()

    def draw_routes(self, c, t):
        lit = math.exp(-6 * (t - self.flash)) if t >= self.flash else 0
        k = max(0.0, min(1.0, (t - self.collapse) / (self.impact - self.collapse))) ** 2.2
        gone = max(0.0, 1 - max(0.0, t - self.collapse + 0.1) * 7)
        f = label_font(LABEL)
        for i, path in enumerate(self.paths):
            age = t - self.born[i]
            if age < 0:
                break
            x, y, size, lx, ly = self.spots[i]
            drawn = 1 - (1 - min(1, (age + 1 / FPS) / DRAW)) ** 1.6
            s = 0.72 + 0.28 * spring(age, 12, 19)
            s *= 1 + 0.05 * lit
            px, py = x + (self.targets[i][0] - x) * k, y + (self.targets[i][1] - y) * k
            u = size / 100 * s * (1 - 0.72 * k)
            hot = math.exp(-6 * age)
            c.save()
            c.translate(px, py)
            c.scale(u, u)
            for color, alpha, w in ((skia.ColorBLACK, 0.25, 8.5), (mix(self.orange, self.white, 0.85 * lit), 1, 4)):
                p = paint(color, alpha * (1 - k ** 5), w * (1 + 0.5 * hot * self.power[i] + 0.25 * lit) / max(u, 0.2))
                if drawn < 1:
                    p.setPathEffect(skia.TrimPathEffect.Make(0, drawn))
                c.drawPath(path, p)
            tip = 1 - ease((age - DRAW) / 0.12)
            if tip > 0:
                d, xy = self.tracks[i]
                c.drawCircle(float(np.interp(drawn, d, xy[:, 0])), float(np.interp(drawn, d, xy[:, 1])), 6.5 / u,
                             paint(self.white, tip))
            c.restore()
            alpha = ease((age - 0.12) / 0.16) * gone
            if alpha > 0:
                for p in (paint(skia.ColorBLACK, 0.4 * alpha, 4), paint(self.white, alpha)):
                    text(c, self.labels[i], x + lx, y + ly, f, p, "center")

    def draw_counter(self, c, t):
        o, a = self.totals["outdoor"]["km"], self.totals["all"]["km"]
        k = ease((t - self.reveal[0]) / 0.7)
        km = self.value(t) + (a - o) * k
        since = t - self.impact
        s = 1 + (self.grow - 1) * spring(since, 9, 15)
        base = self.cy - self.box.height() / 2 * s - 34
        f, g = font(118 * s), font(62 * s)
        number = f"{round(km):,}"
        w, u = f.measureText(number), g.measureText("KM")
        x = (W - w - u - 14) / 2
        text(c, number, x, base, f, paint(self.white))
        text(c, "KM", x + w + 14, base, g, paint(self.white))
        show = ease((t - self.reveal[0]) / 0.2) * (1 - ease((t - self.recap + 0.2) / 0.2))
        if show > 0:
            text(c, f"{round(o):,} OUTDOOR  +  {round(a) - round(o):,} INDOOR", W / 2, base - 128 * s, label_font(42),
                 paint(self.white, show), "center")

    def draw_stats(self, c, t):
        a = self.totals["all"]
        minutes = round(a["moving_s"] / 60)
        items = [(f"{a['rides']}", "RIDES", 245, 1090), (f"{round(a['elevation_m']):,}", "M ELEVATION", W - 245, 1090),
                 (f"{minutes // 60}H {minutes % 60:02}M", "MOVING TIME", 245, 1320)]
        leave = 1 - ease((t - self.recap + 0.2) / 0.2)
        for (big, unit, x, y), at in zip(items, self.reveal):
            age = t - at
            if age < 0 or leave <= 0:
                continue
            c.save()
            c.translate(x, y)
            s = 0.8 + 0.2 * spring(age, 12, 17)
            c.scale(s, s)
            alpha = min(1, (age * FPS + 1) / 3) * leave
            fit = min(1, 370 / font(112).measureText(big))
            text(c, big, 0, 0, font(112 * fit), paint(self.white, alpha), "center")
            text(c, unit, 0, 62, font(46), paint(self.orange, alpha), "center")
            c.restore()
        if t >= self.recap:
            words = [f"{a['rides']} rides", f"{minutes // 60}h {minutes % 60:02}m", f"{round(a['elevation_m']):,} m elevation"]
            f, gap = label_font(50), 46
            x = (W - sum(f.measureText(s) for s in words) - 2 * gap) / 2
            y, alpha = self.cy - self.box.height() / 2 * self.grow - 196, ease((t - self.recap) / 0.15)
            for i, s in enumerate(words):
                if i:
                    c.drawCircle(x - gap / 2, y - 16, 7, paint(self.orange, alpha))
                x += text(c, s, x, y, f, paint(self.white, alpha)) + gap

    def frame(self, t, src, watermark=None):
        rgb, matte = self.clip.at(src)
        back, c = new_canvas(W, H)
        self.draw_year(c, t)
        if t < self.impact:
            self.draw_routes(c, t)
        hold = 1 - matte[..., None].astype(np.float32) / 255
        img = rgb * (1 - back[..., 3:] / 255 * hold) + back[..., :3] * hold
        front, c = new_canvas(W, H)
        self.draw_counter(c, t)
        self.draw_stats(c, t)
        if watermark:
            text(c, watermark, W / 2, 60, label_font(34), paint(self.white, 0.7), "center")
        img = img * (1 - front[..., 3:] / 255) + front[..., :3]
        return np.clip(img + 0.5, 0, 255).astype(np.uint8)


def run(member, stills=None, watermark=None):
    cues = member.load("cues.json")
    src = source_times(member.cfg, cues["duration"], cues["impact"])
    scene = Scene(member, Clip(member, src[-1] + 1 / FPS) if member.cfg["media"]["footage"] else Backdrop(member.cfg))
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
