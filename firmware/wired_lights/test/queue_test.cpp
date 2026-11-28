#include <cassert>
#include <iostream>
#include "../src/light_queue.h"

int main() {
  LightQueue q;
  assert(!q.enqueue(1, 1000, 1, 50, 0)); // Boot is disarmed.
  q.arm(0);
  assert(q.enqueue(1, 40000, 1, 50, 0));
  assert(!q.enqueue(1, 41000, 2, 50, 0)); // Duplicate ID.
  assert(!q.enqueue(2, -1, 1, 50, 0));
  assert(!q.enqueue(2, 500001, 1, 50, 0));
  assert(!q.enqueue(2, 40000, 4, 50, 0));
  assert(!q.enqueue(2, 40000, 1, 2001, 0));
  assert(q.tick(39999) && q.mask == 0);
  assert(q.tick(40000) && q.mask == 1);
  assert(q.tick(90000) && q.mask == 0); // Pulse ends on the device clock.
  assert(q.enqueue(2, 100000, 2, 50, 90000));
  q.stop();
  assert(q.tick(100000) && q.mask == 0); // STOP removes future events.
  assert(q.armed);
  assert(q.enqueue(3, 150000, 2, 50, 100000));
  assert(!q.tick(155001) && !q.armed && q.mask == 0); // Late events fail closed.
  q.arm(0);
  assert(q.enqueue(1, 10000, 3, 2000, 0));
  assert(q.tick(10000) && q.mask == 3);
  assert(!q.tick(750001) && q.mask == 0 && !q.armed); // Lost heartbeat.
  assert(!q.enqueue(2, 800000, 1, 10, 750002)); // No implicit recovery.
  q.arm(0);
  for (unsigned i = 1; i <= 32; ++i) assert(q.enqueue(i, 10000, 1, 10, 0));
  assert(!q.enqueue(33, 10000, 1, 10, 0)); // Bounded memory.
  q.arm(0);
  assert(q.enqueue(1, 30000, 1, 50, 0));
  assert(q.enqueue(2, 28000, 2, 50, 0));
  assert(q.tick(30000) && q.mask == 1); // Ordered by target time.
  q.arm(0);
  assert(!q.enqueue(1, 800000, 1, 50, 760000)); // Expired session cannot queue.
  const int64_t nineHours = INT64_C(9) * 60 * 60 * 1000000;
  q.arm(nineHours);
  assert(q.enqueue(1, nineHours + 40000, 2, 50, nineHours));
  assert(q.tick(nineHours + 40000) && q.mask == 2); // No 32-bit micros wraparound.
  q.arm(0);
  assert(q.enqueueLevels(1,40000,35,180,80,0));
  assert(q.tick(40000) && q.left==35 && q.right==180 && q.mask==3);
  assert(q.enqueueLevels(2,60000,200,0,60,40000));
  assert(q.tick(60000) && q.left==200 && q.right==0 && q.mask==1);
  assert(q.tick(120000) && q.left==0 && q.right==0);
  assert(!q.enqueueLevels(3,150000,256,0,80,120000));
  assert(q.enqueueLevels(3,150000,50,90,80,120000));q.stop();
  assert(q.tick(150000) && q.left==0 && q.right==0);
  std::cout << "Lighting queue: timing, PWM bounds/expiry, stop and watchdog passed.\n";
}
