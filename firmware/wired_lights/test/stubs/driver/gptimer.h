#pragma once
#include <cstdint>
constexpr int ESP_OK=0, GPTIMER_CLK_SRC_DEFAULT=0, GPTIMER_COUNT_UP=0;
struct gptimer_alarm_event_data_t {};
struct FakeTimer;
using gptimer_handle_t=FakeTimer*;
using TimerCallback=bool(*)(gptimer_handle_t,const gptimer_alarm_event_data_t*,void*);
struct gptimer_config_t {int clk_src=0,direction=0;uint32_t resolution_hz=0;};
struct gptimer_event_callbacks_t {TimerCallback on_alarm=nullptr;};
struct gptimer_alarm_config_t {
  uint64_t alarm_count=0,reload_count=0;
  struct {bool auto_reload_on_alarm=false;} flags;
};
struct FakeTimer {TimerCallback callback=nullptr;int64_t next=0,period=100;bool running=false;};
static FakeTimer fakeTimer;
static bool failTimerStart=false;
inline int gptimer_new_timer(const gptimer_config_t*,gptimer_handle_t* out) {
  fakeTimer=FakeTimer{};*out=&fakeTimer;return ESP_OK;
}
inline int gptimer_register_event_callbacks(gptimer_handle_t t,const gptimer_event_callbacks_t* c,void*) {t->callback=c->on_alarm;return ESP_OK;}
inline int gptimer_set_alarm_action(gptimer_handle_t t,const gptimer_alarm_config_t* a) {t->period=a->alarm_count;return ESP_OK;}
inline int gptimer_enable(gptimer_handle_t) {return ESP_OK;}
inline int gptimer_start(gptimer_handle_t t) {
  if(failTimerStart) return -1;
  t->running=true;t->next=fakeNow+t->period;return ESP_OK;
}
inline void advanceTo(int64_t target) {
  while(fakeTimer.running && fakeTimer.next<=target) {
    fakeNow=fakeTimer.next;fakeTimer.next+=fakeTimer.period;
    fakeTimer.callback(&fakeTimer,nullptr,nullptr);
  }
  fakeNow=target;
}
