(function(root){
  'use strict';
  // Interval timers that keep their pace while the window is hidden, minimised or covered.
  // Browsers slow main-thread timers in such windows to about once a second, which starves the
  // audio scheduler (25 ms) and the light heartbeat (the S3 turns its lights off after 750 ms).
  // Timers inside a worker are not slowed, so the worker only ticks and the work stays here.
  const SOURCE='const timers=new Map();onmessage=e=>{const [op,id,ms]=e.data;'+
    'if(op==="set")timers.set(id,setInterval(()=>postMessage(id),ms));else{clearInterval(timers.get(id));timers.delete(id);}};';
  let worker,next=0;
  const callbacks=new Map();
  function ticker(){
    if(worker!==undefined) return worker;
    try{
      worker=new Worker(URL.createObjectURL(new Blob([SOURCE],{type:'text/javascript'})));
      worker.onmessage=event=>callbacks.get(event.data)?.();
    }catch(_){worker=null;}
    return worker;
  }
  function set(callback,ms){
    if(!ticker()) return setInterval(callback,ms);
    const id='steady-'+(++next);
    callbacks.set(id,callback);worker.postMessage(['set',id,ms]);
    return id;
  }
  function clear(id){
    if(typeof id!=='string'){clearInterval(id);return;}
    callbacks.delete(id);worker?.postMessage(['clear',id]);
  }
  root.PingSteadyTimer=Object.freeze({setInterval:set,clearInterval:clear});
})(window);
