"""Which routes appear on which sound, and where each one sits."""
import cv2
import numpy as np
from scipy.signal import fftconvolve

W, H = 1080, 1920
Q = 4  # packing works on a grid of 4 px cells
LAST_ROUTE = 1.15  # seconds between the last route and the impact


def moments(cues):
    """Flash and collapse, hung on the hits just before the impact."""
    hit = cues["impact"]
    near = [h for h in cues["hits"] if hit - 0.95 <= h["t"] <= hit - 0.5]
    flash = max(near, key=lambda h: h["strength"])["t"] if near else hit - 0.7
    return flash, max(flash + 0.15, hit - 0.45)


def share_out(n, cues, cfg):
    """Split n routes over the hits, weighted by loudness and local rhythm density."""
    end = cues["impact"] - LAST_ROUTE
    hits = [h for h in cues["hits"] if h["t"] <= end and h["strength"] >= cfg["min_strength"]]
    if not hits:
        raise SystemExit("No hits before the impact: check audio.start, audio.impact and audio.sensitivity")
    if len(hits) > n:
        hits = sorted(sorted(hits, key=lambda h: -h["strength"])[:n], key=lambda h: h["t"])
    t = np.array([h["t"] for h in hits])
    density = np.array([(np.abs(t - x) < 0.6).sum() for x in t], float)
    energy = cues["energy"]
    level = np.interp(t, np.arange(len(energy["values"])) / energy["rate"], energy["values"])
    progress = (t - t[0]) / max(1e-6, end - t[0])
    w = (np.array([h["strength"] for h in hits]) ** 2 * np.sqrt(density / density.max()) * (0.3 + level)
         * (cfg["ramp"] + progress ** 1.6))
    share = w / w.sum() * (n - len(hits))
    count = 1 + np.floor(share).astype(int)
    for i in np.argsort(-(share % 1))[:n - count.sum()]:
        count[i] += 1
    return hits, count


def footprint(parts, size, label):
    """Cells a route and its label need. Returns the mask and its origin relative to the route's centre."""
    pts = [np.array(p) for p in parts]
    pts = [(p - 50) * size / 100 for p in pts]
    every = np.vstack(pts)
    lo, hi = every.min(0), every.max(0)
    lw, lh = label
    lx, ly = (lo[0] + hi[0]) / 2, hi[1] + lh + 5
    a = np.minimum(lo, [lx - lw / 2, ly - lh]) - 6
    b = np.maximum(hi, [lx + lw / 2, ly]) + 6
    m = np.zeros(np.ceil((b - a) / Q).astype(int)[::-1], np.uint8)
    for p in pts:
        cv2.polylines(m, [np.round((p - a) / Q - .5).astype(np.int32)], False, 1, 3)
    x0, y0 = ((np.array([lx - lw / 2, ly - lh]) - a) / Q).astype(int)
    m[y0 - 1:, max(0, x0 - 1):int((lx + lw / 2 - a[0]) / Q) + 2] = 1
    return m.astype(np.float32), a, (lx, ly)


def pack(routes, busy, widths, label_size):
    """Real-shape packing: find the largest scale at which every route and label fits without touching."""
    km = np.array([r["km"] for r in routes])
    grow = np.clip((km / np.median(km)) ** 0.25, 0.82, 1.25)  # longer rides sit a little larger
    order = np.argsort(-grow, kind="stable")

    def attempt(size):
        occ = busy.copy()
        noise = np.random.default_rng(7).random(occ.shape)
        out = [None] * len(routes)
        for i in order:
            m, a, label = footprint(routes[i]["parts"], size * grow[i], (widths[i], label_size * 0.75))
            if m.shape[0] >= occ.shape[0] or m.shape[1] >= occ.shape[1]:
                return None
            kernel = m[::-1, ::-1]
            hit = fftconvolve(occ, kernel, "valid")
            ok = hit < 0.5
            if not ok.any():
                return None
            # Snuggle up to what is already there, so gaps stay usable.
            halo = cv2.blur(np.pad(occ, 6, constant_values=1), (11, 11))[6:-6, 6:-6]
            snug = fftconvolve(halo, kernel, "valid") / m.sum() + 0.03 * noise[:ok.shape[0], :ok.shape[1]]
            y, x = np.unravel_index(np.where(ok, snug, -1).argmax(), ok.shape)
            occ[y:y + m.shape[0], x:x + m.shape[1]] = np.maximum(occ[y:y + m.shape[0], x:x + m.shape[1]], m)
            centre = np.array([x, y]) * Q - a
            out[i] = (*centre, size * grow[i], *label)
        return np.array(out)

    lo, hi, best = 40.0, 170.0, None
    while hi - lo > 2:
        mid = (lo + hi) / 2
        got = attempt(mid)
        if got is None:
            hi = mid
        else:
            lo, best = mid, got
    if best is None:
        raise SystemExit("Not enough free space for the routes: raise layout.max_subject_overlap")
    print(f"routes packed at about {lo:.0f} px")
    return best


def plan(routes, cues, cfg, coverage, blocked, widths, label_size):
    limit = cfg["layout"]["max_subject_overlap"]
    busy = (cv2.resize(coverage.astype(np.float32), (W // Q, H // Q)) > limit).astype(np.float32)
    for x0, y0, x1, y1 in blocked:
        busy[max(0, int(y0 // Q)):int(y1 // Q) + 1, max(0, int(x0 // Q)):int(x1 // Q) + 1] = 1
    busy[:6], busy[-6:], busy[:, :3], busy[:, -3:] = 1, 1, 1, 1
    hits, count = share_out(len(routes), cues, cfg["audio"])
    born = np.repeat([h["t"] for h in hits], count)
    power = np.repeat([h["strength"] for h in hits], count)
    return born, power, pack(routes, busy, widths, label_size)
