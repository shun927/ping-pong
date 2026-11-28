const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {audioOutputPath}=require('./audio-output.cjs');
test('regression audio keeps current previews separate from generated historical comparisons',()=>{
  assert.equal(path.dirname(audioOutputPath('pingpong-G-bounce.wav',{create:false})),path.resolve(__dirname,'../output/audio'));
  assert.equal(path.dirname(audioOutputPath('pingpong-F-attack.wav',{create:false})),path.resolve(__dirname,'../output/audio/comparisons'));
  assert.throws(()=>audioOutputPath('../outside.wav',{create:false}));
});
test('the before-declick fixture retains the old renderer without the old application UI or assets',()=>{
  const source=fs.readFileSync(path.join(__dirname,'fixtures/metal-before-declick.js'),'utf8');
  assert.ok(source.includes('function connectVoice('));assert.ok(source.includes('function playMetalStrike('));
  assert.equal(source.includes('<html'),false);assert.equal(source.includes('function playSynthPaddle('),false);
  assert.doesNotThrow(()=>new Function(source));
});
