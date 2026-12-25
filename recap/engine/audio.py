"""Soundtrack -> cue sheet: hits, beats, energy, transitions and the main impact.

Times in cues.json are seconds from the start of the chosen audio window, i.e. video time.
"""
import subprocess

import librosa
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

SR, HOP = 44100, 256
BANDS = {"low": (30, 160), "mid": (160, 2500), "high": (2500, 16000)}


def window_wav(member):
    """Decode exactly the part used in the video; the render muxes this same file."""
    a = member.cfg["audio"]
    out = member.build / "audio.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(member.media_file("audio")), "-ss", str(a["start"]),
                    "-t", str(a["duration"]), "-af", f"afade=t=out:st={a['duration'] - 0.12}:d=0.12", "-ac", "2", "-ar", str(SR), str(out)], check=True)
    return out


def norm(x):
    return x / (np.percentile(x, 99.5) + 1e-9)


def run(member):
    cfg = member.cfg["audio"]
    y, _ = librosa.load(window_wav(member), sr=SR, mono=True)
    length = len(y) / SR
    if length < cfg["duration"] - 0.05:
        raise SystemExit(f"Audio window is only {length:.2f}s; lower audio.duration or audio.start")
    spec = np.abs(librosa.stft(y, n_fft=1024, hop_length=HOP))
    freqs = librosa.fft_frequencies(sr=SR, n_fft=1024)
    spec /= spec.max() + 1e-9
    _, perc = librosa.decompose.hpss(spec)
    fps = SR / HOP

    # Spectral flux per band, so a kick, a snare and a hat can each be a cue.
    flux = {}
    for name, (lo, hi) in BANDS.items():
        rows = np.log1p(20 * (0.35 * spec + 0.65 * perc)[(freqs >= lo) & (freqs < hi)])
        flux[name] = norm(np.r_[0, np.maximum(0, np.diff(rows, axis=1)).mean(axis=0)])
    onset = norm(1.2 * flux["low"] + flux["mid"] + 0.7 * flux["high"])
    local = gaussian_filter1d(onset, 0.25 * fps)
    peaks, _ = find_peaks(onset, height=0.12 / cfg["sensitivity"], prominence=0.10 / cfg["sensitivity"],
                          distance=max(1, int(0.055 * fps)))
    peaks = [p for p in peaks if onset[p] > 0.9 * local[p]]

    # A real hit makes the waveform jump; ripples in a decaying drum tail do not.
    level = np.array([np.sqrt(np.mean(y[i:i + HOP] ** 2)) for i in range(0, len(y) - HOP + 1, HOP)])

    def jumps(p):
        before, after = level[max(0, p - 8):max(1, p - 2)], level[max(0, p - 2):p + 5]
        return after.max() > 1.12 * before.mean() + 0.004 / cfg["sensitivity"]

    peaks = [p for p in peaks if jumps(p)]

    # Snap each flux peak to the steepest rise in the waveform itself (the audible attack).
    env = gaussian_filter1d(np.abs(y), SR * 0.0008)
    rise = np.diff(env, prepend=0)

    def attack(frame):
        a, b = max(0, int((frame - 4) * HOP)), int((frame + 3) * HOP)
        return (a + int(rise[a:b].argmax())) / SR

    rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=HOP)[0]
    energy = norm(gaussian_filter1d(rms, 0.12 * fps))

    tempo, beats = librosa.beat.beat_track(onset_envelope=onset[:len(rms)], sr=SR, hop_length=HOP, units="time")
    hits = []
    for p in peaks:
        t = attack(p)
        kind = max(BANDS, key=lambda b: flux[b][max(0, p - 1):p + 2].max())
        hits.append({"t": round(t, 4), "strength": round(float(min(1, onset[p])), 3), "band": kind,
                     "on_beat": bool(len(beats) and np.abs(beats - t).min() < 0.045)})

    # Transitions: where the half-second before and after differ most in timbre and level.
    feat = np.vstack([librosa.feature.mfcc(S=librosa.power_to_db(librosa.feature.melspectrogram(S=spec**2, sr=SR)),
                                           n_mfcc=12), 40 * energy[:spec.shape[1]]])
    k = int(0.5 * fps)
    cum = np.cumsum(np.pad(feat, ((0, 0), (1, 0))), axis=1)
    novelty = np.zeros(feat.shape[1])
    for i in range(k, feat.shape[1] - k):
        novelty[i] = np.linalg.norm((cum[:, i + k] - 2 * cum[:, i] + cum[:, i - k]) / k)
    changes, _ = find_peaks(novelty, prominence=0.25 * novelty.max(), distance=int(0.8 * fps))
    transitions = [round(float(c / fps), 3) for c in changes]
    crest, _ = find_peaks(energy, prominence=0.12, distance=int(0.4 * fps))

    if cfg["impact"] is not None:
        impact = float(cfg["impact"])
    else:
        # Loud, bass-heavy hit with a jump in level, leaving room for the finale.
        def score(h):
            i = min(int(h["t"] * fps), len(rms) - 1)
            before, after = rms[max(0, i - int(.4 * fps)):max(1, i - 2)].mean(), rms[i:i + int(.4 * fps)].mean()
            return h["strength"] + 1.5 * flux["low"][max(0, i - 3):i + 6].max() + 2 * (after - before) / (rms.max() + 1e-9)
        usable = [h for h in hits if 0.45 * length <= h["t"] <= length - cfg["finale_seconds"]]
        if not usable:
            raise SystemExit("No hit is strong enough for the finale: set audio.impact in config.json")
        impact = max(usable, key=score)["t"]

    step = int(fps / 30)
    member.save("cues.json", {
        "duration": cfg["duration"], "tempo": round(float(np.atleast_1d(tempo)[0]), 1), "impact": round(impact, 4),
        "hits": hits, "beats": [round(float(b), 3) for b in beats], "transitions": transitions,
        "energy_peaks": [round(float(p / fps), 3) for p in crest],
        "energy": {"rate": round(fps / step, 4), "values": [round(float(v), 3) for v in energy[::step]]},
    })
    print(f"{len(hits)} hits, {len(beats)} beats (~{float(np.atleast_1d(tempo)[0]):.0f} bpm), "
          f"transitions {transitions}, impact {impact:.3f}s")
