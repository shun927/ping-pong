"""Dependency-free UDP probe. This does not measure audio or optical latency."""
import argparse
import asyncio
import csv
import ipaddress
import json
import math
from pathlib import Path
import secrets
import struct
import sys
import time
import wave
from datetime import datetime, timezone


def now_us():
    return time.perf_counter_ns() // 1000


def make_reference_click(path):
    """Quiet diagnostic click, not either approved artwork sound."""
    rate, length = 48000, 480
    samples = [round(32767 * .08 * math.sin(2 * math.pi * 3000 * index / rate)
                     * math.sin(math.pi * index / (length - 1)) ** 2) for index in range(length)]
    with wave.open(str(path), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(rate)
        stream.writeframes(struct.pack(f"<{length}h", *samples))


async def reference_audio(path, target_pc, event_index):
    import winsound  # Optional Windows-only diagnostic, never used by default.
    await asyncio.sleep(max(0, (target_pc - now_us()) / 1e6))
    def play():
        called = now_us()
        winsound.PlaySound(str(path), winsound.SND_FILENAME | winsound.SND_ASYNC | winsound.SND_NODEFAULT)
        return {"event_index": event_index, "target_pc_us": target_pc, "api_call_pc_us": called,
                "api_return_pc_us": now_us(), "note": "NOT_PHYSICAL_AUDIO_ONSET"}
    return await asyncio.to_thread(play)


def clock_sample(t1, t2, t3, t4):
    """Device minus PC clock, assuming symmetric paths; retain uncertainty."""
    if t4 < t1 or t3 < t2:
        raise ValueError("non-monotonic sample")
    network_rtt = (t4 - t1) - (t3 - t2)
    if network_rtt < 0:
        raise ValueError("invalid round trip")
    return {"rtt_us": t4 - t1, "network_rtt_us": network_rtt,
            "offset_us": ((t2 - t1) + (t3 - t4)) / 2,
            "uncertainty_us": network_rtt / 2}


def stats(values):
    values = sorted(v for v in values if v is not None and math.isfinite(v))
    if not values:
        return {"count": 0, "p50": None, "p95": None, "p99": None, "max": None}
    def percentile(p):
        return values[max(0, math.ceil(len(values) * p) - 1)]
    return {"count": len(values), "p50": percentile(.5), "p95": percentile(.95),
            "p99": percentile(.99), "max": values[-1]}


def parse_reply(data, session):
    parts = data.decode("ascii").split()
    sizes = {"ARMED": 3, "PONG": 5, "QUEUED": 5, "FIRED": 5,
             "STOPPED": 8, "LATE": 3, "FULL": 3, "REJECT": 3,
             "DUPLICATE": 3, "DISARMED": 3}
    if not parts or parts[0] not in sizes or len(parts) != sizes[parts[0]]:
        raise ValueError("invalid reply shape")
    numbers = [int(part) for part in parts[1:]]
    if numbers[0] != session or any(number < 0 for number in numbers):
        raise ValueError("wrong session or negative value")
    return parts[0], numbers[1], numbers[2:]


class Peer(asyncio.DatagramProtocol):
    def __init__(self, name, session):
        self.name, self.session = name, session
        self.transport = None
        self.seq = 0
        self.waiters = {}
        self.invalid = self.unmatched = self.socket_errors = 0

    def connection_made(self, transport):
        self.transport = transport

    def error_received(self, exc):
        self.socket_errors += 1

    def datagram_received(self, data, address):
        received = now_us()
        try:
            kind, seq, payload = parse_reply(data, self.session)
        except (ValueError, UnicodeError):
            self.invalid += 1
            return
        future = self.waiters.get((kind, seq))
        if kind in {"LATE", "FULL", "REJECT", "DUPLICATE", "DISARMED"}:
            # Wake both event waiters; rejection is not a successfully fired pulse.
            matched = False
            for expected in ("QUEUED", "FIRED", "PONG", "ARMED"):
                waiter = self.waiters.get((expected, seq))
                if waiter and not waiter.done():
                    waiter.set_result((kind, payload, received))
                    matched = True
            if not matched:
                self.unmatched += 1
        elif future and not future.done():
            future.set_result((kind, payload, received))
        else:
            self.unmatched += 1

    def next_seq(self):
        self.seq += 1
        return self.seq

    def expect(self, kind, seq):
        future = asyncio.get_running_loop().create_future()
        self.waiters[kind, seq] = future
        return future

    async def wait(self, kind, seq, future, timeout=.4):
        try:
            return await asyncio.wait_for(future, timeout)
        except asyncio.TimeoutError:
            return None
        finally:
            self.waiters.pop((kind, seq), None)

    async def request(self, command, response):
        seq = self.next_seq()
        future = self.expect(response, seq)
        sent = now_us()
        self.transport.sendto(f"{command} {self.session} {seq}".encode("ascii"))
        return sent, await self.wait(response, seq, future)

    async def calibrate(self, samples=20):
        readings = []
        for _ in range(samples):
            sent, reply = await self.request("PING", "PONG")
            if reply and reply[0] == "PONG":
                try:
                    readings.append(clock_sample(sent, *reply[1], reply[2]))
                except ValueError:
                    self.invalid += 1
            await asyncio.sleep(.01)
        if len(readings) < 5:
            raise RuntimeError(f"{self.name}: insufficient clock replies ({len(readings)})")
        best = min(readings, key=lambda sample: sample["network_rtt_us"])
        return {**best, "samples": len(readings), "requested": samples,
                "rtt_ms": stats([sample["rtt_us"] / 1000 for sample in readings])}

    async def pulse(self, target_pc, calibration, width_us, immediate):
        seq = self.next_seq()
        queued = self.expect("QUEUED", seq)
        fired = self.expect("FIRED", seq)  # Register BEFORE send: FIRED can precede QUEUED.
        target_device = 0 if immediate else round(target_pc + calibration["offset_us"])
        sent = now_us()
        self.transport.sendto(
            f"FIRE {self.session} {seq} {target_device} {width_us}".encode("ascii"))
        queue_reply, fire_reply = await asyncio.gather(
            self.wait("QUEUED", seq, queued), self.wait("FIRED", seq, fired))
        row = {"node": self.name, "seq": seq, "send_pc_us": sent,
               "target_pc_us": target_pc, "requested_device_us": target_device,
               "offset_us": calibration["offset_us"],
               "clock_uncertainty_us": calibration["uncertainty_us"],
               "queue_reply": queue_reply[0] if queue_reply else "TIMEOUT",
               "fire_reply": fire_reply[0] if fire_reply else "TIMEOUT",
               "ack_rtt_ms": (queue_reply[2] - sent) / 1000 if queue_reply else None,
               "device_lateness_ms": None, "estimated_pc_fire_us": None,
               "estimated_target_error_ms": None}
        if fire_reply and fire_reply[0] == "FIRED":
            scheduled, actual = fire_reply[1]
            if actual < scheduled or (not immediate and scheduled != target_device):
                row["fire_reply"] = "INVALID"
                self.invalid += 1
            else:
                row["device_lateness_ms"] = (actual - scheduled) / 1000
                row["estimated_pc_fire_us"] = actual - calibration["offset_us"]
                row["estimated_target_error_ms"] = (row["estimated_pc_fire_us"] - target_pc) / 1000
        return row


def summarize(rows, peer_names):
    result = {}
    for name in peer_names:
        node_rows = [row for row in rows if row["node"] == name]
        counts = {}
        for row in node_rows:
            counts[row["fire_reply"]] = counts.get(row["fire_reply"], 0) + 1
        result[name] = {"commands": len(node_rows), "fire_replies": counts,
                        "ack_rtt_ms": stats([row["ack_rtt_ms"] for row in node_rows]),
                        "device_lateness_ms": stats([row["device_lateness_ms"] for row in node_rows]),
                        "estimated_abs_target_error_ms": stats([
                            abs(row["estimated_target_error_ms"]) for row in node_rows
                            if row["estimated_target_error_ms"] is not None])}
    return result


async def run(args):
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=False)  # Refuse old output before making any connection.
    run_started = now_us()
    audio_path = output / "reference-click.wav" if getattr(args, "audio_reference", False) else None
    if audio_path:
        make_reference_click(audio_path)
    session = secrets.randbelow(2**32 - 1) + 1
    peers, transports, calibrations, rows, node_counts = [], [], [], [], {}
    report = {"version": 1, "kind": "WIRELESS_PROBE_NOT_EXHIBITION_CERTIFICATION",
              "session": session, "mode": args.mode,
              "started_utc": datetime.now(timezone.utc).isoformat(),
              "audio_reference": bool(audio_path), "audio_api_calls": [],
              "conditions": {"left_ip": args.left, "right_ip": args.right,
                             "count": args.count, "interval_ms": args.interval_ms,
                             "lead_ms": args.lead_ms, "pulse_ms": args.pulse_ms,
                             "label": args.label}, "error": None}
    loop = asyncio.get_running_loop()
    try:
        endpoints = [("left", args.left)]
        if args.right:
            endpoints.append(("right", args.right))
        for name, address in endpoints:
            transport, peer = await loop.create_datagram_endpoint(
                lambda name=name: Peer(name, session), remote_addr=(address, args.port))
            transports.append(transport)
            peers.append(peer)
        for peer in peers:
            _, reply = await peer.request("ARM", "ARMED")
            if not reply or reply[0] != "ARMED":
                raise RuntimeError(f"{peer.name}: ARM failed; check power/IP/Wi-Fi/firewall")
        for index in range(args.count):
            if index % 20 == 0:
                current = await asyncio.gather(*(peer.calibrate() for peer in peers))
                calibrations.append({"event_index": index, "nodes": dict(zip([p.name for p in peers], current))})
                print(f"{index}/{args.count}: clock sample complete", flush=True)
            started = now_us()
            target = started if args.mode == "immediate" else started + round(args.lead_ms * 1000)
            jobs = [peer.pulse(target, calibration,
                round(args.pulse_ms * 1000), args.mode == "immediate")
                for peer, calibration in zip(peers, current)]
            if audio_path:
                jobs.append(reference_audio(audio_path, target, index))
            results = await asyncio.gather(*jobs, return_exceptions=True)
            for result in results:
                if isinstance(result, BaseException):
                    raise RuntimeError(f"event {index}: {result}")
            batch = results[:len(peers)]
            if audio_path:
                report["audio_api_calls"].append(results[-1])
            for row in batch:
                row["event_index"] = index
            rows.extend(batch)
            await asyncio.sleep(max(0, args.interval_ms / 1000 - (now_us() - started) / 1e6))
    except (OSError, RuntimeError) as exc:
        report["error"] = str(exc)
    except asyncio.CancelledError:
        report["error"] = "Interrupted; incomplete run"
        raise
    finally:
        for peer in peers:
            try:
                _, reply = await peer.request("STOP", "STOPPED")
                node_counts[peer.name] = dict(zip(
                    ("accepted", "fired", "late", "duplicates", "watchdogs"), reply[1])) if reply else None
            except OSError:
                node_counts[peer.name] = None
        for transport in transports:
            transport.close()
        report["calibrations"] = calibrations
        report["summary"] = summarize(rows, [peer.name for peer in peers])
        report["device_counters"] = node_counts
        report["diagnostics"] = {peer.name: {"invalid": peer.invalid,
            "unmatched_or_duplicate_replies": peer.unmatched, "socket_errors": peer.socket_errors} for peer in peers}
        skews, bounds = [], []
        for index in sorted({row["event_index"] for row in rows}):
            pair = [row for row in rows if row["event_index"] == index]
            if len(pair) == 2 and all(row["estimated_pc_fire_us"] is not None for row in pair):
                skew = abs(pair[0]["estimated_pc_fire_us"] - pair[1]["estimated_pc_fire_us"]) / 1000
                skews.append(skew)
                bounds.append(skew + sum(row["clock_uncertainty_us"] for row in pair) / 1000)
        report["estimated_lr_skew_ms"] = stats(skews)
        report["lr_skew_with_clock_path_uncertainty_ms"] = stats(bounds)
        if audio_path:
            import winsound
            try:
                winsound.PlaySound(None, 0)
            except RuntimeError as exc:
                report["audio_cleanup_error"] = str(exc)
        report["duration_s"] = (now_us() - run_started) / 1e6
        if rows:
            with (output / "events.csv").open("w", newline="", encoding="utf-8") as stream:
                writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
                writer.writeheader()
                writer.writerows(rows)
        (output / "report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps({"error": report["error"], "summary": report["summary"],
                          "estimated_lr_skew_ms": report["estimated_lr_skew_ms"],
                          "output": str(output)}, indent=2, ensure_ascii=False))
    return 1 if report["error"] else 0


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--left", required=True, type=lambda value: str(ipaddress.IPv4Address(value)))
    parser.add_argument("--right", type=lambda value: str(ipaddress.IPv4Address(value)),
                        help="Omit for a single receiver test; no left/right skew is measured")
    parser.add_argument("--port", type=int, default=8889)
    parser.add_argument("--count", type=int, default=240)
    parser.add_argument("--interval-ms", type=float, default=250)
    parser.add_argument("--lead-ms", type=float, default=50)
    parser.add_argument("--pulse-ms", type=float, default=30)
    parser.add_argument("--mode", choices=("scheduled", "immediate"), default="scheduled")
    parser.add_argument("--label", default="unlabelled")
    parser.add_argument("--audio-reference", action="store_true",
                        help="Windows-only quiet click for camera checks; not production audio timing")
    parser.add_argument("--output", required=True, help="New output directory; existing directories are refused")
    args = parser.parse_args()
    if args.left == args.right:
        parser.error("left and right must have different IPs")
    if (not 1 <= args.port <= 65535 or not 1 <= args.count <= 1000000 or
        not all(math.isfinite(v) for v in (args.interval_ms, args.lead_ms, args.pulse_ms)) or
        not 100 <= args.interval_ms <= 500 or not 0 <= args.lead_ms <= 150 or
        not 1 <= args.pulse_ms <= 100 or args.lead_ms + args.pulse_ms >= args.interval_ms):
        parser.error("port/count invalid; interval 100..500 ms, lead 0..150 ms, pulse 1..100 ms; lead+pulse < interval")
    if Path(args.output).exists():
        parser.error("output already exists; choose a new directory")
    if args.audio_reference and sys.platform != "win32":
        parser.error("--audio-reference requires Windows")
    return args


if __name__ == "__main__":
    raise SystemExit(asyncio.run(run(arguments())))
