"""Contact sheet of every route: PNG on black, plus a transparent SVG."""
import math

import skia

from .draw import hex_color, label_font, new_canvas, paint, route_path, text
from .routes import path_d


def run(member):
    routes = member.load("routes.json")["routes"]
    cols, cw, ch, m = 13, 200, 236, 60
    rows = math.ceil(len(routes) / cols)
    w, h = cols * cw + 2 * m, rows * ch + 2 * m
    white, orange = (hex_color(member.cfg["style"][k]) for k in ("white", "orange"))
    img, c = new_canvas(w, h)
    c.clear(skia.ColorBLACK)
    svg = []
    for i, r in enumerate(routes):
        x, y = m + (i % cols + .5) * cw, m + (i // cols) * ch + 92
        c.save()
        c.translate(x, y)
        c.scale(1.5, 1.5)
        c.drawPath(route_path(r["parts"]), paint(white, stroke=2))
        c.restore()
        text(c, f"{r['km']:.1f} KM", x, y + 112, label_font(30), paint(orange), "center")
        svg.append(f'<g transform="translate({x - 75:g} {y - 75:g}) scale(1.5)"><path d="{path_d(r["parts"])}"/></g>'
                   f'<text x="{x:g}" y="{y + 112:g}">{r["km"]:.1f} KM</text>')
    skia.Image.fromarray(img, skia.kRGBA_8888_ColorType).save(str(member.build / "contact-sheet.png"), skia.kPNG)
    s = member.cfg["style"]
    (member.build / "contact-sheet.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"><style>path{{fill:none;stroke:{s["white"]};'
        f'stroke-width:2;stroke-linecap:round;stroke-linejoin:round}}text{{fill:{s["orange"]};text-anchor:middle;'
        'font:600 30px "Barlow Condensed",sans-serif}</style>' + "".join(svg) + "</svg>\n")
    print(f"contact sheet: {len(routes)} routes, {w}x{h}")
