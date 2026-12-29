#define OMEGA_HOST 1
#include "pin_plan.h"
#include "controller.c"
#include <assert.h>

int main(void) {
  OmegaPLC plc = {0};
  uint8_t levels[OMEGA_CHANNELS] = {0};
  for (unsigned mask = 0; mask < 16; ++mask) {
    for (unsigned i = 0; i < 4; ++i) levels[i] = (mask >> i) & 1u;
    assert(omega_inputs(levels) == (mask ^ 1u));
  }
  for (unsigned mask = 0; mask < 4; ++mask) {
    omega_outputs(mask, levels);
    assert(levels[4] == (mask & 1u));
    assert(levels[5] == (mask >> 1));
    assert(omega_inputs(levels) == 14);
  }
  levels[0] = 0; levels[1] = 1; levels[2] = 0; levels[3] = 0;
  for (int i = 0; i < 5; ++i) omega_scan(&plc, omega_inputs(levels), 0);
  assert(plc.bits[8]);
  levels[3] = 1;
  omega_scan(&plc, omega_inputs(levels), 0);
  assert(plc.bits[28] && !plc.bits[8]);
  return 0;
}
