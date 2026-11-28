#pragma once
#include <cstdint>
#include <cstring>
#include <cstdio>
#include <cstdarg>
#include <string>
#include <vector>
#include <cassert>
constexpr int D1=2,D3=4,LOW=0,HIGH=1,OUTPUT=1;
extern int64_t fakeNow, readCost;
void advanceTo(int64_t target);
#define ARDUINO_ISR_ATTR
using portMUX_TYPE=int;
#define portMUX_INITIALIZER_UNLOCKED 0
static int criticalDepth=0;
inline void portENTER_CRITICAL(portMUX_TYPE*) {++criticalDepth;}
inline void portEXIT_CRITICAL(portMUX_TYPE*) {--criticalDepth;}
inline void portENTER_CRITICAL_ISR(portMUX_TYPE*) {++criticalDepth;}
inline void portEXIT_CRITICAL_ISR(portMUX_TYPE*) {--criticalDepth;}
struct PinWrite { int pin,value; int64_t at; };
extern std::vector<PinWrite> pinWrites;
inline void digitalWrite(int pin,int value) {pinWrites.push_back({pin,value,fakeNow});}
inline void pinMode(int,int) {}
struct FakeSerial {
  std::string incoming,replies;
  void begin(int) {}
  void setTxTimeoutMs(int value) {txTimeout=value;}
  int txTimeout=-1;
  int available() const {return static_cast<int>(incoming.size());}
  char read() {char c=incoming.front();incoming.erase(0,1);advanceTo(fakeNow+readCost);return c;}
  void println(const char* value) {assert(criticalDepth==0);replies+=std::string(value)+"\n";}
  void printf(const char* format,...) {
    assert(criticalDepth==0);
    char buffer[512];va_list args;va_start(args,format);
    vsnprintf(buffer,sizeof(buffer),format,args);va_end(args);replies+=buffer;
  }
};
extern FakeSerial Serial;
