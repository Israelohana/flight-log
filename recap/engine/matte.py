"""Cut the rider and bike out of the footage.

Writes one grey PNG per clip frame. ISNet finds the main foreground object (rider plus bike,
not only the person); optical flow then steadies the edge from frame to frame.
"""
import shutil

import cv2
import numpy as np
import onnxruntime as ort

from .common import MODELS
from .footage import FPS, H, W, flow, read_clip, source_times, warp


class Matter:
    def __init__(self, name):
        path = MODELS / name
        if not path.exists():
            raise SystemExit(f"Missing segmentation model {path} (see README)")
        self.net = ort.InferenceSession(str(path), providers=ort.get_available_providers())
        self.input = self.net.get_inputs()[0].name

    def __call__(self, rgb):
        h, w = rgb.shape[:2]
        x = cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_LINEAR).astype(np.float32)
        out = self.net.run(None, {self.input: ((x - 128) / 256).transpose(2, 0, 1)[None]})[0].squeeze()
        return np.clip(cv2.resize(out, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1)


def main_subject(m):
    """Drop detached blobs (other riders far off, signs) that do not belong to the biggest one."""
    n, lab, stats, _ = cv2.connectedComponentsWithStats((m > 0.4).astype(np.uint8))
    if n < 3:
        return m
    big = 1 + stats[1:, cv2.CC_STAT_AREA].argmax()
    near = cv2.dilate((lab == big).astype(np.uint8), np.ones((41, 41), np.uint8))
    keep = [i for i in range(1, n) if near[lab == i].any()]
    return m * cv2.dilate(np.isin(lab, keep).astype(np.uint8), np.ones((9, 9), np.uint8))


def run(member):
    cfg, cues = member.cfg, member.load("cues.json")
    seconds = source_times(cfg, cues["duration"], cues["impact"])[-1] + 1 / FPS
    folder = member.build / "matte"
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir()
    net, prev, prev_rgb, keep = Matter(cfg["matte"]["model"]), None, None, cfg["matte"]["temporal"]
    weak, n = 0, 0
    for n, (_, rgb) in enumerate(read_clip(member, seconds), 1):
        m = main_subject(net(rgb))
        if prev is not None:
            old = warp(prev, flow(rgb, prev_rgb))
            m = np.where(np.abs(old - m) < 0.6, (1 - keep) * m + keep * old, m).astype(np.float32)
        weak += (m > 0.5).mean() < 0.01
        prev, prev_rgb = m, rgb
        cv2.imwrite(str(folder / f"{n - 1:05}.png"), (m * 255).round().astype(np.uint8))
    print(f"{n} mattes at {W}x{H}; {weak} frames with almost no subject found")
