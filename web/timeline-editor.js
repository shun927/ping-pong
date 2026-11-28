(function(root){
  'use strict';
  const T=root.PingTimeline;
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const clock=value=>Math.floor(value/60).toString().padStart(2,'0')+':'+(value%60).toFixed(2).padStart(5,'0');
  const names={SYNC:'同期',SPLIT:'左右反転',CHAOS:'ランダム',SETTING:'設定どおり',PINGPONG:'卓球音',METAL:'金属音',RANDOM:'毎回ランダム'};
  // Order is the order shown in menus.
  const CURVE_LABELS={hold:'段差（一気に）',fast:'急に立ち上がる',linear:'直線',smooth:'なめらか',slow:'ゆっくり始まる'};
  const TRACK_ORDER=['sound','phase','rally','lights','offset','interval','left','right','volume'];
  const curveOptions=selected=>Object.entries(CURVE_LABELS)
    .map(([value,label])=>`<option value="${value}" ${selected===value?'selected':''}>${label}</option>`).join('');

  const TOOLBAR=`<div class="daw-toolbar">
    <div class="daw-tools" role="group" aria-label="編集ツール"><button data-tool="select" aria-pressed="true">選択</button><button data-tool="add" aria-pressed="false">追加</button></div>
    <button data-action="undo" aria-label="元に戻す" title="Ctrl+Z">↶</button><button data-action="redo" aria-label="やり直し" title="Ctrl+Y">↷</button>
    <span class="daw-spacer"></span>
    <button data-action="project">全体設定</button>
    <details class="daw-file-menu"><summary>ファイル</summary><div><button data-action="new">新規</button><button data-action="preset">標準パターン</button>${(root.PingCompositions||[]).map(c=>`<button data-action="composition:${esc(c.id)}">${esc(c.label)}</button>`).join('')}<button data-action="export">JSONを書き出す</button><button data-action="import">JSONを開く</button></div></details>
    <input data-ui="file" type="file" accept=".json,application/json" hidden>
    <label title="追加する点に向かう変化の形">入り方<select data-ui="shape"><option value="keep">前と同じ</option>${curveOptions('')}</select></label>
    <label>スナップ<select data-ui="snap"><option value="0">なし</option><option value="0.01">0.01秒</option><option value="0.05">0.05秒</option><option value="0.1" selected>0.1秒</option><option value="0.5">0.5秒</option><option value="1">1秒</option></select></label>
    <label>ズーム<select data-ui="zoom"><option value="1">全体</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></label>
  </div>
  <div class="daw-scroll"><div class="daw-canvas"><div class="daw-ruler-row"><span>秒</span><div class="daw-ruler" data-seek="true"></div></div><div class="daw-rows"></div>
  <div class="daw-seek-row"><span>再生位置</span><div class="daw-seek-lane"><input data-ui="seek" type="range" min="0" max="120" step="0.01" value="0" aria-label="再生位置"></div></div></div></div>
  <div class="daw-menu" role="menu" hidden></div>`;

  class TimelineEditor{
    // clock: element that shows the playhead time (the host's transport bar).
    constructor({mount,inspector,project,clock,onChange,onSeek,onTransport,onNotice,getState}){
      Object.assign(this,{mount,inspector,clock,onChange,onSeek,onTransport,onNotice,getState});
      this.history=new T.History(project);this.project=this.history.present;
      this.selection=null;this.tool='select';this.shape='keep';this.snap=.1;this.zoom=1;this.drag=null;this.editing=false;
      this.mount.classList.add('daw-editor');this.inspector.classList.add('daw-inspector');
      this.mount.innerHTML=TOOLBAR;
      this.rows=this.mount.querySelector('.daw-rows');this.canvas=this.mount.querySelector('.daw-canvas');
      this.seekInput=this.mount.querySelector('[data-ui="seek"]');
      this.mount.addEventListener('click',event=>this.click(event));
      this.mount.addEventListener('dblclick',event=>{
        const lane=this.laneSvg(event.target);
        if(this.tool!=='add'&&lane&&!event.target.closest('[data-item]'))this.addAt(lane,event);
      });
      this.mount.addEventListener('pointerdown',event=>this.pointerDown(event));
      this.mount.addEventListener('pointermove',event=>this.pointerMove(event));
      this.mount.addEventListener('pointerup',()=>this.endDrag());
      this.mount.addEventListener('pointercancel',()=>this.cancelDrag());
      this.mount.addEventListener('keydown',event=>this.key(event));
      this.mount.addEventListener('contextmenu',event=>this.openMenu(event));
      this.menu=this.mount.querySelector('.daw-menu');
      document.addEventListener('pointerdown',event=>{if(!this.menu.hidden&&!this.menu.contains(event.target))this.closeMenu();},true);
      window.addEventListener('blur',()=>this.closeMenu());
      this.inspector.addEventListener('keydown',event=>this.key(event));
      this.inspector.addEventListener('input',event=>this.input(event,false));
      this.inspector.addEventListener('change',event=>this.input(event,true));
      this.inspector.addEventListener('focusout',event=>{
        if(event.target.dataset.project==='duration'&&Number(event.target.value)!==this.project.duration)this.input(event,true);
        if(this.editing){this.editing=false;this.history.commit(this.project);this.updateButtons();}
      });
      this.inspector.addEventListener('click',event=>{
        const action=event.target.closest('[data-action]')?.dataset.action;
        if(action==='delete')this.deleteSelection();
        if(action==='duplicate')this.duplicate();
      });
      this.mount.querySelector('[data-ui="shape"]').onchange=event=>{this.shape=event.target.value;};
      this.mount.querySelector('[data-ui="snap"]').onchange=event=>{this.snap=Number(event.target.value);};
      this.mount.querySelector('[data-ui="zoom"]').onchange=event=>{this.zoom=Number(event.target.value);this.render();};
      this.seekInput.oninput=event=>this.onSeek(Number(event.target.value));
      this.mount.querySelector('[data-ui="file"]').onchange=event=>this.importFile(event.target.files[0]);
      this.render();this.renderInspector();
    }

    // ---- geometry -------------------------------------------------------
    rounded(time){
      const n=this.snap?Math.round(time/this.snap)*this.snap:time;
      return Math.max(0,Math.min(this.project.duration,Math.round(n*1000)/1000));
    }
    // y is in the lane's 0..60 coordinate space (10 = max, 50 = min).
    yFor(track,value){
      const spec=T.TRACKS[track];
      return spec.values?50-spec.values.indexOf(value)/(spec.values.length-1)*40:50-(value-spec.min)/(spec.max-spec.min)*40;
    }
    valueFor(track,y){
      const spec=T.TRACKS[track],fraction=Math.max(0,Math.min(1,(50-y)/40));
      return spec.values?spec.values[Math.round(fraction*(spec.values.length-1))]:Math.round(spec.min+fraction*(spec.max-spec.min));
    }
    laneSvg(target){return target.closest('.daw-lane')?.querySelector('svg[data-track]')||null;}
    coords(svg,event){
      const rect=svg.getBoundingClientRect();
      return{time:this.rounded((event.clientX-rect.left)/Math.max(1,rect.width)*this.project.duration),
        y:Math.max(0,Math.min(60,(event.clientY-rect.top)/Math.max(1,rect.height)*60))};
    }
    labelValue(track,value){
      return names[value]||(T.TRACKS[track].values?(value?'再生':'停止'):Math.round(value)+(T.TRACKS[track].unit||''));
    }
    // Exact outline of the automation: steps are vertical, eased segments are sampled.
    pathFor(track,keys){
      const d=this.project.duration,x=time=>(time/d*1000).toFixed(2),y=value=>this.yFor(track,value).toFixed(2);
      let path=`M0,${y(keys[0].value)}`;
      keys.forEach((a,i)=>{
        const b=keys[i+1];
        path+=` L${x(a.time)},${y(a.value)}`;
        if(!b){path+=` L1000,${y(a.value)}`;return;}
        if(a.curve==='hold'){path+=` L${x(b.time)},${y(a.value)} L${x(b.time)},${y(b.value)}`;return;}
        const steps=a.curve==='linear'?1:24,ease=T.ease[a.curve];
        for(let s=1;s<=steps;s++){
          const f=s/steps;
          path+=` L${x(a.time+(b.time-a.time)*f)},${y(a.value+(b.value-a.value)*ease(f))}`;
        }
      });
      return path;
    }

    // ---- state ------------------------------------------------------------
    publish(project,commit=true){
      project=T.normalize(project);
      this.onChange(project);
      this.project=project;if(commit)this.history.commit(project);
      this.render();if(commit)this.renderInspector();this.updateButtons();
    }
    attempt(fn){try{fn();}catch(error){this.onNotice(error.message||'編集できませんでした。');}}
    locate(id){
      for(const [track,keys] of Object.entries(this.project.tracks)){
        const index=keys.findIndex(key=>key.id===id);
        if(index>=0)return{kind:'point',track,item:keys[index],prev:keys[index-1]||null,next:keys[index+1]||null};
      }
      const item=this.project.notes.find(note=>note.id===id);
      return item?{kind:'note',track:'note-'+item.side,item}:null;
    }
    select(id){this.selection=this.locate(id);this.render();this.renderInspector();}

    // ---- rendering --------------------------------------------------------
    render(){
      const p=this.project,d=p.duration,selectedId=this.selection?.item.id;
      this.canvas.style.width=this.zoom*100+'%';this.seekInput.max=d;
      const ruler=this.mount.querySelector('.daw-ruler');
      ruler.innerHTML=Array.from({length:9},(_,i)=>`<span style="left:${i/8*100}%">${clock(i*d/8).slice(0,-3)}</span>`).join('')+
        (p.loop?`<div class="daw-loop-region" style="left:${p.loopStart/d*100}%;width:${(p.loopEnd-p.loopStart)/d*100}%"><button data-loop="loopStart" aria-label="ループ開始位置" title="ループ開始位置"></button><button data-loop="loopEnd" aria-label="ループ終了位置" title="ループ終了位置"></button></div>`:'');
      const playhead='<line class="daw-playhead" x1="0" x2="0" y1="0" y2="60"></line>';
      const tracks=TRACK_ORDER.map(track=>{
        const spec=T.TRACKS[track],keys=p.tracks[track];
        let svgBody='',overlay='';
        if(spec.values){
          // Discrete tracks: blocks with names; each change is a bar at the block's start.
          const spans=keys.map((key,i)=>({key,end:keys[i+1]?.time??d}));
          svgBody=spans.map(({key,end})=>`<rect class="daw-block ${key.value===0?'off':''}" x="${key.time/d*1000}" y="4" width="${Math.max(0,(end-key.time)/d*1000)}" height="52"></rect>`).join('');
          overlay=spans.map(({key,end})=>`<span class="daw-block-name" style="left:${key.time/d*100}%;width:${(end-key.time)/d*100}%">${esc(this.labelValue(track,key.value))}</span>`).join('')+
            keys.map(key=>this.pointHtml(track,key,'daw-switch',`left:${key.time/d*100}%`,selectedId)).join('');
        }else{
          svgBody=`<path d="${this.pathFor(track,keys)}"></path>`;
          overlay=keys.map(key=>this.pointHtml(track,key,'daw-point',`left:${key.time/d*100}%;top:${this.yFor(track,key.value)/60*100}%`,selectedId)).join('');
        }
        return `<div class="daw-track-row" data-row="${track}"><div class="daw-track-label"><span>${spec.label}</span><output data-live="${track}"></output></div><div class="daw-lane"><svg viewBox="0 0 1000 60" preserveAspectRatio="none" data-track="${track}" aria-label="${spec.label}の編集">${svgBody}${playhead}</svg><div class="daw-overlay">${overlay}</div></div></div>`;
      });
      const notes=['left','right'].map(side=>{
        const list=p.notes.filter(note=>note.side===side),label=side==='left'?'左':'右';
        const bars=list.map(note=>`<g data-item="${esc(note.id)}" data-track="note-${side}" role="button" tabindex="0" aria-label="${label}の打球 ${clock(note.time)}" class="daw-note ${selectedId===note.id?'selected':''}"><rect x="${note.time/d*1000-4}" y="${50-note.strength*.35}" width="8" height="${10+note.strength*.35}"></rect><rect class="daw-hit" x="${note.time/d*1000-10}" y="0" width="20" height="60"></rect></g>`).join('');
        return `<div class="daw-track-row daw-note-row ${list.length?'':'is-empty'}"><div class="daw-track-label" title="連続ラリーとは別に、その時刻に${label}だけ1回、打球音と光を出します。ダブルクリックか右クリックで追加。"><span>単発打 ${label}</span><small>右クリックで追加</small></div><div class="daw-lane"><svg viewBox="0 0 1000 60" preserveAspectRatio="none" data-track="note-${side}" aria-label="${label}の打球を配置">${bars}${playhead}</svg></div></div>`;
      });
      this.rows.innerHTML=tracks.join('')+notes.join('');
      this.updateButtons();this.updatePosition(this.getState());
    }
    pointHtml(track,key,className,style,selectedId){
      const spec=T.TRACKS[track];
      return `<span data-item="${esc(key.id)}" data-track="${track}" role="button" tabindex="0" aria-label="${esc(spec.label+' '+clock(key.time)+' '+this.labelValue(track,key.value))}" class="${className} ${selectedId===key.id?'selected':''}" style="${style}"></span>`;
    }
    renderInspector(){
      if(this.selection)this.selection=this.locate(this.selection.item.id);
      const selected=this.selection;
      if(!selected){
        this.inspector.innerHTML=`<h3>プロジェクト</h3><label>名前<input data-project="name" value="${esc(this.project.name)}" maxlength="80"></label><label>全体を伸縮（秒）<input data-project="duration" type="number" min="1" max="3600" step="0.1" value="${this.project.duration}"></label><label class="daw-check"><input data-project="loop" type="checkbox" ${this.project.loop?'checked':''}>ループ再生</label><div class="daw-inspector-grid"><label>開始（秒）<input data-project="loopStart" type="number" min="0" max="${this.project.duration}" step="0.1" value="${this.project.loopStart}"></label><label>終了（秒）<input data-project="loopEnd" type="number" min="0" max="${this.project.duration}" step="0.1" value="${this.project.loopEnd}"></label></div>`;
        return;
      }
      const item=selected.item,spec=T.TRACKS[selected.track];
      let fields;
      if(selected.kind==='note'){
        fields=`<label>左右<select data-item-field="side"><option value="left" ${item.side==='left'?'selected':''}>左</option><option value="right" ${item.side==='right'?'selected':''}>右</option></select></label><label>強さ（％）<input data-item-field="strength" type="number" min="0" max="100" value="${item.strength}"></label>`;
      }else if(spec.values){
        fields=`<label>値<select data-item-field="value">${spec.values.map(v=>`<option value="${v}" ${item.value===v?'selected':''}>${esc(this.labelValue(selected.track,v))}</option>`).join('')}</select></label>`;
      }else{
        // A segment's shape is stored on its first point; show it from both ends.
        fields=`<label>${spec.label}（${spec.unit}）<input data-item-field="value" type="number" min="${spec.min}" max="${spec.max}" step="1" value="${item.value}"></label>`+
          `<label>この点への入り方<select data-item-field="incoming" ${selected.prev?'':'disabled'}>${curveOptions(selected.prev?.curve)}</select></label>`+
          `<label>次の点への変化<select data-item-field="curve" ${selected.next?'':'disabled'}>${curveOptions(item.curve)}</select></label>`;
      }
      const lastPoint=selected.kind==='point'&&this.project.tracks[selected.track].length===1;
      this.inspector.innerHTML=`<div class="daw-inspector-heading"><h3>${selected.kind==='note'?'一打':spec.label}</h3><span><button data-action="duplicate">複製</button><button data-action="delete" ${lastPoint?'disabled title="トラックの最後の1点は削除できません"':''}>削除</button></span></div><label>時刻（秒）<input data-item-field="time" type="number" min="0" max="${this.project.duration}" step="0.01" value="${item.time}"></label>${fields}`;
    }

    // ---- editing ----------------------------------------------------------
    input(event,finish){
      const field=event.target.dataset.itemField,projectField=event.target.dataset.project;
      if(!field&&!projectField)return;
      if(projectField==='duration'&&!finish)return;
      if(event.target.type==='number'&&(!event.target.value||!event.target.validity.valid))return;
      this.attempt(()=>{
        let next;
        if(projectField){
          const raw=T.copy(this.project),value=event.target.type==='checkbox'?event.target.checked:projectField==='name'?event.target.value:Number(event.target.value);
          if(projectField==='duration'){
            const scale=value/raw.duration;raw.loopStart*=scale;raw.loopEnd*=scale;
            Object.values(raw.tracks).forEach(keys=>keys.forEach(key=>{key.time*=scale;}));raw.notes.forEach(note=>{note.time*=scale;});
          }
          raw[projectField]=value;next=T.normalize(raw);
        }else if(this.selection){
          const selected=this.locate(this.selection.item.id);
          if(field==='incoming'){
            if(!selected.prev)return;
            next=T.setCurve(this.project,selected.track,selected.prev.id,event.target.value);
          }else{
            const item={...selected.item};
            item[field]=field==='curve'||field==='side'?event.target.value
              :field==='value'&&T.TRACKS[selected.track]?.values?.includes(event.target.value)?event.target.value:Number(event.target.value);
            next=selected.kind==='note'?T.editNote(this.project,item):T.editPoint(this.project,selected.track,item);
          }
        }
        if(!next)return;
        this.editing=!finish;this.publish(next,finish);
        if(projectField&&!finish)this.inspector.querySelectorAll('[data-project]').forEach(input=>{
          if(input===event.target||input.type==='checkbox')return;
          input.value=this.project[input.dataset.project];
        });
      });
    }
    // position is anything with clientX/clientY; options.shape / options.value override the defaults.
    addAt(svg,position,options={}){
      this.attempt(()=>{
        const track=svg.dataset.track,{time,y}=this.coords(svg,position);
        const shape=options.shape??this.shape,value=options.value??(track.startsWith('note-')?null:this.valueFor(track,y));
        let next;
        if(track.startsWith('note-')){
          next=T.editNote(this.project,{time,side:track.slice(5),strength:100});
        }else if(T.TRACKS[track].values){
          next=T.editPoint(this.project,track,{time,value,curve:'hold'});
        }else{
          // The new point continues the segment it splits; the chosen shape leads into it.
          const prev=[...this.project.tracks[track]].reverse().find(key=>key.time<time);
          next=T.editPoint(this.project,track,{time,value,curve:prev?.curve||'linear'});
          if(prev&&shape!=='keep')next=T.setCurve(next,track,prev.id,shape);
        }
        this.publish(next);
        const list=track.startsWith('note-')?next.notes:next.tracks[track];
        this.select(list.find(item=>Math.abs(item.time-time)<.001&&(track.startsWith('note-')?item.side===track.slice(5):true))?.id);
      });
    }
    click(event){
      const menuItem=event.target.closest('[data-menu]');
      if(menuItem){this.runMenu(menuItem.dataset.menu,menuItem.dataset.arg);return;}
      if(this.suppressClick){this.suppressClick=false;return;}
      const action=event.target.closest('[data-action]')?.dataset.action;
      const tool=event.target.closest('[data-tool]')?.dataset.tool;
      if(tool){this.tool=tool;this.updateButtons();return;}
      if(action){this.action(action);return;}
      if(event.target.closest('[data-loop]'))return;
      const item=event.target.closest('[data-item]');if(item){this.select(item.dataset.item);return;}
      const svg=this.laneSvg(event.target);
      if(svg){if(this.tool==='add')this.addAt(svg,event);else this.onSeek(this.coords(svg,event).time);return;}
      const ruler=event.target.closest('[data-seek]');
      if(ruler){const r=ruler.getBoundingClientRect();this.onSeek(this.rounded((event.clientX-r.left)/r.width*this.project.duration));}
    }
    pointerDown(event){
      if(event.button!==0)return;
      const target=event.target.closest('[data-item],[data-loop]');if(!target)return;
      event.preventDefault();
      const item=target.dataset.item?this.locate(target.dataset.item):null;
      if(item)this.selection=item;
      this.drag={before:this.project,item,loop:target.dataset.loop,pointer:event.pointerId,moved:false};
      this.mount.setPointerCapture(event.pointerId);this.renderInspector();
    }
    pointerMove(event){
      if(!this.drag||event.pointerId!==this.drag.pointer)return;
      this.attempt(()=>{
        const d=this.drag;let next;
        if(d.loop){
          const r=this.mount.querySelector('.daw-ruler').getBoundingClientRect(),raw=T.copy(d.before);
          raw[d.loop]=this.rounded((event.clientX-r.left)/r.width*raw.duration);next=T.normalize(raw);
        }else{
          // Render replaces the rows; use the current row's geometry during capture.
          const svg=[...this.rows.querySelectorAll('svg')].find(el=>el.dataset.track===d.item.track);
          const {time,y}=this.coords(svg,event),item={...d.item.item,time};
          if(d.item.kind==='note'){item.strength=Math.max(0,Math.min(100,Math.round((50-y)/.35)));next=T.editNote(d.before,item);}
          else{item.value=this.valueFor(d.item.track,y);next=T.editPoint(d.before,d.item.track,item);}
        }
        d.moved=true;this.publish(next,false);
      });
    }
    // A drag usually ends on a re-rendered node, so no click may follow; clear the guard after this event.
    endDrag(){
      if(!this.drag)return;
      if(this.drag.moved){this.suppressClick=true;setTimeout(()=>{this.suppressClick=false;});}
      this.drag=null;this.history.commit(this.project);this.render();this.renderInspector();this.updateButtons();
    }
    cancelDrag(){if(!this.drag)return;const before=this.drag.before;this.drag=null;this.publish(before,false);this.renderInspector();}
    deleteSelection(){
      if(this.selection)this.attempt(()=>{const next=T.remove(this.project,this.selection.item.id);this.selection=null;this.publish(next);});
    }
    duplicate(){
      if(!this.selection)return;
      this.attempt(()=>{
        const s=this.locate(this.selection.item.id),item={...s.item,id:undefined,time:this.rounded(s.item.time+(this.snap||.1))};
        this.publish(s.kind==='note'?T.editNote(this.project,item):T.editPoint(this.project,s.track,item));
      });
    }
    key(event){
      if(event.key==='Escape'&&!this.menu.hidden){event.preventDefault();this.closeMenu();return;}
      if(event.key==='Escape'&&this.drag){event.preventDefault();this.cancelDrag();return;}
      if(event.target.closest('input,select,textarea'))return;
      const ctrl=event.ctrlKey||event.metaKey,k=event.key.toLowerCase();
      if(ctrl&&k==='z'){event.preventDefault();this.action(event.shiftKey?'redo':'undo');}
      else if(ctrl&&k==='y'){event.preventDefault();this.action('redo');}
      else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.deleteSelection();}
      else if(event.key===' '&&!event.target.closest('button')){event.preventDefault();this.onTransport();}
      else if(event.key==='Enter'&&event.target.closest('[data-item]')){event.preventDefault();this.select(event.target.closest('[data-item]').dataset.item);}
    }
    action(action){this.attempt(()=>{
      if(action==='undo'||action==='redo'){
        if(this.history[action]()){this.project=this.history.present;this.selection=null;this.onChange(this.project);this.render();this.renderInspector();}
      }else if(action==='project'){this.selection=null;this.render();this.renderInspector();}
      else if(action==='rewind')this.onSeek(0);
      else if(action==='export'){
        const url=URL.createObjectURL(new Blob([JSON.stringify(this.project,null,2)],{type:'application/json'})),a=document.createElement('a');
        a.href=url;a.download=(this.project.name.replace(/[^\p{L}\p{N}_ -]/gu,'')||'ping-pong')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }else if(action==='import')this.mount.querySelector('[data-ui="file"]').click();
      else if(action.startsWith('composition:')){
        const piece=(root.PingCompositions||[]).find(c=>c.id===action.slice(12));
        if(!piece)return;
        this.onTransport('stop');this.selection=null;
        this.publish(T.normalize(T.copy(piece.project)));
        this.mount.querySelector('.daw-file-menu').open=false;
        this.onNotice(`「${piece.project.name}」を読み込みました。残すときは「保存」。`);
      }
      else if(action==='new'||action==='preset'){
        this.onTransport('stop');const config=root.PingPerformanceModes.DEFAULT_AUTO;
        let next=T.preset(config,root.PingPerformanceModes.AUTO_FRAMES);
        if(action==='new'){
          const raw=T.copy(next);raw.name='Untitled';raw.tracks.rally=[{time:0,value:0}];
          for(const name of ['phase','offset','interval'])raw.tracks[name]=[{time:0,value:T.TRACKS[name].initial}];
          next=T.normalize(raw);
        }
        this.selection=null;this.publish(next);
      }
    });}
    async importFile(file){
      if(!file)return;
      try{
        if(file.size>1024*1024)throw Error('1MB以下のJSONを選んでください。');
        const project=T.normalize(JSON.parse(await file.text()));
        this.onTransport('stop');this.selection=null;this.publish(project);this.onNotice('プロジェクトを開きました。');
      }catch(error){this.onNotice(error.message||'JSONを開けませんでした。');}
      this.mount.querySelector('[data-ui="file"]').value='';
    }
    // ---- right-click menu -------------------------------------------------
    openMenu(event){
      const item=event.target.closest('[data-item]'),svg=item?null:this.laneSvg(event.target);
      if(!item&&!svg)return;
      event.preventDefault();
      // Keyboard menus (Shift+F10) report 0,0; use the focused element instead.
      const box=event.target.getBoundingClientRect();
      const x=event.clientX||box.left+box.width/2,y=event.clientY||box.top+box.height/2;
      const entry=(menu,label,arg='',checked=false)=>`<button role="menuitem" data-menu="${menu}" data-arg="${esc(arg)}" ${checked?'aria-checked="true"':''}>${esc(label)}</button>`;
      let html='';
      if(item){
        this.select(item.dataset.item);
        const s=this.selection,spec=T.TRACKS[s.track];
        this.menuTarget={id:s.item.id};
        if(s.kind==='point'&&spec.values){
          html=`<p>${esc(spec.label)}</p>`+spec.values.map(v=>entry('value',this.labelValue(s.track,v),v,s.item.value===v)).join('');
        }else if(s.kind==='point'&&s.prev){
          html='<p>この点への入り方</p>'+Object.entries(CURVE_LABELS).map(([curve,label])=>entry('incoming',label,curve,s.prev.curve===curve)).join('');
        }
        const deletable=!(s.kind==='point'&&this.project.tracks[s.track].length===1);
        html+=(html?'<hr>':'')+entry('duplicate','複製')+(deletable?entry('delete','削除'):'');
      }else{
        const track=svg.dataset.track;
        this.menuTarget={svg,clientX:x,clientY:y};
        if(track.startsWith('note-'))html=entry('add',`単発打（${track==='note-left'?'左':'右'}）をここに追加`);
        else if(T.TRACKS[track].values){
          // Right-click inside a block acts on that block (its starting switch), not only on the boundary bar.
          const keys=this.project.tracks[track],time=this.coords(svg,{clientX:x,clientY:y}).time;
          const index=keys.reduce((found,key,i)=>key.time<=time?i:found,0),block=keys[index];
          const end=keys[index+1]?.time??this.project.duration;
          this.menuTarget.id=block.id;
          html=`<p>この区間 ${clock(block.time).slice(0,-3)}〜${clock(end).slice(0,-3)}</p>`+
            T.TRACKS[track].values.map(v=>entry('value',this.labelValue(track,v),v,block.value===v)).join('')+
            (keys.length>1?entry('delete',index?'この区間を削除（前とつなげる）':'この区間を削除（次を0秒から）'):'')+
            '<hr><p>ここで切り替えを追加</p>'+T.TRACKS[track].values.map(v=>entry('add-value',this.labelValue(track,v),v)).join('');
        }
        else html='<p>ここに点を追加（入り方）</p>'+Object.entries(CURVE_LABELS).map(([curve,label])=>entry('add',label,curve)).join('');
      }
      this.menu.innerHTML=html;this.menu.hidden=false;
      const w=this.menu.offsetWidth,h=this.menu.offsetHeight;
      this.menu.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';
      this.menu.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';
      this.menu.querySelector('button')?.focus();
    }
    closeMenu(){if(this.menu&&!this.menu.hidden){this.menu.hidden=true;this.menuTarget=null;}}
    runMenu(command,arg){
      const target=this.menuTarget;this.closeMenu();
      if(!target)return;
      if(command==='add')this.addAt(target.svg,target,{shape:arg||undefined});
      else if(command==='add-value'){
        const track=target.svg.dataset.track;
        this.addAt(target.svg,target,{value:T.TRACKS[track].values.find(v=>String(v)===arg)});
      }else if(command==='delete'){this.select(target.id);this.deleteSelection();}
      else if(command==='duplicate'){this.select(target.id);this.duplicate();}
      else this.attempt(()=>{
        const s=this.locate(target.id);if(!s)return;
        if(command==='incoming'&&s.prev)this.publish(T.setCurve(this.project,s.track,s.prev.id,arg));
        if(command==='value')this.publish(T.editPoint(this.project,s.track,{...s.item,value:T.TRACKS[s.track].values.find(v=>String(v)===arg)}));
      });
    }
    updateButtons(){
      this.mount.querySelector('[data-action="undo"]').disabled=!this.history.past.length;
      this.mount.querySelector('[data-action="redo"]').disabled=!this.history.future.length;
      this.mount.querySelectorAll('[data-tool]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.tool===this.tool)));
    }
    updatePosition(state){
      const raw=state.autoElapsed||0,p=this.project,time=T.position(p,raw),profile=T.evaluate(p,raw);
      const shown=clock(time)+' / '+clock(p.duration);
      if(this.clock&&this.clock.textContent!==shown)this.clock.textContent=shown;
      if(document.activeElement!==this.seekInput)this.seekInput.value=time;
      this.seekInput.setAttribute('aria-valuetext',clock(time));
      this.rows.querySelectorAll('.daw-playhead').forEach(line=>{line.setAttribute('x1',time/p.duration*1000);line.setAttribute('x2',time/p.duration*1000);});
      this.rows.querySelectorAll('[data-live]').forEach(output=>{
        const value=profile[output.dataset.live],next=this.labelValue(output.dataset.live,value);
        if(output.textContent!==next)output.textContent=next;
      });
    }
  }
  root.PingTimelineEditor=TimelineEditor;
})(window);
