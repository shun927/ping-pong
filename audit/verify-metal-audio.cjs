const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname,'..');
const {audioOutputPath}=require('./audio-output.cjs');
const segment = file => {
  const html = fs.readFileSync(file,'utf8');
  return html.slice(html.indexOf('    function connectVoice('),html.indexOf('    function playSynthPaddle('));
};
function wav(channels) {
  const b=Buffer.alloc(44+channels[0].length*4);
  b.write('RIFF'); b.writeUInt32LE(b.length-8,4); b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(2,22);
  b.writeUInt32LE(48000,24); b.writeUInt32LE(192000,28); b.writeUInt16LE(4,32); b.writeUInt16LE(16,34);
  b.write('data',36); b.writeUInt32LE(b.length-44,40);
  for(let i=0;i<channels[0].length;i++) for(let c=0;c<2;c++) b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,channels[c][i]))*32767),44+i*4+c*2);
  return b;
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(root,'web/index.html')).href);
    const sources={before:fs.readFileSync(path.join(__dirname,'fixtures/metal-before-declick.js'),'utf8'),after:segment(path.join(root,'web/index.html'))};
    const result=await page.evaluate(async sources=>{
      async function run(source, options={}) {
        const renderer = new Function('options', source + `
          return (async()=>{
            let seed=913;
            const random=Math.random;
            Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
            const rate=options.rate || 48000, seconds=options.single?1:8;
            audioCtx=new OfflineAudioContext(2,rate*seconds,rate);
            soundMode='METAL'; tone=options.tone ?? 50; resonance=options.resonance ?? 30; space=options.space ?? 28;
            modeBuses.METAL=audioCtx.createGain(); masterGain=audioCtx.createGain();
            masterGain.gain.value=.65**2;modeBuses.METAL.connect(masterGain);
            const limiter=audioCtx.createDynamicsCompressor();
            limiter.threshold.value=-10;limiter.knee.value=4;limiter.ratio.value=10;limiter.attack.value=.002;limiter.release.value=.12;
            masterGain.connect(limiter);limiter.connect(audioCtx.destination);
            noiseBuffer=createNoiseBuffer(1);
            let allocations=0, releases=0;
            for (const method of ['createGain','createStereoPanner','createDelay','createBiquadFilter','createWaveShaper']) {
              const create=audioCtx[method].bind(audioCtx);
              audioCtx[method]=(...args)=>{
                const node=create(...args); allocations++;
                const disconnect=node.disconnect.bind(node); let released=false;
                node.disconnect=(...args)=>{if(!released){released=true;releases++;}return disconnect(...args);};
                return node;
              };
            }
            const count=options.single?1:Math.floor((seconds-1)/((options.interval||250)/1000));
            for(let i=0;i<count;i++) {
              const when=.1+i*(options.interval||250)/1000;
              if(options.noise)playNoiseStrike(i%2?'right':'left',when,.003,7000,.22,.004);
              else playMetalStrike(i%2?'right':'left',when);
            }
            Math.random=random;
            const buffer=await audioCtx.startRendering();
            const channels=[...Array(2)].map((_,i)=>Array.from(buffer.getChannelData(i)));
            let peak=0,energy=0,onsetEnergy=0;
            for(const channel of channels)for(let i=0;i<channel.length;i++){
              peak=Math.max(peak,Math.abs(channel[i]));energy+=channel[i]**2;
              // Compressor lookahead is 6 ms in Chromium.
              if(i>=Math.floor(.106*rate)&&i<Math.floor(.1063*rate))onsetEnergy+=channel[i]**2;
            }
            await new Promise(resolve=>setTimeout(resolve,500));
            return {peak,energy,onsetEnergy,allocations,releases,active:activeRallySources.size,channels:options.capture?channels:null};
          })();
        `);
        return renderer(options);
      }
      const before=await run(sources.before,{capture:true});
      const after=await run(sources.after,{capture:true});
      const noiseBefore=await run(sources.before,{single:true,noise:true});
      const noiseAfter=await run(sources.after,{single:true,noise:true});
      const fast=await run(sources.after,{interval:100,tone:100,resonance:100,space:100});
      const low=await run(sources.after,{single:true,tone:0,rate:44100});
      return {before,after,noiseBefore,noiseAfter,fast,low};
    },sources);
    assert.ok(result.after.energy/result.before.energy>.94 && result.after.energy/result.before.energy<1.04,'retain main sound energy');
    assert.ok(result.noiseAfter.onsetEnergy<result.noiseBefore.onsetEnergy*.7,'smooth the initial noise edge');
    assert.ok(result.noiseAfter.energy<result.noiseBefore.energy,'do not compensate by making the noise louder');
    for(const item of [result.after,result.noiseAfter,result.fast,result.low]) {
      assert.ok(item.peak>0 && item.peak<.98,'no clipping at tested settings');
      assert.equal(item.allocations,item.releases,'all completed voice graph nodes released');
      assert.equal(item.active,0);
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(audioOutputPath('metal-before-declick.wav'),wav(result.before.channels));
    fs.writeFileSync(path.join(root,'output/audio/metal-declick.wav'),wav(result.after.channels));
    for(const item of Object.values(result))delete item.channels;
    fs.writeFileSync(path.join(root,'output/audio/metal-audio-verification.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result,null,2));
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
