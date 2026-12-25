"""Paths and config shared by every stage."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "fonts"
MODELS = ROOT / "models"


class Member:
    """One recap: a rider and a year, in members/<slug>/ (git-ignored)."""

    def __init__(self, slug):
        if not re.fullmatch(r"[A-Za-z0-9_-]+", slug):
            raise SystemExit(f"Bad member name: {slug!r}")
        self.dir = ROOT / "members" / slug
        self.raw, self.media, self.build = (self.dir / d for d in ("raw", "media", "build"))
        self.build.mkdir(parents=True, exist_ok=True)
        cfg = json.loads((ROOT / "config.default.json").read_text())
        own = self.dir / "config.json"
        for section, values in (json.loads(own.read_text()) if own.exists() else {}).items():
            if isinstance(values, dict):
                cfg[section].update(values)
            else:
                cfg[section] = values
        self.cfg = cfg

    def load(self, name):
        path = self.build / name
        if not path.exists():
            raise SystemExit(f"{path} is missing: run the earlier stage first (see README)")
        return json.loads(path.read_text())

    def save(self, name, data):
        (self.build / name).write_text(json.dumps(data, indent=1, ensure_ascii=False))

    def media_file(self, key):
        path = self.media / self.cfg["media"][key]
        if not path.exists():
            raise SystemExit(f"Missing {key}: put it at {path}")
        return path
