"""GPS -> anonymous, individually normalised vector routes.

Privacy: places where many rides start or end (home, usually) become exclusion zones. Each zone's
centre is shifted by a private random offset, so the cut ends do not circle the real address.
Every ride also loses its first and last stretch. Coordinates, dates, names and Strava ids
stop here; only shape, distance and month go on.
"""
import json
import math
import random
import secrets

import numpy as np

SIZE, PAD = 100, 5


def decode(line):
    pts, i, acc = [], 0, [0, 0]
    while i < len(line):
        for k in (0, 1):
            shift = value = 0
            while True:
                b = ord(line[i]) - 63
                i += 1
                value |= (b & 31) << shift
                shift += 5
                if b < 32:
                    break
            acc[k] += ~(value >> 1) if value & 1 else value >> 1
        pts.append((acc[0] / 1e5, acc[1] / 1e5))
    return np.array(pts)


def metres(pts, origin):
    """Local flat projection (x east, y north); accurate to well under 1% at ride scale."""
    k = 111320
    return np.column_stack([(pts[:, 1] - origin[1]) * k * math.cos(math.radians(origin[0])),
                            (pts[:, 0] - origin[0]) * k])


def resample(xy, step=20):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
    keep = np.r_[True, np.diff(d) > 0]
    t = np.union1d(np.arange(0, d[-1], step), d[keep])
    return np.column_stack([np.interp(t, d[keep], xy[keep, i]) for i in (0, 1)]), t


def simplify(xy, eps):
    """Ramer-Douglas-Peucker."""
    keep = np.zeros(len(xy), bool)
    keep[[0, -1]] = True
    stack = [(0, len(xy) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        p, v = xy[a + 1:b] - xy[a], xy[b] - xy[a]
        n = math.hypot(*v)
        d = np.abs(p[:, 0] * v[1] - p[:, 1] * v[0]) / n if n > 1e-9 else np.hypot(*p.T)
        i = int(d.argmax())
        if d[i] > eps:
            keep[a + 1 + i] = True
            stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return xy[keep]


def private_zones(tracks, member):
    """Busy start/end places, each with a hidden offset that stays the same between runs."""
    p = member.cfg["privacy"]
    secret = member.dir / "privacy-seed"
    if not secret.exists():
        secret.write_text(secrets.token_hex(16))
    rng = random.Random(secret.read_text())
    ends = np.array([t[i] for t in tracks for i in (0, -1)])
    ride = np.repeat(np.arange(len(tracks)), 2)
    free, zones = np.ones(len(ends), bool), []
    while free.any():
        dist = np.array([np.hypot(*metres(ends, e).T) for e in ends])
        near = (dist < 300) & free
        counts = np.array([len(set(ride[row])) if free[i] else 0 for i, row in enumerate(near)])
        best = int(counts.argmax())
        if counts[best] < p["zone_min_rides"]:
            break
        centre = ends[near[best]].mean(axis=0)
        r, a = p["zone_jitter_m"] * math.sqrt(rng.random()), rng.random() * math.tau
        zones.append(centre + [r * math.sin(a) / 111320,
                               r * math.cos(a) / (111320 * math.cos(math.radians(centre[0])))])
        free &= dist[best] >= 300
    return zones


def route(track, zones, p):
    origin = track.mean(axis=0)
    xy, along = resample(metres(track, origin))
    ok = (along >= p["trim_ends_m"]) & (along <= along[-1] - p["trim_ends_m"])
    for z in zones:
        c = metres(z[None], origin)[0]
        ok &= np.hypot(*(xy - c).T) > p["zone_radius_m"]
    edges = np.flatnonzero(np.diff(np.r_[0, ok, 0]))
    parts = [xy[a:b] for a, b in zip(edges[::2], edges[1::2]) if along[b - 1] - along[a] > 150]
    if not parts:
        return None
    # Crumbs left between two cuts read as dirt at icon size.
    reach = [max(np.ptp(s, axis=0)) for s in parts]
    parts = [s for s, r in zip(parts, reach) if r >= 0.08 * max(reach)]
    pts = np.vstack(parts)
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    scale = (SIZE - 2 * PAD) / max(hi - lo)
    mid = (lo + hi) / 2
    out = [simplify((s - mid) * [scale, -scale] + SIZE / 2, 0.2).round(2) for s in parts]
    return [s.tolist() for s in out if len(s) > 1]


def path_d(parts):
    return "".join("M" + "L".join(f"{x:g} {y:g}" for x, y in s) for s in parts)


def run(member):
    rides = [r for r in member.load("dataset.json")["rides"] if not r["indoor"]]
    tracks = [decode(r["polyline"]) for r in rides]
    missing = [r["id"] for r, t in zip(rides, tracks) if len(t) < 2]
    if missing:
        raise SystemExit(f"No GPS for {missing}: mark them indoor or drop them in config.json")
    p = member.cfg["privacy"]
    zones = private_zones(tracks, member)
    folder = member.build / "svg"
    folder.mkdir(exist_ok=True)
    for old in folder.glob("route-*.svg"):
        old.unlink()
    out, hidden = [], []
    for r, t in zip(rides, tracks):
        parts = route(t, zones, p)
        n = len(out) + 1
        if not parts:  # never leaves the private zone: count its distance, never draw it
            hidden.append(r)
            continue
        out.append({"n": n, "km": r["distance_m"] / 1000, "month": int(r["start"][5:7]), "parts": parts})
        (folder / f"route-{n:03}.svg").write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}" fill="none">'
            f'<path d="{path_d(parts)}" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round"/></svg>\n')
    hidden_km = sum(r["distance_m"] for r in hidden) / 1000
    (member.build / "routes.json").write_text(json.dumps({"routes": out, "hidden_km": hidden_km}))
    print(f"{len(out)} routes, {sum(r['km'] for r in out):.1f} km, {len(zones)} private zones removed")
    for r in hidden:
        print(f"not drawn (entirely inside a private zone): {r['start'][:10]}, {r['distance_m'] / 1000:.1f} km")
