#include <Arduino.h>
#include <esp_timer.h>
#include <driver/gptimer.h>
#include <inttypes.h>
#include "light_queue.h"
#include "pwm_output.h"

namespace {
constexpr int LEFT_PIN = D1;  // GPIO2, current K4 circuit
constexpr int RIGHT_PIN = D3; // GPIO4
LightQueue lights;
char line[128];
size_t length = 0;
bool overflow = false;
int appliedLeft = -1,appliedRight = -1;
portMUX_TYPE lightsMux = portMUX_INITIALIZER_UNLOCKED;
gptimer_handle_t lightTimer = nullptr;
bool timerReady = false;
bool timingFault = false;

void ARDUINO_ISR_ATTR output() {
  if(appliedLeft!=lights.left){setLightPwm(0,lights.left);appliedLeft=lights.left;}
  if(appliedRight!=lights.right){setLightPwm(1,lights.right);appliedRight=lights.right;}
}
// No parsing, USB writes or allocations in this interrupt. All queue access
// (including STOP) uses the same lock; an old interrupt cannot relight after STOP.
bool ARDUINO_ISR_ATTR onLightTimer(gptimer_handle_t, const gptimer_alarm_event_data_t*, void*) {
  portENTER_CRITICAL_ISR(&lightsMux);
  if (!lights.tick(esp_timer_get_time())) timingFault = true;
  output();
  portEXIT_CRITICAL_ISR(&lightsMux);
  return false;
}
void serviceLights() {
  portENTER_CRITICAL(&lightsMux);
  const bool fault = timingFault;
  timingFault = false;
  portEXIT_CRITICAL(&lightsMux);
  if (fault) Serial.println("ERR TIMING");
}
void disarmLights() {
  portENTER_CRITICAL(&lightsMux);
  lights.disarm(); output();
  portEXIT_CRITICAL(&lightsMux);
}
bool startLightTimer() {
  gptimer_config_t config = {};
  config.clk_src = GPTIMER_CLK_SRC_DEFAULT;
  config.direction = GPTIMER_COUNT_UP;
  config.resolution_hz = 1000000;
  if (gptimer_new_timer(&config, &lightTimer) != ESP_OK) return false;
  gptimer_event_callbacks_t callbacks = {};
  callbacks.on_alarm = onLightTimer;
  if (gptimer_register_event_callbacks(lightTimer, &callbacks, nullptr) != ESP_OK) return false;
  gptimer_alarm_config_t alarm = {};
  alarm.alarm_count = 100; // 100 us nominal service interval, NOT sync accuracy.
  alarm.reload_count = 0;
  alarm.flags.auto_reload_on_alarm = true;
  if (gptimer_set_alarm_action(lightTimer, &alarm) != ESP_OK) return false;
  if (gptimer_enable(lightTimer) != ESP_OK) return false;
  return gptimer_start(lightTimer) == ESP_OK;
}
void command() {
  uint32_t id;
  int64_t at;
  unsigned mask, hold, left,right;
  char extra;
  if (!strcmp(line, "HELLO")) {
    disarmLights(); Serial.println(timerReady ? "PING-LIGHTS 1" : "ERR TIMER");
    if(timerReady)Serial.println("CAPS PWM8");
  } else if (sscanf(line, "SYNC %" SCNu32 " %c", &id, &extra) == 1) {
    Serial.printf("TIME %" PRIu32 " %" PRId64 "\n", id, esp_timer_get_time());
  } else if (!strcmp(line, "ARM")) {
    portENTER_CRITICAL(&lightsMux);
    if (timerReady) lights.arm(esp_timer_get_time()); else lights.disarm();
    output();
    portEXIT_CRITICAL(&lightsMux);
    Serial.println(timerReady ? "ARMED" : "ERR TIMER");
  } else if (!strcmp(line, "STOP")) {
    portENTER_CRITICAL(&lightsMux);
    lights.stop(); output();
    portEXIT_CRITICAL(&lightsMux);
    Serial.println("STOPPED");
  } else if (sscanf(line, "PING %" SCNu32 " %c", &id, &extra) == 1) {
    // A heartbeat never re-arms a timed-out session.
    portENTER_CRITICAL(&lightsMux);
    const int64_t contactNow = esp_timer_get_time();
    const bool alive = timerReady && lights.armed && contactNow - lights.lastContact <= 750000;
    if (alive) lights.lastContact = contactNow;
    else { lights.disarm(); output(); }
    portEXIT_CRITICAL(&lightsMux);
    if (alive) {
      Serial.printf("PONG %" PRIu32 "\n", id);
    } else Serial.println("ERR DISARMED");
  } else if (sscanf(line,"LEVEL %" SCNu32 " %" SCNd64 " %u %u %u %c",&id,&at,&left,&right,&hold,&extra)==5) {
    portENTER_CRITICAL(&lightsMux);
    const bool queued=timerReady&&lights.enqueueLevels(id,at,left,right,hold,esp_timer_get_time());
    if(!queued){lights.disarm();output();}
    portEXIT_CRITICAL(&lightsMux);
    if(queued)Serial.printf("QUEUED %" PRIu32 "\n",id);else Serial.println("ERR COMMAND");
  } else if (sscanf(line, "AT %" SCNu32 " %" SCNd64 " %u %u %c", &id, &at, &mask, &hold, &extra) == 4) {
    portENTER_CRITICAL(&lightsMux);
    const bool queued = timerReady && lights.enqueue(id, at, mask, hold, esp_timer_get_time());
    if (!queued) { lights.disarm(); output(); }
    portEXIT_CRITICAL(&lightsMux);
    if (queued) Serial.printf("QUEUED %" PRIu32 "\n", id);
    else Serial.println("ERR COMMAND");
  } else {
    disarmLights(); Serial.println("ERR COMMAND");
  }
}
}

void setup() {
  pinMode(LEFT_PIN, OUTPUT); pinMode(RIGHT_PIN, OUTPUT);
  digitalWrite(LEFT_PIN, LOW); digitalWrite(RIGHT_PIN, LOW);
  Serial.begin(115200); // Never wait for a PC to boot into the dark state.
  Serial.setTxTimeoutMs(0); // A PC that stops reading must not block the lighting clock.
  const bool pwmReady=beginLightPwm();
  output();
  timerReady = pwmReady&&startLightTimer();
  if (!timerReady) { disarmLights(); Serial.println("ERR TIMER"); }
}
void loop() {
  serviceLights();
  // Bound input work so timing-fault reporting stays responsive as well.
  for (unsigned budget = 0; budget < 16 && Serial.available(); ++budget) {
    const char c = Serial.read();
    if (c == '\n') {
      if (overflow) { disarmLights(); Serial.println("ERR OVERFLOW"); }
      else { line[length] = 0; command(); }
      length = 0; overflow = false;
      serviceLights();
    } else if (c != '\r') {
      if (length < sizeof(line) - 1 && !overflow) line[length++] = c;
      else { overflow = true; disarmLights(); }
    }
  }
  serviceLights();
}
