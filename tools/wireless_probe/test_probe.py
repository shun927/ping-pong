import asyncio
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
import wave
from unittest.mock import patch

import probe


class FakeTransport:
    """In-memory protocol fixture, NOT simulated proof of wireless performance."""
    def __init__(self, peer):
        self.peer = peer
        self.closed = False
        self.commands = []

    def sendto(self, packet):
        kind, token, seq, *payload = packet.decode().split()
        self.commands.append(kind)
        def deliver(response):
            self.peer.datagram_received(response.encode(), ("test", 8889))
        if kind == "ARM":
            deliver(f"ARMED {token} {seq}")
        elif kind == "PING":
            stamp = probe.now_us() + 10000
            deliver(f"PONG {token} {seq} {stamp} {stamp}")
        elif kind == "FIRE":
            target = int(payload[0]) or (probe.now_us() + 10000)
            # Intentionally reverse replies to exercise UDP reordering.
            deliver(f"FIRED {token} {seq} {target} {target + 200}")
            deliver(f"QUEUED {token} {seq} {target - 2000} {target}")
        elif kind == "STOP":
            count = self.commands.count("FIRE")
            deliver(f"STOPPED {token} {seq} {count} {count} 0 0 0")

    def close(self):
        self.closed = True


class MathTests(unittest.TestCase):
    def test_reference_audio_is_short_mono_wav(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "click.wav"
            probe.make_reference_click(path)
            with wave.open(str(path), "rb") as stream:
                self.assertEqual(stream.getframerate(), 48000)
                self.assertEqual(stream.getnframes(), 480)
                self.assertEqual(stream.getnchannels(), 1)

    def test_symmetric_clock_sample(self):
        sample = probe.clock_sample(1000, 6100, 6120, 1220)
        self.assertEqual(sample["offset_us"], 5000)
        self.assertEqual(sample["network_rtt_us"], 200)
        self.assertEqual(sample["uncertainty_us"], 100)

    def test_asymmetry_is_not_claimed_as_exact_latency(self):
        sample = probe.clock_sample(0, 10300, 10300, 400)
        self.assertEqual(sample["offset_us"], 10100)  # Actual fixture clock offset is 10000.
        self.assertLessEqual(abs(sample["offset_us"] - 10000), sample["uncertainty_us"])

    def test_invalid_clock_samples(self):
        for times in ((5, 10, 9, 6), (10, 15, 16, 9), (0, 0, 100, 20)):
            with self.assertRaises(ValueError):
                probe.clock_sample(*times)

    def test_percentiles_and_empty_values(self):
        self.assertIsNone(probe.stats([])["p99"])
        self.assertEqual(probe.stats(list(range(1, 101)))["p99"], 99)

    def test_reply_validation(self):
        self.assertEqual(probe.parse_reply(b"FIRED 42 3 100 110", 42), ("FIRED", 3, [100, 110]))
        for packet in (b"PONG 42 3 1", b"FIRED 43 3 1 2", b"WHAT 42 3", b"FIRED 42 3 -1 2", b"\xff"):
            with self.assertRaises((ValueError, UnicodeError)):
                probe.parse_reply(packet, 42)

    def test_missing_fired_reply_not_success(self):
        rows = [{"node": "left", "fire_reply": "TIMEOUT", "ack_rtt_ms": 2,
                 "device_lateness_ms": None, "estimated_target_error_ms": None}]
        summary = probe.summarize(rows, ["left"])["left"]
        self.assertEqual(summary["fire_replies"], {"TIMEOUT": 1})
        self.assertEqual(summary["device_lateness_ms"]["count"], 0)


class ProtocolTests(unittest.IsolatedAsyncioTestCase):
    def peer(self):
        peer = probe.Peer("left", 42)
        peer.connection_made(FakeTransport(peer))
        return peer

    async def test_reordered_fire_and_queue_replies(self):
        peer = self.peer()
        row = await peer.pulse(probe.now_us() + 50000,
            {"offset_us": 10000, "uncertainty_us": 100}, 30000, False)
        self.assertEqual(row["fire_reply"], "FIRED")
        self.assertEqual(row["queue_reply"], "QUEUED")
        self.assertEqual(row["device_lateness_ms"], .2)
        self.assertAlmostEqual(row["estimated_target_error_ms"], .2)
        self.assertEqual(peer.waiters, {})

    async def test_rejected_event_wakes_both_waiters(self):
        peer = self.peer()
        seq = peer.next_seq()
        queued, fired = peer.expect("QUEUED", seq), peer.expect("FIRED", seq)
        peer.datagram_received(f"LATE 42 {seq}".encode(), ("test", 8889))
        for future in (queued, fired):
            self.assertEqual((await future)[0], "LATE")

    async def test_timeout_removes_waiter_and_late_reply_is_unmatched(self):
        peer = self.peer()
        future = peer.expect("FIRED", 1)
        self.assertIsNone(await peer.wait("FIRED", 1, future, .001))
        peer.datagram_received(b"FIRED 42 1 100 101", ("test", 8889))
        self.assertEqual(peer.unmatched, 1)
        self.assertEqual(peer.waiters, {})

    async def test_malformed_packets_do_not_crash(self):
        peer = self.peer()
        peer.datagram_received(b"FIRED wrong", ("test", 8889))
        self.assertEqual(peer.invalid, 1)

    async def test_duplicate_fired_reply_is_not_a_second_event(self):
        peer = self.peer()
        future = peer.expect("FIRED", 1)
        peer.datagram_received(b"FIRED 42 1 100 101", ("test", 8889))
        peer.datagram_received(b"FIRED 42 1 100 101", ("test", 8889))
        self.assertEqual((await future)[1], [100, 101])
        self.assertEqual(peer.unmatched, 1)

    async def test_failure_report_is_saved_and_stop_is_attempted(self):
        transports = []
        class RefusingTransport(FakeTransport):
            def sendto(self, packet):
                kind, token, seq, *_ = packet.decode().split()
                if kind == "ARM":
                    self.commands.append(kind)
                    self.peer.datagram_received(f"REJECT {token} {seq}".encode(), ("test", 8889))
                else:
                    super().sendto(packet)
        async def endpoint(factory, **kwargs):
            peer = factory()
            transport = RefusingTransport(peer)
            peer.connection_made(transport)
            transports.append(transport)
            return transport, peer
        with tempfile.TemporaryDirectory() as folder:
            args = SimpleNamespace(left="192.0.2.1", right="192.0.2.2", port=8889,
                count=2, interval_ms=100, lead_ms=50, pulse_ms=30,
                mode="scheduled", label="UNIT_TEST_NOT_HARDWARE", output=str(Path(folder) / "run"))
            with patch.object(asyncio.get_running_loop(), "create_datagram_endpoint", endpoint):
                self.assertEqual(await probe.run(args), 1)
            report = json.loads((Path(args.output) / "report.json").read_text(encoding="utf-8"))
            self.assertIn("ARM failed", report["error"])
            self.assertIsNone(report["estimated_lr_skew_ms"]["p99"])
        self.assertTrue(all(transport.closed and transport.commands[-1] == "STOP" for transport in transports))

    async def test_end_to_end_report_and_stop_without_network(self):
        transports = []
        async def endpoint(factory, **kwargs):
            peer = factory()
            transport = FakeTransport(peer)
            peer.connection_made(transport)
            transports.append(transport)
            return transport, peer
        with tempfile.TemporaryDirectory() as folder:
            args = SimpleNamespace(left="192.0.2.1", right="192.0.2.2", port=8889,
                count=2, interval_ms=100, lead_ms=50, pulse_ms=30,
                mode="scheduled", label="UNIT_TEST_NOT_HARDWARE", output=str(Path(folder) / "run"))
            with patch.object(asyncio.get_running_loop(), "create_datagram_endpoint", endpoint):
                self.assertEqual(await probe.run(args), 0)
            report = json.loads((Path(args.output) / "report.json").read_text(encoding="utf-8"))
            self.assertEqual(report["summary"]["left"]["fire_replies"], {"FIRED": 2})
            self.assertEqual(report["estimated_lr_skew_ms"]["count"], 2)
            self.assertTrue((Path(args.output) / "events.csv").exists())
            self.assertGreater(report["duration_s"], .35)  # Includes calibration, not just the last event.
        self.assertTrue(all(transport.closed and transport.commands[-1] == "STOP" for transport in transports))

    async def test_single_node_does_not_report_left_right_skew(self):
        async def endpoint(factory, **kwargs):
            peer = factory()
            transport = FakeTransport(peer)
            peer.connection_made(transport)
            return transport, peer
        with tempfile.TemporaryDirectory() as folder:
            args = SimpleNamespace(left="192.0.2.1", right=None, port=8889,
                count=1, interval_ms=100, lead_ms=50, pulse_ms=30,
                mode="scheduled", label="UNIT_TEST_NOT_HARDWARE", output=str(Path(folder) / "run"))
            with patch.object(asyncio.get_running_loop(), "create_datagram_endpoint", endpoint):
                self.assertEqual(await probe.run(args), 0)
            report = json.loads((Path(args.output) / "report.json").read_text(encoding="utf-8"))
            self.assertEqual(list(report["summary"]), ["left"])
            self.assertEqual(report["estimated_lr_skew_ms"]["count"], 0)


if __name__ == "__main__":
    unittest.main()
