"""Build clean, short ping-pong one-shots from licensed rally recordings."""

from __future__ import annotations

import argparse
import json
import subprocess
import wave
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.cluster.vq import kmeans2


SAMPLE_RATE = 44_100


def decode(path: Path) -> np.ndarray:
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
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-f",
            "f32le",
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(process.stdout, dtype=np.float32).astype(np.float64)


def detect_and_classify(samples: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    samples = samples - np.mean(samples)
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
        (peaks > 0.02 * SAMPLE_RATE) & (peaks < len(samples) - 0.15 * SAMPLE_RATE)
    ]

    features = []
    for peak_index in peaks:
        segment = filtered[peak_index : peak_index + int(0.07 * SAMPLE_RATE)]
        spectrum = np.abs(np.fft.rfft(segment * np.hanning(len(segment)))) ** 2
        frequencies = np.fft.rfftfreq(len(segment), 1 / SAMPLE_RATE)
        total = spectrum.sum() + 1e-20
        centroid = float((frequencies * spectrum).sum() / total)
        high_ratio = float(spectrum[frequencies >= 5_000].sum() / total)
        peak_level = envelope[peak_index]
        tail = envelope[peak_index : peak_index + int(0.09 * SAMPLE_RATE)]
        below = np.where(tail < peak_level * 0.1)[0]
        decay_ms = float(below[0] / SAMPLE_RATE * 1_000) if len(below) else 90.0
        level_db = float(20 * np.log10(max(peak_level, 1e-12)))
        features.append([centroid, high_ratio, decay_ms, level_db])

    feature_array = np.asarray(features)
    normalized = np.column_stack(
        [
            (feature_array[:, column] - feature_array[:, column].mean())
            / (feature_array[:, column].std() + 1e-9)
            for column in (0, 1, 2)
        ]
    )
    _, labels = kmeans2(normalized, 2, minit="points", seed=7)
    cluster_levels = [np.median(feature_array[labels == index, 3]) for index in range(2)]
    paddle_cluster = int(np.argmax(cluster_levels))
    return filtered, peaks[labels == paddle_cluster], peaks[labels != paddle_cluster]


def spread_selection(peaks: np.ndarray, count: int) -> np.ndarray:
    if len(peaks) <= count:
        return peaks
    indices = np.linspace(0, len(peaks) - 1, count).round().astype(int)
    return peaks[indices]


