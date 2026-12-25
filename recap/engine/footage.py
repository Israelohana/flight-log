"""Footage access: any orientation or frame rate in, exact 1080x1920 frames out."""
import json
import subprocess

import cv2
import numpy as np

W, H, FPS = 1080, 1920, 30


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=avg_frame_rate:format=duration", "-of", "json", str(path)],
                         check=True, capture_output=True, text=True).stdout
    d = json.loads(out)
    n, m = map(int, d["streams"][0]["avg_frame_rate"].split("/"))
    return n / m, float(d["format"]["duration"])


def source_times(cfg, duration, impact):
    """Clip time shown at each video frame: normal speed, then easing into slow motion at the impact."""
    f = cfg["footage"]
    t = np.arange(round(duration * FPS)) / FPS
    k = np.clip((t - impact) / 0.5, 0, 1)
    rate = f["speed"] * (1 + (f["slow_motion"] - 1) * k * k * (3 - 2 * k))
    return np.r_[0, np.cumsum(rate[:-1])] / FPS


def read_clip(member, seconds):
    """Decode the needed part once. ffmpeg handles phone rotation; crop to 9:16 around focus_x."""
    path, cfg = member.media_file("footage"), member.cfg["footage"]
    fps, length = probe(path)
    if cfg["start"] + seconds > length + 0.05:
        raise SystemExit(f"Footage too short: need {seconds:.1f}s from {cfg['start']}s, the clip has {length:.1f}s")
    fps = min(fps, 60)
    vf = (f"fps={fps},scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,"
          f"crop={W}:{H}:(iw-{W})*{cfg['focus_x']}:(ih-{H})/2")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(cfg["start"]), "-i", str(path), "-t", str(seconds + 0.1),
                          "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    size = W * H * 3
    while len(buf := p.stdout.read(size)) == size:
        yield fps, np.frombuffer(buf, np.uint8).reshape(H, W, 3)
    if p.wait():
        raise SystemExit("ffmpeg could not decode the footage")


def flow(a, b):
    """Optical flow a -> b, computed at quarter size."""
    small = [cv2.cvtColor(cv2.resize(x, (W // 4, H // 4), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2GRAY)
             for x in (a, b)]
    f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(*small, None)
    return cv2.resize(f, (W, H)) * 4


GRID = np.stack(np.meshgrid(np.arange(W), np.arange(H)), axis=-1).astype(np.float32)


def warp(img, f):
    m = GRID + f.astype(np.float32)
    return cv2.remap(img, m[..., 0], m[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
