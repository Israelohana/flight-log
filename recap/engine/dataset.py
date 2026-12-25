"""Raw Strava pages -> one de-duplicated list of rides plus verified totals."""
import csv
import json
from datetime import datetime, timedelta

CYCLING = {"Ride", "MountainBikeRide", "GravelRide", "VirtualRide", "EBikeRide",
           "EMountainBikeRide", "Velomobile", "Handcycle"}


def totals(rides):
    return {
        "rides": len(rides),
        "km": sum(r["distance_m"] for r in rides) / 1000,
        "moving_s": sum(r["moving_s"] for r in rides),
        "elevation_m": sum(r["elevation_m"] for r in rides),
    }


def read_raw(member):
    rides = {}
    for page in sorted(member.raw.glob("*.json")):
        for a in json.loads(page.read_text())["activities"]:
            if a["sport_type"] not in CYCLING or not a["start_local"].startswith(str(member.cfg["year"])):
                continue
            s = a["summary"]
            virtual = a["sport_type"] == "VirtualRide"
            rides[a["id"]] = {
                "id": a["id"], "name": a["name"], "sport": a["sport_type"], "start": a["start_local"],
                "distance_m": s.get("distance") or 0, "moving_s": s.get("moving_time") or 0,
                "elapsed_s": s.get("elapsed_time") or s.get("moving_time") or 0,
                "elevation_m": s.get("elevation_gain") or 0,
                "indoor": virtual or bool(a.get("is_trainer")),
                "polyline": "" if virtual else a.get("reduced_polyline") or "",
            }
    return sorted(rides.values(), key=lambda r: r["start"])


def overlap(a, b):
    """Shared clock time as a fraction of the shorter recording."""
    spans = []
    for r in (a, b):
        start = datetime.fromisoformat(r["start"])
        spans.append((start, start + timedelta(seconds=r["elapsed_s"])))
    shared = (min(spans[0][1], spans[1][1]) - max(spans[0][0], spans[1][0])).total_seconds()
    return max(0, shared) / max(1, min(a["elapsed_s"], b["elapsed_s"]))


def dedupe(rides, cfg):
    """Nobody rides twice at once: overlapping recordings are one ride. The longest wins."""
    forced = set(cfg["force_drop"])
    keep, dropped = [], [dict(r, duplicate_of="config") for r in rides if r["id"] in forced]
    for r in sorted(rides, key=lambda r: (-r["distance_m"], -r["moving_s"])):
        if r["id"] in forced:
            continue
        twin = next((k for k in keep if overlap(r, k) >= cfg["min_overlap"]), None)
        if twin and r["id"] not in cfg["force_keep"]:
            dropped.append(dict(r, duplicate_of=twin["id"]))
        else:
            keep.append(r)
    return sorted(keep, key=lambda r: r["start"]), dropped


def run(member):
    raw = read_raw(member)
    rides, dropped = dedupe(raw, member.cfg["dataset"])
    out = {
        "raw": totals(raw), "all": totals(rides),
        "outdoor": totals([r for r in rides if not r["indoor"]]),
        "indoor": totals([r for r in rides if r["indoor"]]),
        "through": rides[-1]["start"],
    }
    member.save("dataset.json", {"totals": out, "rides": rides, "dropped": dropped})
    cols = ["id", "start", "sport", "indoor", "distance_m", "moving_s", "elevation_m", "name", "duplicate_of"]
    with open(member.build / "dataset.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, cols, extrasaction="ignore")
        w.writeheader()
        w.writerows(sorted(rides + dropped, key=lambda r: r["start"]))
    for name in ("raw", "all", "outdoor", "indoor"):
        t = out[name]
        minutes = round(t["moving_s"] / 60)
        print(f"{name:8}{t['rides']:4} rides {t['km']:9.1f} km  {minutes // 60}h {minutes % 60:02}m"
              f"  {t['elevation_m']:8.0f} m")
    print(f"dropped {len(dropped)} duplicate recordings; data through {out['through']}")
