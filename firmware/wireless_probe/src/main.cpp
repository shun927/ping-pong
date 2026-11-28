// Isolated Wi-Fi/UDP timing probe. Not the exhibition lighting firmware.
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiUdp.h>
#include <esp_timer.h>
#include <esp_wifi.h>
#include <inttypes.h>

#if defined(PROBE_ACCESS_POINT)
#include "ap_credentials.h"
#elif __has_include("wifi_credentials.h")
#include "wifi_credentials.h"
#else
#define PROBE_WIFI_SSID ""
#define PROBE_WIFI_PASSWORD ""
#endif

namespace {
#if defined(ARDUINO_XIAO_ESP32S3)
constexpr int OUTPUT_PIN = D1; // S3 D1 = GPIO2. Avoid its D2/GPIO3 strapping pin.
#elif defined(ARDUINO_XIAO_ESP32C6)
constexpr int OUTPUT_PIN = D2; // C6 D2 = GPIO2; MOSFET signal only.
#else
#error "Select the XIAO S3 or C6 probe environment; other boards are not supported."
#endif
constexpr uint16_t PORT = 8889;
constexpr int64_t WATCHDOG_US = 1000000;
constexpr int64_t MAX_AHEAD_US = 200000;
constexpr int64_t MAX_LATE_US = 5000;
struct Event { uint32_t seq; int64_t target; uint32_t width; bool used; };
Event events[8]{};
WiFiUDP udp;
IPAddress owner;
uint16_t ownerPort = 0;
uint32_t session = 0, lastSeq = 0;
uint32_t accepted = 0, fired = 0, late = 0, duplicates = 0, watchdogs = 0;
int64_t lastPacket = 0, offAt = 0;
bool armed = false;

void dark() {
  digitalWrite(OUTPUT_PIN, LOW);
  offAt = 0;
  for (auto &event : events) event.used = false;
}
void reply(const char *kind, uint32_t seq, const char *payload = "") {
  char packet[192];
  snprintf(packet, sizeof(packet), "%s %" PRIu32 " %" PRIu32 " %s", kind, session, seq, payload);
  udp.beginPacket(owner, ownerPort);
  udp.write(reinterpret_cast<const uint8_t *>(packet), strlen(packet));
  udp.endPacket();
}
void serviceOutput() {
  int64_t now = esp_timer_get_time();
  if (offAt && now >= offAt) { digitalWrite(OUTPUT_PIN, LOW); offAt = 0; }
  if (armed && now - lastPacket >= WATCHDOG_US) {
    dark(); armed = false; ++watchdogs;
  }
  if (!armed) return;
  for (auto &event : events) {
    if (!event.used || now < event.target) continue;
    event.used = false;
    if (now - event.target > MAX_LATE_US) {
      ++late; reply("LATE", event.seq); continue;
    }
    digitalWrite(OUTPUT_PIN, HIGH);
    const int64_t actual = esp_timer_get_time(); // Software timestamp, not optical measurement.
    offAt = actual + event.width;
    ++fired;
    char payload[96];
    snprintf(payload, sizeof(payload), "%" PRId64 " %" PRId64, event.target, actual);
    reply("FIRED", event.seq, payload);
    now = esp_timer_get_time();
  }
}
void receive() {
  const int size = udp.parsePacket();
  if (!size) return;
  char packet[160];
  if (size >= static_cast<int>(sizeof(packet))) { udp.clear(); return; }
  const int length = udp.read(packet, sizeof(packet) - 1);
  if (length <= 0) return;
  packet[length] = '\0';
  const int64_t received = esp_timer_get_time();
  char kind[12], trailing;
  uint32_t token, seq;
  int consumed = 0;
  if (sscanf(packet, "%11s %" SCNu32 " %" SCNu32 " %n", kind, &token, &seq, &consumed) != 3 || token == 0) return;
  const bool sameOwner = token == session && udp.remoteIP() == owner && udp.remotePort() == ownerPort;
  if (strcmp(kind, "ARM") == 0) {
    if (packet[consumed] != '\0' || (armed && !sameOwner)) return;
    dark();
    owner = udp.remoteIP(); ownerPort = udp.remotePort(); session = token;
    armed = true; lastSeq = 0; lastPacket = received;
    accepted = fired = late = duplicates = watchdogs = 0;
    reply("ARMED", seq); return;
  }
  if (!sameOwner) return;
  if (strcmp(kind, "STOP") == 0 && packet[consumed] == '\0') {
    dark(); armed = false;
    char payload[96];
    snprintf(payload, sizeof(payload), "%" PRIu32 " %" PRIu32 " %" PRIu32 " %" PRIu32 " %" PRIu32,
             accepted, fired, late, duplicates, watchdogs);
    reply("STOPPED", seq, payload); return;
  }
  if (!armed) { reply("DISARMED", seq); return; }
  if (strcmp(kind, "PING") == 0 && packet[consumed] == '\0') {
    lastPacket = received;
    char payload[96];
    snprintf(payload, sizeof(payload), "%" PRId64 " %" PRId64, received, esp_timer_get_time());
    reply("PONG", seq, payload); return;
  }
  if (strcmp(kind, "FIRE") != 0) return;
  int64_t target;
  uint32_t width;
  if (sscanf(packet + consumed, "%" SCNd64 " %" SCNu32 " %c", &target, &width, &trailing) != 2 ||
      target < 0 || width < 1000 || width > 100000) { reply("REJECT", seq); return; }
  lastPacket = received;
  if (seq <= lastSeq) { ++duplicates; reply("DUPLICATE", seq); return; }
  lastSeq = seq; // Never replay an older sequence, even when a command was rejected.
  if (target == 0) target = received; // Explicit immediate-mode comparison.
  if (target - received > MAX_AHEAD_US) { reply("REJECT", seq); return; }
  if (received - target > MAX_LATE_US) { ++late; reply("LATE", seq); return; }
  for (auto &event : events) {
    if (event.used) continue;
    event = {seq, target, width, true}; ++accepted;
    char payload[96];
    snprintf(payload, sizeof(payload), "%" PRId64 " %" PRId64, received, target);
    reply("QUEUED", seq, payload); return;
  }
  reply("FULL", seq);
}
} // namespace

