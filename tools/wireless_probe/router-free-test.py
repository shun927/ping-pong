"""Temporary, explicitly approved Windows Wi-Fi switch, tests, and restoration."""
import argparse
import asyncio
import ctypes
import json
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
import secrets

from probe import Peer, now_us


ROOT = Path(__file__).resolve().parents[2]


def netsh(*args, check=True):
    completed = subprocess.run(["netsh", "wlan", *args], capture_output=True, timeout=20)
    # Never display output from profile import or read profiles with key=clear.
    if check and completed.returncode:
        raise RuntimeError("Windows Wi-Fi command failed: " + args[0])
    return completed.stdout


def current_profile():
    raw = netsh("show", "interfaces")
    for codec in (f"cp{ctypes.windll.kernel32.GetOEMCP()}", "utf-8"):
        text = raw.decode(codec, errors="replace")
        names = re.findall(r"^\s*(?:プロファイル|Profile)\s*:\s*(.+?)\s*$", text, re.MULTILINE)
        if len(names) == 1:
            return names[0]
    raise RuntimeError("Cannot identify one active Wi-Fi profile; refusing automatic switch")


def profile_xml(ssid, password):
    namespace = "http://www.microsoft.com/networking/WLAN/profile/v1"
    ET.register_namespace("", namespace)
    def node(parent, name, value=None):
        child = ET.SubElement(parent, f"{{{namespace}}}{name}")
        child.text = value
        return child
    root = ET.Element(f"{{{namespace}}}WLANProfile")
    node(root, "name", ssid)
    node(node(node(root, "SSIDConfig"), "SSID"), "name", ssid)
    node(root, "connectionType", "ESS")
    node(root, "connectionMode", "manual")
    security = node(node(root, "MSM"), "security")
    encryption = node(security, "authEncryption")
    node(encryption, "authentication", "WPA2PSK")
    node(encryption, "encryption", "AES")
    node(encryption, "useOneX", "false")
    shared = node(security, "sharedKey")
    node(shared, "keyType", "passPhrase")
    node(shared, "protected", "false")
    node(shared, "keyMaterial", password)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def wait_for_profile(name, timeout=25):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if current_profile() == name:
                return True
        except RuntimeError:
            pass
        time.sleep(.5)
    return False


async def safety_checks():
    session = secrets.randbelow(2**32 - 1) + 1
    transport, peer = await asyncio.get_running_loop().create_datagram_endpoint(
        lambda: Peer("single", session), remote_addr=("192.168.4.1", 8889))
    result = {"kind": "REAL_DEVICE_SOFTWARE_STATE_CHECK_NOT_OPTICAL"}
    try:
        _, armed = await peer.request("ARM", "ARMED")
        if not armed or armed[0] != "ARMED":
            raise RuntimeError("Safety test could not ARM")
        calibration = await peer.calibrate()
        first = await peer.pulse(now_us() + 100000, calibration, 30000, False)
        result["initial_pulse"] = first["fire_reply"]
        seq = first["seq"]
        future = peer.expect("FIRED", seq)
        transport.sendto(f"FIRE {session} {seq} 0 30000".encode("ascii"))
        duplicate = await peer.wait("FIRED", seq, future)
        result["replay_reply"] = duplicate[0] if duplicate else "TIMEOUT"
        await asyncio.sleep(1.2)  # Intentionally no PING/keepalive.
        disarmed = await peer.pulse(now_us(), calibration, 30000, True)
        result["after_silence_reply"] = disarmed["fire_reply"]
        _, stopped = await peer.request("STOP", "STOPPED")
        result["counters_before_rearm"] = stopped[1] if stopped else None
        _, rearmed = await peer.request("ARM", "ARMED")
        result["explicit_rearm"] = rearmed[0] if rearmed else "TIMEOUT"
        calibration = await peer.calibrate()
        resumed = await peer.pulse(now_us() + 100000, calibration, 30000, False)
        result["pulse_after_rearm"] = resumed["fire_reply"]
        result["expected_state_transitions"] = (
            result["initial_pulse"] == "FIRED" and result["replay_reply"] == "DUPLICATE" and
            result["after_silence_reply"] == "DISARMED" and result["explicit_rearm"] == "ARMED" and
            result["pulse_after_rearm"] == "FIRED" and result["counters_before_rearm"] == [1, 1, 0, 1, 1])
    finally:
        await peer.request("STOP", "STOPPED")
        transport.close()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--allow-network-switch", action="store_true", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--followup-only", action="store_true", help="100ms schedule and device safety-state checks")
    args = parser.parse_args()
    if sys.platform != "win32":
        raise RuntimeError("Windows required")
    args.output.mkdir(parents=True, exist_ok=False)
    text = (ROOT / "firmware/wireless_probe/include/ap_credentials.h").read_text(encoding="utf-8")
    ssid = re.search(r'^#define PROBE_AP_SSID "([A-Za-z0-9-]+)"$', text, re.MULTILINE).group(1)
    password = re.search(r'^#define PROBE_AP_PASSWORD "([A-F0-9]+)"$', text, re.MULTILINE).group(1)
    original = current_profile()
    private_xml = ROOT / "firmware/wireless_probe/.pio/ap-profile-temporary.xml"
    if private_xml.exists():
        raise RuntimeError("Temporary profile file already exists; refusing overwrite")
    result = {"kind": "REAL_SINGLE_NODE_ROUTER_FREE_TEST", "error": None,
              "original_network_restored": False, "tests": []}
    imported = False
    try:
        private_xml.write_bytes(profile_xml(ssid, password))
        netsh("add", "profile", f"filename={private_xml}", "user=current")
        imported = True
        netsh("connect", f"name={ssid}")
        if not wait_for_profile(ssid):
            raise RuntimeError("PC could not connect to the probe AP")
        # Allow DHCP to settle. Internet is not required by any test below.
        time.sleep(2)
        conditions = (("scheduled-100", "scheduled", 100),) if args.followup_only else (
                                 ("immediate", "immediate", 0),
                                 ("scheduled-20", "scheduled", 20),
                                 ("scheduled-50", "scheduled", 50))
        for name, mode, lead in conditions:
            output = args.output / name
            command = [sys.executable, str(ROOT / "tools/wireless_probe/probe.py"),
                "--left", "192.168.4.1", "--mode", mode, "--lead-ms", str(lead),
                "--count", "40", "--label", "REAL_S3_SOFTAP_SINGLE_NODE_USB_POWER",
                "--output", str(output)]
            completed = subprocess.run(command, capture_output=True, timeout=90)
            result["tests"].append({"name": name, "exit_code": completed.returncode,
                                    "report": str(output / "report.json")})
            if completed.returncode:
                raise RuntimeError(f"{name} test failed; see its report")
        if args.followup_only:
            result["safety_checks"] = asyncio.run(safety_checks())
    except (OSError, RuntimeError, subprocess.TimeoutExpired) as exc:
        result["error"] = str(exc)
    finally:
        try:
            netsh("connect", f"name={original}")
            result["original_network_restored"] = wait_for_profile(original)
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            result["original_network_restored"] = False
        if imported:
            netsh("delete", "profile", f"name={ssid}", check=False)
        if private_xml.exists():
            private_xml.unlink()  # Only our generated secret file; never a user profile export.
        (args.output / "session.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(json.dumps(result, indent=2))
    return 1 if result["error"] or not result["original_network_restored"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