def make_one_shot(samples: np.ndarray, peak_index: int, duration: float) -> np.ndarray:
    pre_roll = int(0.004 * SAMPLE_RATE)
    start = max(0, peak_index - pre_roll)
    end = min(len(samples), start + int(duration * SAMPLE_RATE))
    shot = samples[start:end].copy()
    shot -= np.mean(shot[-min(len(shot), int(0.015 * SAMPLE_RATE)) :])

    fade_in = min(len(shot), int(0.001 * SAMPLE_RATE))
    fade_out = min(len(shot), int(0.025 * SAMPLE_RATE))
    shot[:fade_in] *= np.sin(np.linspace(0, np.pi / 2, fade_in)) ** 2
    shot[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2

    peak = np.max(np.abs(shot)) + 1e-12
    shot *= 0.72 / peak
    return np.clip(shot, -1, 1)


def write_wav(path: Path, samples: np.ndarray) -> None:
    pcm = (samples * 32767).astype("<i2")
    with wave.open(str(path), "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes(pcm.tobytes())


def find_rally_pairs(
    paddle_peaks: np.ndarray, table_peaks: np.ndarray
) -> list[tuple[int, int]]:
    pairs: list[tuple[int, int]] = []
    used_tables: set[int] = set()
    for paddle_peak in paddle_peaks:
        candidates = [
            int(table_peak)
            for table_peak in table_peaks
            if int(table_peak) not in used_tables
            and 0.065 <= (table_peak - paddle_peak) / SAMPLE_RATE <= 0.135
        ]
        if candidates:
            table_peak = min(candidates)
            pairs.append((int(paddle_peak), table_peak))
            used_tables.add(table_peak)
    return pairs


def curate_normal_pairs(
    samples: np.ndarray,
    paddle_peaks: np.ndarray,
    table_peaks: np.ndarray,
) -> list[tuple[int, int, float, float]]:
    """Keep ordinary paddle-to-table hits without smashes or extra bounces."""
    pairs = find_rally_pairs(paddle_peaks, table_peaks)
    if not pairs:
        return []

    envelope = np.sqrt(
        signal.convolve(samples * samples, np.ones(132) / 132, mode="same")
    )
    all_impacts = np.sort(np.concatenate((paddle_peaks, table_peaks)))

    clean: list[tuple[int, int, float, float]] = []
    for paddle_peak, table_peak in pairs:
        # A second detected impact inside the room-tail window produces the
        # characteristic rolling / repeated-bounce sound the installation does
        # not want to retrigger as one rally stroke.
        extra_impacts = all_impacts[
            (all_impacts > table_peak + int(0.035 * SAMPLE_RATE))
            & (all_impacts < table_peak + int(0.22 * SAMPLE_RATE))
        ]
        if len(extra_impacts):
            continue
        paddle_level = float(envelope[paddle_peak])
        table_level = float(envelope[table_peak])
        # A reliable pair needs a clearly recorded table rebound. Extremely
        # weak candidates were technically present but disappeared perceptually.
        if table_level < paddle_level * 0.18:
            continue
        clean.append(
            (
                paddle_peak,
                table_peak,
                paddle_level,
                table_level,
            )
        )

    if len(clean) < 3:
        return clean

    # Reject the loudest quartile per recording to remove conspicuous smashes,
    # plus the weakest tenth where the room noise dominates the ball impact.
    levels = [item[2] for item in clean]
    weak_cutoff = float(np.percentile(levels, 10))
    strong_cutoff = float(np.percentile(levels, 75))
    return [item for item in clean if weak_cutoff <= item[2] <= strong_cutoff]


def make_rally_pair(
    samples: np.ndarray, paddle_peak: int, table_peak: int
) -> tuple[np.ndarray, float]:
    pre_roll = int(0.004 * SAMPLE_RATE)
    start = max(0, paddle_peak - pre_roll)
    end = min(len(samples), table_peak + int(0.22 * SAMPLE_RATE))
    pair = samples[start:end].copy()
    pair -= np.mean(pair[-min(len(pair), int(0.025 * SAMPLE_RATE)) :])

    fade_in = min(len(pair), int(0.001 * SAMPLE_RATE))
    fade_out = min(len(pair), int(0.07 * SAMPLE_RATE))
    pair[:fade_in] *= np.sin(np.linspace(0, np.pi / 2, fade_in)) ** 2
    pair[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2
    table_offset = (table_peak - start) / SAMPLE_RATE
    return pair, table_offset


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("inputs", type=Path, nargs="+")
    parser.add_argument("--per-source", type=int, default=6)
    parser.add_argument("--rally-pairs", action="store_true")
    parser.add_argument("--pairs-per-source", type=int, default=8)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    if args.rally_pairs:
        selected_pairs = []
        for input_path in args.inputs:
            samples = decode(input_path)
            filtered, paddle_peaks, table_peaks = detect_and_classify(samples)
            pairs = curate_normal_pairs(filtered, paddle_peaks, table_peaks)
            chosen = spread_selection(np.arange(len(pairs)), args.pairs_per_source)
            for pair_index in chosen:
                paddle_peak, table_peak, paddle_level, table_level = pairs[
                    int(pair_index)
                ]
                pair_audio, table_offset = make_rally_pair(
                    filtered, paddle_peak, table_peak
                )
                selected_pairs.append(
                    (
                        input_path.name,
                        pair_audio,
                        table_offset,
                        paddle_level,
                        table_level,
                    )
                )

        if not selected_pairs:
            raise RuntimeError("no clean normal-rally pairs found")

        # One shared gain preserves the level relationship between recordings.
        # Per-clip peak normalization made soft balls sound like hard smashes.
        library_peak = max(float(np.max(np.abs(item[1]))) for item in selected_pairs)
        library_gain = 0.72 / (library_peak + 1e-12)

        manifest = []
        for counter, (
            source,
            pair_audio,
            table_offset,
            paddle_level,
            table_level,
        ) in enumerate(selected_pairs, start=1):
            filename = f"pair-{counter:02d}.wav"
            write_wav(
                args.output / filename,
                np.clip(pair_audio * library_gain, -1, 1),
            )
            manifest.append(
                {
                    "file": filename,
                    "tableOffset": round(table_offset, 6),
                    "source": source,
                    "paddleLevelDb": round(
                        20 * np.log10(max(paddle_level, 1e-12)), 2
                    ),
                    "tableLevelDb": round(
                        20 * np.log10(max(table_level, 1e-12)), 2
                    ),
                    "tableToPaddleDb": round(
                        20
                        * np.log10(
                            max(table_level, 1e-12) / max(paddle_level, 1e-12)
                        ),
                        2,
                    ),
                    "extraImpacts": 0,
                }
            )
        (args.output / "manifest.json").write_text(
            json.dumps(manifest, indent=2), encoding="utf-8"
        )
        print(f"exported {len(manifest)} curated rally pairs to {args.output}")
        return

    counters = {"paddle": 1, "table": 1}
    for input_path in args.inputs:
        samples = decode(input_path)
        filtered, paddle_peaks, table_peaks = detect_and_classify(samples)
        selections = {
            "paddle": spread_selection(paddle_peaks, args.per_source),
            "table": spread_selection(table_peaks, args.per_source),
        }
        for kind, peaks in selections.items():
            duration = 0.085 if kind == "paddle" else 0.135
            for peak_index in peaks:
                filename = f"{kind}-{counters[kind]:02d}.wav"
                write_wav(
                    args.output / filename,
                    make_one_shot(filtered, int(peak_index), duration),
                )
                counters[kind] += 1

    print(
        f"exported {counters['paddle'] - 1} paddle and "
        f"{counters['table'] - 1} table one-shots to {args.output}"
    )


if __name__ == "__main__":
    main()
