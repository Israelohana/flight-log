"""Which routes appear on which sound, and where each one sits."""
import numpy as np
from scipy.optimize import linear_sum_assignment

W, H = 1080, 1920


def share_out(n, hits, impact, energy):
    """Split n routes over the hits before the impact, weighted by loudness and local rhythm density."""
    hits = [h for h in hits if h["t"] < impact - 0.3]
    if not hits:
        raise SystemExit("No hits before the impact: check audio.start, audio.impact and audio.sensitivity")
    if len(hits) > n:
        hits = sorted(sorted(hits, key=lambda h: -h["strength"])[:n], key=lambda h: h["t"])
    t = np.array([h["t"] for h in hits])
    density = np.array([(np.abs(t - x) < 0.6).sum() for x in t], float)
    level = np.interp(t, np.arange(len(energy["values"])) / energy["rate"], energy["values"])
    progress = (t - t[0]) / max(1e-6, impact - t[0])
    w = np.array([h["strength"] for h in hits]) * (density / density.max()) * (0.3 + level) * (0.12 + progress ** 1.6)
    share = w / w.sum() * (n - len(hits))
    count = 1 + np.floor(share).astype(int)
    for i in np.argsort(-(share % 1))[:n - count.sum()]:
        count[i] += 1
    return hits, count


def slots(n, busy, blocked):
    """Largest grid with n free cells, given the subject's average coverage and reserved boxes."""
    integral = np.pad(busy.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    sy, sx = busy.shape[0] / H, busy.shape[1] / W
    for cw in np.arange(360, 40, -2.0):
        ch = cw * 1.22
        cols, rows = int((W - 40) // cw), int((H - 80) // ch)
        x0, y0 = (W - cols * cw) / 2, (H - rows * ch) / 2
        free = []
        for r in range(rows):
            for c in range(cols):
                x, y = x0 + c * cw, y0 + r * ch
                if any(x < b[2] and x + cw > b[0] and y < b[3] and y + ch > b[1] for b in blocked):
                    continue
                a, b, p, q = int(y * sy), int((y + ch) * sy), int(x * sx), int((x + cw) * sx)
                cover = (integral[b, q] - integral[a, q] - integral[b, p] + integral[a, p]) / max(1, (b - a) * (q - p))
                free.append((cover, x + cw / 2, y + ch / 2))
        good = [f for f in free if f[0] <= slots.limit]
        if len(good) >= n:
            return cw, np.array([g[1:] for g in good])
    raise SystemExit("The subject fills too much of the frame for this many routes: raise layout.max_subject_overlap")


def plan(routes, cues, cfg, busy, blocked):
    n = len(routes)
    slots.limit = cfg["layout"]["max_subject_overlap"]
    hits, count = share_out(n, cues["hits"], cues["impact"], cues["energy"])
    born = np.repeat([h["t"] for h in hits], count)
    power = np.repeat([h["strength"] for h in hits], count)
    levels = [c for c in cfg["layout"]["levels"] if c < n] + [n]

    # A level ends with the last hit that fits; prefer a musical transition shortly before that.
    total, starts = np.cumsum(count), [0.0]
    for cap in levels[:-1]:
        i = int(np.searchsorted(total, cap, side="right"))
        full = hits[min(i, len(hits) - 1)]["t"]
        near = [x for x in cues["transitions"] if full - 0.7 <= x <= full and x > starts[-1]]
        starts.append(max(near) if near else full)

    rng = np.random.default_rng(cfg["year"])
    homes = []
    for li, cap in enumerate(levels):
        cw, pos = slots(cap, busy, blocked)
        end = starts[li + 1] if li + 1 < len(levels) else np.inf
        here = np.flatnonzero(born < end - 1e-6)
        place = np.full((n, 2), np.nan)
        old = here[born[here] < starts[li] - 1e-6] if homes else here[:0]
        free = np.ones(len(pos), bool)
        if len(old):  # settled routes take the nearest new slot, so the wall tightens instead of shuffling
            d = np.linalg.norm(homes[-1]["pos"][old][:, None] - pos[None], axis=2)
            a, b = linear_sum_assignment(d)
            place[old[a]] = pos[b]
            free[b] = False
        new = np.setdiff1d(here, old)
        # Spread evenly: each newcomer takes the free slot farthest from recent ones.
        recent = []
        for i in new:
            idx = np.flatnonzero(free)
            score = rng.random(len(idx)) * 0.35
            for q in recent[-6:]:
                score += np.minimum(np.linalg.norm(pos[idx] - q, axis=1) / 900, 0.6)
            j = idx[score.argmax()]
            place[i], free[j] = pos[j], False
            recent.append(pos[j])
        homes.append({"start": starts[li], "cell": cw, "pos": place})
    return born, power, homes
