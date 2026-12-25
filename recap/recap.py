#!/usr/bin/env python3
"""Cycling recap engine. Usage: recap.py <stage> <member> [options]; see README.md."""
import argparse
import importlib

from engine.common import Member

STAGES = {"dataset": "dataset", "routes": "routes", "sheet": "sheet", "audio": "audio",
          "matte": "matte", "render": "render"}

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("stage", choices=STAGES)
    ap.add_argument("member")
    ap.add_argument("--stills", help="render: only these times in seconds, e.g. 2,6.5,11")
    ap.add_argument("--watermark", help="render: stamp this text on every frame")
    a = ap.parse_args()
    module = importlib.import_module(f"engine.{STAGES[a.stage]}")
    if a.stage == "render":
        module.run(Member(a.member), stills=a.stills, watermark=a.watermark)
    else:
        module.run(Member(a.member))