void setup() {
  pinMode(OUTPUT_PIN, OUTPUT); dark();
  Serial.begin(115200);
#if defined(PROBE_ACCESS_POINT)
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  if (!WiFi.softAP(PROBE_AP_SSID, PROBE_AP_PASSWORD, 1, false, 2)) {
    Serial.println("Probe AP failed.");
    return;
  }
  Serial.println("Probe AP ready: 192.168.4.1 (no Internet routing).");
#else
  if (!strlen(PROBE_WIFI_SSID)) {
    Serial.println("Probe disabled: create include/wifi_credentials.h first.");
    return;
  }
#if defined(ARDUINO_XIAO_ESP32C6)
  // C6-only onboard antenna switch. S3 uses its attached external antenna.
  pinMode(3, OUTPUT); digitalWrite(3, LOW);
  pinMode(14, OUTPUT); digitalWrite(14, LOW);
#endif
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(PROBE_WIFI_SSID, PROBE_WIFI_PASSWORD);
  esp_wifi_set_ps(WIFI_PS_NONE); // Test latency first; battery consumption is not optimized.
#endif
}

void loop() {
  static bool listening = false;
#if defined(PROBE_ACCESS_POINT)
  const bool networkReady = WiFi.getMode() == WIFI_AP && WiFi.softAPIP() == IPAddress(192, 168, 4, 1);
#else
  const bool networkReady = WiFi.status() == WL_CONNECTED;
#endif
  if (!networkReady) {
    dark(); armed = false;
    if (listening) udp.stop();
    listening = false;
    delay(10); return;
  }
  if (!listening) {
    listening = udp.begin(PORT) != 0;
    if (listening) {
      Serial.print("Probe IP: ");
#if defined(PROBE_ACCESS_POINT)
      Serial.println(WiFi.softAPIP());
#else
      Serial.println(WiFi.localIP());
#endif
    }
  }
  serviceOutput();
  receive();
  serviceOutput();
  delay(1); // Polling probe; lateness is logged. Not a hardware-timer precision claim.
}
