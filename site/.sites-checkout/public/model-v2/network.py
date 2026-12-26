"""Feature definition and NumPy inference for a temporal convolutional classifier."""

import numpy as np


def features(pose):
    # Extractor joint order has hips at indices 13/14 and shoulders at 1/2.
    # Interpolate isolated missed detections and retain a separate detection channel.
    p = np.array(pose, dtype=np.float32, copy=True)
    detected = np.any(p[:, :, -1] > 0, axis=1)
    if not detected.any():
        return np.zeros((len(p), 23 * 9 + 1), np.float32), 0.0
    time = np.arange(len(p))
    for j in range(p.shape[1]):
        good = detected & (p[:, j, -1] > 0.3)
        if not good.any():
            good = detected
        for c in range(6):
            p[:, j, c] = np.interp(time, time[good], p[good, j, c])
    midhip = p[:, [13, 14], :].mean(1)
    midshoulder = p[:, [1, 2], :].mean(1)
    world = p[:, :, :3] - midhip[:, None, :3]
    torso = np.median(np.linalg.norm((midshoulder - midhip)[detected, :3], axis=1))
    world = np.clip(world / max(torso, 0.15), -5, 5)
    image = p[:, :, 3:5] - midhip[:, None, 3:5]
    torso2 = np.median(np.linalg.norm((midshoulder - midhip)[detected, 3:5], axis=1))
    image = np.clip(image / max(torso2, 0.03), -5, 5)
    motion = np.diff(world, axis=0, prepend=world[:1])
    vec = np.concatenate((world, image, np.clip(motion, -3, 3), p[:, :, 6:7]), axis=2)
    return np.concatenate((vec.reshape(len(p), -1), detected[:, None]), axis=1).astype(
        np.float32
    ), float(detected.mean())


def logits_numpy(w, x):
    h = np.clip((x - w["mean"]) / w["scale"], -6, 6)
    for i in range(3):
        k = w[f"k{i}"]
        b = w[f"b{i}"]
        pad = len(k) // 2
        hpad = np.pad(h, ((pad, pad), (0, 0)))
        h = np.maximum(sum(hpad[s : s + len(h)] @ k[s] for s in range(len(k))) + b, 0)
        if i < 2:
            h = h.reshape(len(h) // 2, 2, -1).max(1)
    h = np.concatenate([h.reshape(3, -1, h.shape[-1]).mean(1).reshape(-1), h.max(0)])
    return h @ w["out"] + w["bout"]
