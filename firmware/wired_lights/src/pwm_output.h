#pragma once
#include <Arduino.h>
#if defined(ARDUINO_ARCH_ESP32)
#include <hal/ledc_ll.h>
#include <soc/ledc_struct.h>
// Channels are owned exclusively here. Arduino's public duty API can acquire
// fade locks, so the deadline ISR uses only the matching low-level registers.
inline bool beginLightPwm(){
  return ledcAttachChannel(D1,5000,8,0)&&ledcAttachChannel(D3,5000,8,1);
}
inline void ARDUINO_ISR_ATTR setLightPwm(unsigned channel,uint8_t duty){
  const auto ch=static_cast<ledc_channel_t>(channel);
  ledc_ll_set_duty_int_part(&LEDC,LEDC_LOW_SPEED_MODE,ch,duty==255?256:duty);
  ledc_ll_set_duty_direction(&LEDC,LEDC_LOW_SPEED_MODE,ch,LEDC_DUTY_DIR_INCREASE);
  ledc_ll_set_duty_num(&LEDC,LEDC_LOW_SPEED_MODE,ch,1);
  ledc_ll_set_duty_cycle(&LEDC,LEDC_LOW_SPEED_MODE,ch,1);
  ledc_ll_set_duty_scale(&LEDC,LEDC_LOW_SPEED_MODE,ch,0);
  ledc_ll_set_sig_out_en(&LEDC,LEDC_LOW_SPEED_MODE,ch,true);
  ledc_ll_set_duty_start(&LEDC,LEDC_LOW_SPEED_MODE,ch);
  ledc_ll_ls_channel_update(&LEDC,LEDC_LOW_SPEED_MODE,ch);
}
#else
// Host-only simulation: record the requested duty, retain existing GPIO tests.
static uint8_t simulatedDuty[2]={0,0};
inline bool beginLightPwm(){return true;}
inline void setLightPwm(unsigned channel,uint8_t duty){
  simulatedDuty[channel]=duty;digitalWrite(channel?D3:D1,duty?HIGH:LOW);
}
#endif
