#include <cassert>
#include <iostream>
#include "stubs/Arduino.h"
int64_t fakeNow=0,readCost=0;
std::vector<PinWrite> pinWrites;
FakeSerial Serial;
#include "../src/main.cpp"
static void send(const std::string& value) {
  Serial.incoming+=value+"\n";
  unsigned loops=0;
  while(Serial.available()) {loop();assert(++loops<1000);}
}
int main() {
  setup();assert(Serial.txTimeout==0);assert(!lights.armed);
  assert(pinWrites.back().value==LOW);
  const auto bootWrites=pinWrites.size();
  for(int i=0;i<100;i++) loop();
  assert(pinWrites.size()==bootWrites); // No repeated GPIO writes while idle.
  send("HELLO");assert(Serial.replies.find("PING-LIGHTS 1")!=std::string::npos);
  send("AT 1 5000 1 80");assert(!lights.armed && lights.mask==0);
  send("ARM");send("AT 1 5000 1 80");
  // Synthetic heavy USB input: 200 us/read, 32 bytes = 6.4 ms.
  // Timer must run during input, independently of the 16-byte batch.
  readCost=200;Serial.incoming=std::string(32,'x');
  while(Serial.available()) loop();
  assert(lights.armed && lights.mask==1);
  assert(pinWrites[bootWrites].pin==D1 && pinWrites[bootWrites].value==HIGH);
  assert(pinWrites[bootWrites].at-5000<100);
  readCost=0;Serial.incoming="\n";loop(); // Invalid partial command fails closed.
  assert(!lights.armed && lights.mask==0);
  send("ARM");send("AT 1 10000 2 80");advanceTo(10000);loop();
  assert(lights.mask==2);send("STOP");assert(lights.armed && lights.mask==0);
  send(std::string(140,'z'));assert(!lights.armed && lights.mask==0);
  send("ARM");advanceTo(fakeNow+750100);loop();assert(!lights.armed && lights.mask==0);
  send("PING 50");assert(!lights.armed); // No implicit restart after a fault.
  send("ARM");send("AT 1 99999999 1 80");assert(!lights.armed);
  // Main loop does not run at all; interrupt alone lights, expires, and disarms.
  send("ARM");
  const int64_t eventAt=fakeNow+1050;
  send("AT 1 "+std::to_string(eventAt)+" 1 80");
  advanceTo(eventAt+99);assert(lights.mask==1);
  assert(pinWrites[pinWrites.size()-2].at-eventAt<100);
  advanceTo(eventAt+80099);assert(lights.mask==0);
  advanceTo(fakeNow+750100);assert(!lights.armed);
  loop();assert(Serial.replies.find("ERR TIMING")!=std::string::npos);
  // A STOP cancels pending events; future interrupts cannot restore them.
  send("ARM");send("AT 1 "+std::to_string(fakeNow+1000)+" 2 80");
  send("STOP");advanceTo(fakeNow+5000);assert(lights.mask==0);
  // Interrupt delayed beyond allowed lateness fails dark rather than playing late.
  send("ARM");send("AT 1 "+std::to_string(fakeNow+1000)+" 1 80");
  fakeNow+=7000;onLightTimer(nullptr,nullptr,nullptr);
  assert(!lights.armed && lights.mask==0);
  loop(); // Deliver the pending timing fault before the next simulated boot.
  send("HELLO");assert(Serial.replies.find("CAPS PWM8")!=std::string::npos);
  send("ARM");const int64_t pwmAt=fakeNow+1000;
  send("LEVEL 1 "+std::to_string(pwmAt)+" 40 170 80");advanceTo(pwmAt+99);
  assert(simulatedDuty[0]==40 && simulatedDuty[1]==170);
  advanceTo(pwmAt+80099);assert(simulatedDuty[0]==0 && simulatedDuty[1]==0);
  send("LEVEL 2 "+std::to_string(fakeNow+1000)+" 256 0 80");assert(!lights.armed);
  // Timer initialization failure must not arm or identify as a working light device.
  failTimerStart=true;setup();Serial.replies.clear();send("HELLO");send("ARM");
  assert(!lights.armed && lights.mask==0);
  assert(Serial.replies=="ERR TIMER\nERR TIMER\n");
  std::cout<<"Firmware protocol: timer-independent deadlines/expiry/watchdog, STOP, late ISR, initialization failure and USB checks passed.\n";
}
