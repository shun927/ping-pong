(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  if(root) root.PingTimeline=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const TRACKS=Object.freeze({
    // SETTING keeps the sound chosen in 音・光; the others switch it while the timeline plays.
    // RANDOM picks table tennis or metal afresh each time the loop starts.
    sound:{label:'音色',values:['SETTING','PINGPONG','METAL','RANDOM'],initial:'SETTING'},
    phase:{label:'光の関係',values:['SYNC','SPLIT','CHAOS'],initial:'SYNC'},
    offset:{label:'時間差',min:-150,max:150,initial:0,unit:'ms'},
    interval:{label:'打球間隔',min:100,max:2000,initial:400,unit:'ms'},
    left:{label:'左の光量',min:0,max:100,initial:100,unit:'%'},
    right:{label:'右の光量',min:0,max:100,initial:100,unit:'%'},
    volume:{label:'打球の強さ',min:0,max:100,initial:100,unit:'%'},
    rally:{label:'連続ラリー',values:[0,1],initial:1},
    lights:{label:'光の再生',values:[0,1],initial:1}
  });
  // Shape of the segment that starts at a point. hold = jump at the next point.
  const CURVES=Object.freeze(['linear','smooth','hold','fast','slow']);
  const ease=Object.freeze({linear:x=>x,smooth:x=>x*x*(3-2*x),fast:x=>1-(1-x)**3,slow:x=>x**3,hold:()=>0});
  const normalized=new WeakSet();
  let serial=0;
  const uid=prefix=>prefix+'-'+Date.now().toString(36)+'-'+(++serial).toString(36);
  const copy=value=>JSON.parse(JSON.stringify(value));
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const finite=(n,fallback)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
  function freeze(value){
    if(value&&typeof value==='object'&&!Object.isFrozen(value)){
      Object.values(value).forEach(freeze);Object.freeze(value);
    }return value;
  }
  function normalize(raw){
    if(normalized.has(raw)) return raw;
    if(!raw||typeof raw!=='object'||raw.version!==1) throw Error('対応していないプロジェクト形式です。');
    const duration=clamp(finite(raw.duration,120),1,3600);
    const loopStart=clamp(finite(raw.loopStart,0),0,duration-.25);
    const loopEnd=clamp(finite(raw.loopEnd,duration),loopStart+.25,duration);
    const project={version:1,name:String(raw.name||'Untitled').slice(0,80),duration,
      loop:raw.loop!==false,loopStart,loopEnd,tracks:{},notes:[]};
    const ids=new Set();
    const idFor=(id,prefix)=>{let next=typeof id==='string'&&id.length<96?id:uid(prefix);if(ids.has(next))next=uid(prefix);ids.add(next);return next;};
    for(const [name,spec] of Object.entries(TRACKS)){
      const input=raw.tracks?.[name]||[];
      if(!Array.isArray(input)||input.length>256) throw Error('変化点は1トラック256個までです。');
      const byTime=new Map();
      for(const point of input){
        if(!point||!Number.isFinite(point.time)) throw Error('変化点の時刻が不正です。');
        const time=Math.round(clamp(point.time,0,duration)*1000)/1000;
        const value=spec.values?(spec.values.includes(point.value)?point.value:spec.initial)
          :clamp(finite(point.value,spec.initial),spec.min,spec.max);
        byTime.set(time,{id:idFor(point.id,'key'),time,value,
          curve:spec.values?'hold':CURVES.includes(point.curve)?point.curve:'linear'});
      }
      if(!byTime.has(0)) byTime.set(0,{id:idFor(null,'key'),time:0,value:spec.initial,curve:spec.values?'hold':'linear'});
      project.tracks[name]=[...byTime.values()].sort((a,b)=>a.time-b.time);
    }
    if(raw.notes!==undefined&&!Array.isArray(raw.notes)) throw Error('打球のデータが不正です。');
    if((raw.notes?.length||0)>2000) throw Error('一打の配置は2000個までです。');
    for(const note of raw.notes||[]){
      if(!note||!Number.isFinite(note.time)||!['left','right'].includes(note.side)) throw Error('打球の時刻または左右が不正です。');
      project.notes.push({id:idFor(note.id,'hit'),time:Math.round(clamp(note.time,0,Math.max(0,duration-.001))*1000)/1000,
        side:note.side,strength:clamp(finite(note.strength,100),0,100)});
    }
    project.notes.sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
    for(let i=8;i<project.notes.length;i++) if(project.notes[i].time-project.notes[i-8].time<.25)
      throw Error('0.25秒内の一打は8個まで配置できます。');
    if(project.loop){
      const length=loopEnd-loopStart;
      const seam=project.notes.filter(n=>n.time>=loopStart&&n.time<loopEnd).flatMap(n=>[n.time,n.time+length]).sort((a,b)=>a-b);
      for(let i=8;i<seam.length;i++)if(seam[i]-seam[i-8]<.25-1e-9)
        throw Error('ループの境目で一打が集中しています。間隔を広げてください。');
    }
    freeze(project);normalized.add(project);return project;
  }
  function preset(config,frames){
    const duration=config.cycleSeconds;
    const raw={version:1,name:'ping-pong',duration,loop:true,loopStart:0,loopEnd:duration,tracks:{},notes:[]};
    for(const [name,spec] of Object.entries(TRACKS)) raw.tracks[name]=[{time:0,value:spec.initial}];
    for(const name of ['phase','offset','interval']) raw.tracks[name]=frames.map((frame,i)=>({
      id:'preset-'+name+'-'+i,time:frame[0]/120*duration,
      value:name==='phase'?frame[1]:name==='offset'?frame[2]*config.maxOffset
        :config.minInterval+frame[3]*(config.maxInterval-config.minInterval),curve:'smooth'}));
    return normalize(raw);
  }
  function position(project,seconds){
    const p=normalize(project),time=Math.max(0,finite(seconds,0));
    if(p.loop&&time>=p.loopEnd) return p.loopStart+(time-p.loopEnd)%(p.loopEnd-p.loopStart);
    return Math.min(time,p.duration);
  }
  function valueAt(points,time){
    let lo=0,hi=points.length-1;
    while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(points[mid].time<=time)lo=mid;else hi=mid-1;}
    const a=points[lo],b=points[lo+1];
    if(!b||a.curve==='hold'||time<=a.time) return a.value;
    const mix=ease[a.curve](clamp((time-a.time)/(b.time-a.time),0,1));
    return a.value+(b.value-a.value)*mix;
  }
  function evaluate(project,seconds){
    const p=normalize(project),time=position(p,seconds),values={};
    for(const name of Object.keys(TRACKS)) values[name]=valueAt(p.tracks[name],time);
    const done=!p.loop&&seconds>=p.duration;
    return {...values,offset:Math.round(values.offset),interval:Math.round(values.interval),
      rally:!!values.rally&&!done,lights:!!values.lights&&!done,done,position:time,
      cycle:p.loop&&seconds>=p.loopEnd?2+Math.floor((seconds-p.loopEnd)/(p.loopEnd-p.loopStart)):1,
      stage:values.rally?'ラリー':'休符'};
  }
  function notesBetween(project,from,to){
    const p=normalize(project),result=[];
    if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from||to-from>5) return result;
    for(const note of p.notes){
      if(note.time>=from&&note.time<to&&(!p.loop||note.time<p.loopEnd)) result.push({...note,elapsed:note.time});
      if(p.loop&&note.time>=p.loopStart&&note.time<p.loopEnd){
        const length=p.loopEnd-p.loopStart;
        const first=Math.max(1,Math.ceil((from-note.time)/length));
        const last=Math.floor((to-note.time-1e-9)/length);
        for(let k=first;k<=last;k++) result.push({...note,elapsed:note.time+k*length});
      }
    }
    return result.sort((a,b)=>a.elapsed-b.elapsed||a.id.localeCompare(b.id));
  }
  function needsPwm(project){
    const p=normalize(project);
    return ['left','right'].some(name=>p.tracks[name].some((key,i,keys)=>
      (key.value!==0&&key.value!==100)||(i<keys.length-1&&key.curve!=='hold'&&key.value!==keys[i+1].value)));
  }
  function editPoint(project,track,point){
    if(!TRACKS[track]) throw Error('トラックが不正です。');
    const raw=copy(project),keys=raw.tracks[track];
    const index=keys.findIndex(key=>key.id===point.id);
    if(keys.some((key,i)=>i!==index&&Math.abs(key.time-point.time)<.001))
      throw Error('同じ時刻に変化点があります。その点を選んで編集してください。');
    // Moving the start point away from 0 leaves a flat lead-in at the same value.
    if(index===0&&point.time>0) keys.push({id:uid('key'),time:0,value:point.value??keys[0].value,curve:TRACKS[track].values?'hold':'linear'});
    if(index>=0) keys[index]={...keys[index],...point};
    else keys.push({...point,id:uid('key')});
    return normalize(raw);
  }
  // Sets the shape of the segment that starts at the point `id` (the next point's way in).
  function setCurve(project,track,id,curve){
    if(!TRACKS[track]||TRACKS[track].values) throw Error('このトラックは段階的に切り替わります。');
    if(!CURVES.includes(curve)) throw Error('変化の形が不正です。');
    const raw=copy(project),key=raw.tracks[track].find(point=>point.id===id);
    if(!key) throw Error('変化点が見つかりません。');
    key.curve=curve;return normalize(raw);
  }
  function editNote(project,note){
    const raw=copy(project),index=raw.notes.findIndex(hit=>hit.id===note.id);
    if(index>=0) raw.notes[index]={...raw.notes[index],...note};
    else raw.notes.push({...note,id:uid('hit')});
    return normalize(raw);
  }
  function remove(project,id){
    const raw=copy(project);
    raw.notes=raw.notes.filter(note=>note.id!==id);
    for(const [name,keys] of Object.entries(raw.tracks)){
      const index=keys.findIndex(key=>key.id===id);
      if(index<0) continue;
      if(keys.length===1) throw Error('トラックの最後の1点は削除できません。値は変更できます。');
      keys.splice(index,1);
      // The track still needs a value at 0 s: hold the new first value from the start.
      if(index===0&&keys[0].time>0) keys.unshift({id:uid('key'),time:0,value:keys[0].value,curve:TRACKS[name]?.values?'hold':'linear'});
    }
    return normalize(raw);
  }
  class History{
    constructor(project){this.present=normalize(project);this.past=[];this.future=[];}
    commit(next){next=normalize(next);if(JSON.stringify(next)===JSON.stringify(this.present))return false;
      this.past.push(this.present);if(this.past.length>80)this.past.shift();this.present=next;this.future=[];return true;}
    undo(){if(!this.past.length)return false;this.future.push(this.present);this.present=this.past.pop();return true;}
    redo(){if(!this.future.length)return false;this.past.push(this.present);this.present=this.future.pop();return true;}
  }
  return Object.freeze({TRACKS,CURVES,ease,normalize,preset,position,valueAt,evaluate,notesBetween,needsPwm,editPoint,setCurve,editNote,remove,History,copy,uid});
});
