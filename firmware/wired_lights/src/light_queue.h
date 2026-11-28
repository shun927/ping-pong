#pragma once
#include <stdint.h>

// Independent of Arduino so timing and fail-closed behavior can be tested on PC.
class LightQueue {
 public:
  struct Event { int64_t at; uint32_t id; uint16_t hold; uint8_t mask; bool used; uint8_t left,right; };
  Event events[32]{};
  bool armed = false;
  uint8_t mask = 0;
  uint8_t left = 0,right = 0;
  uint32_t lastId = 0;
  int64_t lastContact = 0, offAt = 0;

  void stop() {
    mask = 0;
    left=right=0;
    offAt = 0;
    for (auto &event : events) event.used = false;
  }
  void disarm() { stop(); armed = false; }
  void arm(int64_t now) { stop(); lastId = 0; lastContact = now; armed = true; }
  bool enqueue(uint32_t id, int64_t at, unsigned value, unsigned hold, int64_t now) {
    if(value>3)return false;
    return enqueueLevels(id,at,(value&1)?255:0,(value&2)?255:0,hold,now);
  }
  bool enqueueLevels(uint32_t id,int64_t at,unsigned l,unsigned r,unsigned hold,int64_t now){
    if (!armed || now - lastContact > 750000 || id <= lastId || l>255 || r>255 ||
        hold < 1 || hold > 2000 || at < now || at - now > 500000) return false;
    for (auto &event : events) if (!event.used) {
      event = {at, id, static_cast<uint16_t>(hold),static_cast<uint8_t>((l?1:0)|(r?2:0)),true,static_cast<uint8_t>(l),static_cast<uint8_t>(r)};
      lastId = id;
      return true;
    }
    return false;
  }
  bool tick(int64_t now) {
    if (armed && now - lastContact > 750000) { disarm(); return false; }
    // Apply in timestamp order, even when serial arrival order differs.
    while (true) {
      Event *next = nullptr;
      for (auto &event : events) if (event.used && event.at <= now &&
          (!next || event.at < next->at || (event.at == next->at && event.id < next->id))) next = &event;
      if (!next) break;
      if (now - next->at > 5000) { disarm(); return false; }
      mask = next->mask;
      left=next->left;right=next->right;
      offAt = next->at + int64_t(next->hold) * 1000;
      next->used = false;
    }
    if (offAt && now >= offAt) { mask = 0; left=right=0; offAt = 0; }
    return true;
  }
};
