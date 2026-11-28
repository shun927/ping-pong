"""Measure transient and spectral characteristics of ping-pong references."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.cluster.vq import kmeans2


SAMPLE_RATE = 44_100


def decode(path: Path, channels: int = 1) -> np.ndarray:
    process = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-map",
            "0:a:0",
            "-ac",
            str(channels),
            "-ar",
            str(SAMPLE_RATE),
            "-f",
            "f32le",
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    )
    decoded = np.frombuffer(process.stdout, dtype=np.float32).astype(np.float64)
    return decoded.reshape(-1, channels) if channels > 1 else decoded


def analyze(path: Path) -> None:
    samples = decode(path)
    stereo = decode(path, channels=2)
    samples -= np.mean(samples)
    filtered = signal.sosfilt(
        signal.butter(3, 180, btype="highpass", fs=SAMPLE_RATE, output="sos"),
        samples,
    )
    envelope = np.sqrt(
        signal.convolve(filtered * filtered, np.ones(132) / 132, mode="same")
    )

    floor = np.percentile(envelope, 25)
    peaks, _ = signal.find_peaks(
        envelope,
        height=max(np.percentile(envelope, 78), floor * 5),
        prominence=max(np.percentile(envelope, 92) * 0.12, floor * 4),
        distance=int(0.075 * SAMPLE_RATE),
    )
    peaks = peaks[
        (peaks > 0.02 * SAMPLE_RATE) & (peaks < len(samples) - 0.10 * SAMPLE_RATE)
    ]

    features: list[list[float]] = []
    for peak_index in peaks:
        segment = filtered[peak_index : peak_index + int(0.07 * SAMPLE_RATE)]
        spectrum = np.abs(np.fft.rfft(segment * np.hanning(len(segment)))) ** 2
        frequencies = np.fft.rfftfreq(len(segment), 1 / SAMPLE_RATE)
        total = spectrum.sum() + 1e-20
        centroid = float((frequencies * spectrum).sum() / total)
        cumulative = np.cumsum(spectrum)
        rolloff_index = min(np.searchsorted(cumulative, 0.85 * total), len(frequencies) - 1)
        rolloff = float(frequencies[rolloff_index])
        high_ratio = float(spectrum[frequencies >= 5_000].sum() / total)

        peak_level = envelope[peak_index]
        tail = envelope[peak_index : peak_index + int(0.09 * SAMPLE_RATE)]
        below = np.where(tail < peak_level * 0.1)[0]
        decay_ms = float(below[0] / SAMPLE_RATE * 1_000) if len(below) else 90.0
        level_db = float(20 * np.log10(max(peak_level, 1e-12)))
        features.append([centroid, rolloff, high_ratio, decay_ms, level_db])

    feature_array = np.asarray(features)
    intervals = np.diff(peaks) / SAMPLE_RATE
    pan_db = []
    for peak_index in peaks:
        stereo_segment = stereo[peak_index : peak_index + int(0.06 * SAMPLE_RATE)]
        rms = np.sqrt(np.mean(stereo_segment * stereo_segment, axis=0) + 1e-20)
        pan_db.append(float(20 * np.log10(rms[1] / rms[0])))
    pan_array = np.asarray(pan_db)

    print(f"\nFILE {path}")
    print(
        "duration_s",
        round(len(samples) / SAMPLE_RATE, 3),
        "peak_dbfs",
        round(20 * np.log10(np.max(np.abs(samples)) + 1e-12), 1),
        "noise_rms_dbfs",
        round(20 * np.log10(np.percentile(envelope, 25) + 1e-12), 1),
    )
    print("onsets", len(peaks), "first_times_s", np.round(peaks[:12] / SAMPLE_RATE, 3).tolist())
    if len(intervals):
        print(
            "interval_ms median/p10/p90",
            *[
                round(value, 1)
                for value in (
                    np.median(intervals) * 1_000,
                    np.percentile(intervals, 10) * 1_000,
                    np.percentile(intervals, 90) * 1_000,
                )
            ],
        )
        print(
            "interval_bands_pct <120/120-260/>260",
            *[
                round(value, 1)
                for value in (
                    np.mean(intervals < 0.12) * 100,
                    np.mean((intervals >= 0.12) & (intervals <= 0.26)) * 100,
                    np.mean(intervals > 0.26) * 100,
                )
            ],
        )
    if len(pan_array):
        print(
            "stereo_pan_db median/p10/p90",
            *[round(value, 1) for value in np.percentile(pan_array, [50, 10, 90])],
            "median_abs",
            round(np.median(np.abs(pan_array)), 1),
        )
    if len(feature_array):
        print(
            "all centroid_hz median",
            round(np.median(feature_array[:, 0])),
            "rolloff85_hz",
            round(np.median(feature_array[:, 1])),
            "high5k_pct",
            round(np.median(feature_array[:, 2]) * 100, 1),
            "decay10pct_ms",
            round(np.median(feature_array[:, 3]), 1),
        )
    if len(feature_array) >= 4:
        normalized = np.column_stack(
            [
                (feature_array[:, column] - feature_array[:, column].mean())
                / (feature_array[:, column].std() + 1e-9)
                for column in (0, 2, 3)
            ]
        )
        _, labels = kmeans2(normalized, 2, minit="points", seed=7)
        for cluster in range(2):
            group = feature_array[labels == cluster]
            print(
                "cluster",
                cluster,
                "n",
                len(group),
                "centroid",
                round(np.median(group[:, 0])),
                "rolloff",
                round(np.median(group[:, 1])),
                "high5k_pct",
                round(np.median(group[:, 2]) * 100, 1),
                "decay_ms",
                round(np.median(group[:, 3]), 1),
                "level_db",
                round(np.median(group[:, 4]), 1),
            )


if __name__ == "__main__":
    for filename in sys.argv[1:]:
        analyze(Path(filename))
