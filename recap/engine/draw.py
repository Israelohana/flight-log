"""Skia helpers shared by the contact sheet and the video."""
import numpy as np
import skia

from .common import FONTS

_faces = {}


def font(size, name="Anton-Regular"):
    if name not in _faces:
        _faces[name] = skia.Typeface.MakeFromFile(str(FONTS / f"{name}.ttf"))
    f = skia.Font(_faces[name], size)
    f.setSubpixel(True)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    return f


def label_font(size):
    return font(size, "BarlowCondensed-SemiBold")


def paint(color, alpha=1.0, stroke=None):
    p = skia.Paint(AntiAlias=True, Color=color)
    p.setAlphaf(max(0.0, min(1.0, alpha)))
    if stroke:
        p.setStyle(skia.Paint.kStroke_Style)
        p.setStrokeWidth(stroke)
        p.setStrokeCap(skia.Paint.kRound_Cap)
        p.setStrokeJoin(skia.Paint.kRound_Join)
    return p


def hex_color(value):
    v = value.lstrip("#")
    return skia.Color(*(int(v[i:i + 2], 16) for i in (0, 2, 4)))


def route_path(parts):
    """Route in its 0-100 box, re-centred on the origin."""
    b = skia.PathBuilder() if hasattr(skia, "PathBuilder") else skia.Path()
    for part in parts:
        b.moveTo(part[0][0] - 50, part[0][1] - 50)
        for x, y in part[1:]:
            b.lineTo(x - 50, y - 50)
    return b.detach() if hasattr(b, "detach") else b


def text(canvas, s, x, y, f, p, align="left"):
    w = f.measureText(s)
    canvas.drawString(s, x - {"left": 0, "center": w / 2, "right": w}[align], y, f, p)
    return w


def new_canvas(w, h):
    """RGBA premultiplied array plus a canvas drawing into it."""
    a = np.zeros((h, w, 4), np.uint8)
    return a, skia.Canvas(a, colorType=skia.kRGBA_8888_ColorType, alphaType=skia.kPremul_AlphaType)
