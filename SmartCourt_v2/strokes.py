"""Handedness normalization, timing normalization, and portable model inference."""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from network import features, logits_numpy


def sample_time(sequence, progress):
    target = np.linspace(0, 1, len(sequence))
    unique, idx = np.unique(progress, return_index=True)
    mat = sequence.reshape(len(sequence), -1)
    return (
        np.stack([np.interp(target, unique, col[idx]) for col in mat.T], axis=1)
        .astype("f")
        .reshape(sequence.shape)
    )


def statistics(seq):
    return np.concatenate(
        [
            np.stack([chunk.mean(0) for chunk in np.array_split(seq, 6)]).ravel(),
            np.quantile(seq, [0.1, 0.9], axis=0).ravel(),
        ]
    ).astype("f")


def body(pose):
    x, coverage = features(pose)
    points = x[:, :-1].reshape(len(x), 23, 9)[:, :, :5]
    points = gaussian_filter1d(points, 0.85, axis=0, mode="nearest")
    wrist = points[:, [5, 6], 3:5]
    excursions = np.linalg.norm(wrist - np.median(wrist, axis=0), axis=2).sum(0)
    canonical = points.copy()
    if excursions[0] > excursions[1]:
        canonical = canonical[
            :, [0] + [i for j in range(1, 23, 2) for i in (j + 1, j)]
        ].copy()
        canonical[:, :, [0, 3]] *= -1
    inds = [0, 1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18]
    p = canonical[:, inds, :]
    travel = np.linalg.norm(np.diff(p[:, [3, 4, 5, 6], 3:5], axis=0), axis=-1).mean(1)
    phase = np.r_[0, np.cumsum(np.minimum(travel, np.quantile(travel, 0.9)) + 0.035)]
    phase /= phase[-1]
    normalized = sample_time(p, phase)
    delta = np.diff(normalized, axis=0, prepend=normalized[:1])
    seq = np.concatenate(
        [p.reshape(24, -1), normalized.reshape(24, -1), delta.reshape(24, -1)], axis=1
    ).astype("f")
    descriptor = np.r_[
        statistics(points[:, inds, :]), statistics(normalized), statistics(delta)
    ]
    return x, seq, descriptor, coverage


def standard_scores(logits):
    return (logits - logits.mean(axis=-1, keepdims=True)) / np.maximum(
        logits.std(axis=-1, keepdims=True), 1e-5
    )


def blend(old, new, kernel, weights):
    return sum(w * standard_scores(v) for w, v in zip(weights, [old, new, kernel]))


def kernel_logits(descriptor, motion_descriptor, weights):
    combined = None
    for name, x, weight in zip(
        ["body", "motion"], [descriptor, motion_descriptor], weights["view_weights"]
    ):
        projected = (x - weights[name + "_center"]) @ weights[name + "_projection"]
        refs = weights[name + "_references"]
        distances = np.maximum(
            0,
            np.sum(projected**2, axis=-1, keepdims=True)
            + np.sum(refs**2, axis=-1)
            - 2 * projected @ refs.T,
        )
        kernel = weight * np.exp(
            -weights["gamma"] * distances / weights[name + "_distance_scale"]
        )
        combined = kernel if combined is None else combined + kernel
    return combined @ weights["coefficients"]


def classify(pose, motion_descriptor, original, phase, hybrid):
    x, seq, descriptor, coverage = body(pose)
    scores = blend(
        logits_numpy(original, x),
        logits_numpy(phase, seq),
        kernel_logits(descriptor, motion_descriptor, hybrid),
        hybrid["blend"],
    )
    return scores, coverage
