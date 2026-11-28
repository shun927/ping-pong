const test=require('node:test');
const assert=require('node:assert/strict');
const {readiness}=require('./exhibition');
const ready={audioState:'running',soundMode:'METAL',sampleState:'ready',muted:false,lightsReady:true,calibrationActive:false};
const options={outputConfirmed:true,sessionMode:'exhibition'};
test('operator starts only after audio, manual output confirmation and physical lights are ready',()=>{
  assert.equal(readiness(ready,options),'');
  assert.match(readiness({...ready,audioState:'未準備'},options),/音を準備/);
  assert.match(readiness(ready,{...options,outputConfirmed:false}),/出力先/);
  assert.match(readiness({...ready,lightsReady:false},options),/実物ライト/);
});
test('PC preview is explicit and does not pretend hardware is connected',()=>{
  assert.equal(readiness({...ready,lightsReady:false},{...options,sessionMode:'preview'}),'');
  assert.match(readiness({...ready,lightsReady:false},options),/未接続/);
});
test('mute, preparation and calibration have actionable separate explanations',()=>{
  assert.match(readiness({...ready,muted:true},options),/消音解除/);
  assert.equal(readiness({...ready,muted:true},{...options,includeMute:false}),'');
  assert.match(readiness(ready,{...options,preparing:true}),/準備しています/);
  assert.match(readiness({...ready,calibrationActive:true},options),/接続・テスト.*テスト終了/);
});
test('missing samples block ping-pong but not the synthesized metal sound',()=>{
  assert.match(readiness({...ready,soundMode:'PINGPONG',sampleState:'error'},options),/音素材/);
  assert.equal(readiness({...ready,sampleState:'error'},options),'');
});
