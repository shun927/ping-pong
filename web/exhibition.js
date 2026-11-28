(() => {
  function readiness(state, options) {
    if (options.preparing) return '音を準備しています。';
    if (state.calibrationActive) return 'テスト中です。接続・テストの「テスト終了」で演奏へ戻れます。';
    if (state.audioState !== 'running') return options.sessionMode==='preview' ? '「再生」で音を準備して試聴できます。' : '接続・テストで「音を準備」を押してください。';
    if (state.soundMode === 'PINGPONG' && state.sampleState !== 'ready') return '卓球の音素材を読み込めていません。再読み込みしてください。';
    if (!options.outputConfirmed) return '出力先と音量を確認してください（「再生」を押すと確認が出ます）。';
    if (options.sessionMode === 'exhibition' && !state.lightsReady) return '実物ライトが未接続です。照明を接続するか、出力先を「PCで試聴」に切り替えてください。';
    if (options.includeMute !== false && state.muted) return '消音中です。音量を確認して「消音解除」を押してください。';
    return '';
  }
  if (typeof module === 'object' && module.exports) { module.exports = {readiness}; return; }
  const app = window.PingApp;
  const key = 'ping-exhibition-v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch (_) {}
  const finite = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  app.setCalibration(finite(saved.calibrationMs, 0));
  app.setVolumeCap(finite(saved.volumeCap, 100));
  let managed = true;
  let selectedTab = 'perform', sessionMode = 'preview', preparing = false;
  app.setLightOutputEnabled(false);
  const launcher = document.createElement('button');
  launcher.id = 'openExhibitionBtn'; launcher.className = 'exhibition-launcher';
  launcher.textContent = 'システムへ（Esc）'; launcher.setAttribute('aria-controls', 'exhibitionDialog');
  const fullscreenButton = document.createElement('button');
  fullscreenButton.className = 'exhibition-launcher'; fullscreenButton.textContent = '全画面（F）';
  const artControls = document.createElement('div');
  artControls.className = 'art-controls'; artControls.append(launcher, fullscreenButton);
  const dialog = document.createElement('section');
  dialog.id = 'exhibitionDialog'; dialog.className = 'exhibition';
  dialog.hidden = true;
  dialog.setAttribute('aria-labelledby', 'exhibitionTitle');
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>';
  const ICONS = {
    stop:'<rect x="6" y="6" width="12" height="12"/>',
    play:'<path class="i-play" d="M8 5.5v13l10.5-6.5z"/><path class="i-pause" d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/>',
    mute:'<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="i-on" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="i-off" d="M15.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    rewind:'<path d="M6 5.5h2.2v13H6zM19 5.5v13L9.5 12z"/>'
  };
  const TABS = [['perform','演奏'],['details','音・光'],['connect','接続・テスト']];
  dialog.innerHTML = [
    '<header class="ex-bar">',
    '<h2 id="exhibitionTitle">ping-pong</h2>',
    '<div class="ex-transport" role="group" aria-label="再生">',
    '<button id="exStop" class="stop" title="停止して消音">' + icon(ICONS.stop) + '<span>停止</span></button>',
    '<button id="exStart" class="primary" data-state="play" title="再生／一時停止（Space）">' + icon(ICONS.play) + '<span id="exStartLabel">再生</span></button>',
    '<button id="exMute" title="消音／消音解除（M）">' + icon(ICONS.mute) + '<span id="exMuteLabel">消音</span></button>',
    '<button id="exRewind" class="icon-only" title="先頭へ（Home）" aria-label="先頭へ">' + icon(ICONS.rewind) + '</button>',
    '<output id="exClock" class="ex-clock" aria-label="再生位置">00:00.00</output>',
    '</div>',
    '<div class="ex-segment" role="group" aria-label="出力先" title="切り替えると停止・消音します"><button data-session="preview">PC試聴</button><button data-session="exhibition">実機</button></div>',
    '<div class="ex-segment" role="group" aria-label="操作モード" title="切り替えると停止・消音します"><button data-mode="author">作者</button><button data-mode="visitor">体験者</button><button data-mode="auto">自動</button></div>',
    '<select id="exSessionMode" hidden><option value="preview">PCで試聴</option><option value="exhibition">実機に出力</option></select>',
    '<select id="exOperatingMode" hidden><option value="author">作者</option><option value="visitor">体験者</option><option value="auto">自動</option></select>',
    '<div class="ex-bar-end"><button id="exSave" title="設定とタイムラインを保存（Ctrl+S）">保存</button><button id="closeExhibition">作品表示へ</button></div>',
    '</header>',
    '<div class="ex-body"><nav class="ex-tabs" role="tablist" aria-orientation="vertical" aria-label="画面">',
    TABS.map(([tab,label], i) => '<button role="tab" id="exTab' + tab + '" data-ex-tab="' + tab + '" title="' + label + '（' + (i + 1) + '）" aria-controls="exPane' + tab + '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '">' + label + '</button>').join(''),
    '</nav><main class="ex-main">',
    '<section id="exPaneconnect" role="tabpanel" aria-labelledby="exTabconnect" hidden>',
    '<h3 class="ex-sr-only">接続・テスト</h3><div class="ex-setup-grid"><section class="ex-card ex-connection-card"><div class="ex-card-heading"><h3>音</h3><button id="exAudioSettings">音量設定</button></div><div class="ex-button-row"><button id="exPrepare" class="primary">音を準備</button><button id="exConfirmOutput">出力先と音量を確認</button></div>',
    '<p class="ex-output-state" id="exOutputState"></p><input id="exOutputChecked" type="checkbox" hidden><p class="ex-safety">機器本体の音量を下げてから確認してください。</p></section>',
    '<section class="ex-card ex-connection-card"><div class="ex-card-heading"><h3>照明</h3></div><button id="exConnect">照明を接続</button><p class="ex-safety">中央S3をUSB接続し、ポートを選択。LEDには別途5V電源が必要です。接続済みの表示は、実点灯の確認ではありません。実機を使うときは上の出力先を「実機」に切り替えます。</p></section>',
    '<section class="ex-card ex-connection-card"><div class="ex-card-heading"><h3>コントローラー・診断</h3><button id="exLog">診断記録を保存</button></div><p class="ex-safety">DualSenseは接続後にボタンを押すと認識します。画面操作だけでも使用できます。</p><p class="ex-safety">十字キー左右：光の関係 ／ 上下：速さ。右スティック左右：時間差。△：同期に戻す。L1・R1：左右の一打。</p><p class="ex-safety">キーボード：Space 再生／一時停止、M 消音、Home 先頭へ、1〜3 画面切替、Ctrl+S 保存。作品表示では Esc でシステムへ、F で全画面、Space で再生／一時停止。</p><p class="ex-safety" id="exModeHelp"></p><p class="ex-safety" id="exLatencyHint"></p></section></div>',
    '<section class="ex-card ex-test-card"><div class="ex-card-heading"><h3>左右のテスト</h3><div class="ex-inline"><label for="exTestDuration">点灯時間</label><select id="exTestDuration"><option value="180">0.18秒</option><option value="1000" selected>1秒</option><option value="2000">2秒</option></select><button id="exCalibration" aria-pressed="false">テスト開始</button></div></div><div id="exTests"><div class="test-grid">',
    ['left','right'].map((side,i) => '<div class="test-side" role="group" aria-label="' + (i ? '右' : '左') + 'のテスト"><strong class="test-light" data-marker="' + side + '">' + (i ? '右' : '左') + '</strong>' + [['light','光だけ'],['sound','音だけ'],['paired','音と光'],['paddle','ラケット音']].map(([kind,label]) => '<button data-test-side="' + side + '" data-test-kind="' + kind + '" aria-label="' + (i ? '右' : '左') + '：' + label + '">' + label + '</button>').join('') + '</div>').join(''),
    '</div><div class="ex-test-bottom"><div class="ex-field"><label for="exCalibrationMs">光の同期補正</label><input id="exCalibrationMs" type="number" min="-20" max="100" step="1"><span>ms</span></div><p class="ex-safety">補正はマイナスで光を早め、プラスで遅らせます。演奏の時間差とは別に保存されます。テスト中は演奏を停止し、左右反転と演出の時間差を外します。ラケット音は卓球音選択時のみ。</p></div></div></section>',
    '<div class="ex-connect-end"><button id="exNext" class="primary">演奏へ</button></div></section>',
    '<section id="exPaneperform" role="tabpanel" aria-labelledby="exTabperform">',
    '<section class="ex-timeline-editor" id="exTimelineEditor" aria-label="自動演奏のタイムライン" hidden></section>',
    '<h3 class="ex-sr-only">演奏</h3><div class="ex-performance-workspace"><section class="ex-monitor" aria-label="演奏モニター" title="画面上の発音・点灯予定を表示します。実機の出力を測定する表示ではありません。"><div id="exMonitorLights"></div><dl class="ex-live-values"><div><dt>光の関係</dt><dd id="exCurrentPhase"></dd></div><div><dt>時間差</dt><dd id="exCurrentOffset"></dd></div><div><dt>打球の間隔</dt><dd id="exCurrentInterval"></dd></div><div><dt>音色</dt><dd id="exCurrentSound"></dd></div></dl><div id="exAutoTimeline" hidden><p id="exModeStatus"></p><progress id="exAutoProgress" max="1" value="0" aria-label="自動演奏の進行"></progress></div></section><div class="ex-control-column"><section class="ex-card" id="exManualControls"><div id="exLiveControls"></div><div id="exSpeed"></div></section>',
    '<section class="ex-card ex-auto-settings" id="exAutoSettings" hidden></section>',
    '<section class="ex-card" id="exSoundCard"><div class="ex-card-heading"><h3>音色</h3><button id="exSound">音を調整</button></div><div id="exPerformanceSound"></div><div class="ex-strikes" id="exStrikes"><h4>一打</h4><div class="ex-preview"><button data-ex-strike="left">左</button><button data-ex-strike="right">右</button></div></div></section></div></div></section>',
    '<section id="exPanedetails" role="tabpanel" aria-labelledby="exTabdetails" hidden>',
    '<h3 class="ex-sr-only">音・光</h3><div id="exVolumeLimit" class="ex-volume-limit"><div class="ex-field"><label for="exCap">音量の上限</label><input id="exCap" type="number" min="0" max="100" step="1"><span>％</span></div><p class="ex-safety">小さい値から確認。機器本体の音量は別に調整してください。</p></div>',
    '<div id="exEmbeddedSound" class="audio-settings ex-embedded"></div>',
    '</section></main></div>',
    '<footer class="ex-statusbar"><div class="ex-messages"><p id="exReadiness" role="status" aria-live="polite"></p><p id="exNotice" role="status" aria-live="polite"></p></div>',
    '<div class="ex-status" aria-label="機器の状態"><span data-dot="audio">音 <strong id="exAudio"></strong></span><span data-dot="lights">照明 <strong id="exLights"></strong></span><span data-dot="controller">コントローラー <strong id="exController"></strong></span><span id="exRun" class="ex-run-state"></span><span id="exElapsed" class="ex-elapsed"></span></div></footer>',
    '<div class="ex-confirm" id="exConfirm" role="dialog" aria-labelledby="exConfirmTitle" hidden><h3 id="exConfirmTitle">出力先と音量の確認</h3><p id="exConfirmText"></p><div class="ex-confirm-actions"><button id="exConfirmCancel">キャンセル</button><button id="exConfirmOk" class="primary">確認して再生</button></div></div>'
  ].join('');
  document.body.append(artControls, dialog);
  const el = id => document.getElementById(id);
  el('exAutoSettings').before(el('exTimelineEditor'));
  const sidebar=document.createElement('aside');sidebar.className='ex-side-column';
  const monitor=dialog.querySelector('.ex-monitor');monitor.before(sidebar);
  sidebar.append(monitor,el('exAutoSettings'));
  const controlColumn=dialog.querySelector('.ex-control-column');
  el('exStart').setAttribute('aria-describedby','exReadiness');
  // Segmented controls drive the hidden selects so the existing change handlers stay the single path.
  dialog.querySelectorAll('[data-session],[data-mode]').forEach(button => button.onclick = () => {
    const select = el(button.dataset.session ? 'exSessionMode' : 'exOperatingMode');
    const value = button.dataset.session || button.dataset.mode;
    if (select.value === value) return;
    select.value = value; select.dispatchEvent(new Event('change'));
  });
  const text = (id, value) => { if (el(id).textContent !== value) el(id).textContent = value; };
  let noticeTimer = null;
  const note = message => {
    text('exNotice', message);
    clearTimeout(noticeTimer);
    if (message) noticeTimer = setTimeout(() => text('exNotice', ''), 10000);
  };
  // A stop the operator did not ask for stays on screen until the next message.
  window.addEventListener('ping-autostop', event => { clearTimeout(noticeTimer); text('exNotice', event.detail); });
  const originalSound = el('soundSettingsDialog');
  const soundNodes = Array.from(originalSound.childNodes);
  const moveNodes = ['phaseControls','performanceControls'].map(id => ({node:el(id), parent:el(id).parentNode, next:el(id).nextSibling}));
  const soundChoice = el('audioPaneSound').querySelector('.setting-section');
  const soundChoiceHome = document.createComment('shared sound selector');
  soundChoice.before(soundChoiceHome);
  const speedControl = el('speedControl');
  const speedHome = document.createComment('shared interval control');
  speedControl.before(speedHome);
  const audioPanels = ['audioPaneSound','audioPaneTuning','audioPaneVolume'].map(el);
  const ledPair = document.querySelector('.performance-stage .led-container');
  const ledHome = document.createComment('shared performance monitor');
  ledPair.before(ledHome);
  let embedded = false, runningSince = null, lastState = '', wasRunning = false, timelineFrame=null, timelinePlaying=false;
  const history = [];
  function record(event, details) {
    history.push({time:new Date().toISOString(),event,details});
    if (history.length > 300) history.shift();
  }
  function attachControls() {
    if (embedded) return;
    if (originalSound.open) originalSound.close();
    soundNodes.forEach(node => el('exEmbeddedSound').append(node));
    moveNodes.forEach(({node}) => el('exLiveControls').append(node));
    el('exSpeed').append(speedControl);
    el('outputControl').append(el('exVolumeLimit'));
    el('exMonitorLights').append(ledPair);
    for (const id of ['soundLeft','soundRight']) el(id).textContent='音';
    audioPanels.forEach(panel => {panel.hidden=false;});
    embedded = true;
  }
  function detachControls() {
    if (!embedded) return;
    soundChoiceHome.after(soundChoice);
    speedHome.after(speedControl);
    el('exPanedetails').prepend(el('exVolumeLimit'));
    ledHome.after(ledPair);
    for (const id of ['soundLeft','soundRight']) el(id).textContent='◼';
    const selectedAudioTab = originalSound.querySelector('[data-audio-tab][aria-selected="true"]') ||
      el('exEmbeddedSound').querySelector('[data-audio-tab][aria-selected="true"]');
    audioPanels.forEach(panel => {panel.hidden = panel.getAttribute('aria-labelledby') !== selectedAudioTab?.id;});
    soundNodes.forEach(node => originalSound.append(node));
    // Insert in reverse order to preserve original adjacent sibling references.
    moveNodes.slice().reverse().forEach(({node,parent,next}) => parent.insertBefore(node,next));
    embedded = false;
  }
  function reason(state, includeMute = true, confirmed = el('exOutputChecked').checked) {
    if(sessionMode==='exhibition' && state.lightsReady && !state.lightingTiming.supportsPwm &&
      (Object.values(state.lightLevels).some(v=>v>0&&v<100) || (state.operatingMode==='auto' && state.autoConfig.project && window.PingTimeline.needsPwm(state.autoConfig.project))))
      return '実物の調光には更新したマイコン用コードの書き込みが必要です。PCで試聴はそのまま使えます。';
    return readiness(state,{preparing,outputConfirmed:confirmed,sessionMode,includeMute});
  }
  app.setPerformanceGuard(command => {
    if (!managed) return true;
    const message = reason(app.getState());
    if (message) { note(message); return false; }
    return true;
  });
  function selectTab(tab, focus = false) {
    if (tab === 'details' && app.getState().operatingMode === 'visitor') tab = 'perform';
    if (selectedTab !== tab) note('');
    selectedTab = tab;
    if (embedded) {
      if (tab === 'perform') el('exPerformanceSound').append(soundChoice);
      else soundChoiceHome.after(soundChoice);
    }
    for (const name of ['connect','perform','details']) {
      const selected = name === tab;
      el('exPane' + name).hidden = !selected;
      el('exTab' + name).setAttribute('aria-selected',String(selected));
      el('exTab' + name).tabIndex = selected ? 0 : -1;
    }
    dialog.querySelector('.ex-main').scrollTop = 0;
    if (focus) el('exTab' + tab).focus();
    refresh();
  }
  for (const [tab] of TABS) {
    el('exTab' + tab).onclick = () => selectTab(tab);
    el('exTab' + tab).onkeydown = event => {
      const names = TABS.map(([name]) => name).filter(name => !el('exTab'+name).disabled);
      const i = names.indexOf(tab);
      let next = i;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (i+1)%names.length;
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (i+names.length-1)%names.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = names.length-1;
      else return;
      event.preventDefault(); selectTab(names[next],true);
    };
  }
  for (const side of ['left','right']) {
    const marker = dialog.querySelector('[data-marker="' + side + '"]');
    const stage = el(side === 'left' ? 'ledLeft' : 'ledRight');
    new MutationObserver(() => marker.classList.toggle('on',stage.classList.contains('on')))
      .observe(stage,{attributes:true,attributeFilter:['class']});
  }
  const initialConfig=app.getState().autoConfig;
  const initialProject=initialConfig.project || window.PingTimeline.preset(initialConfig,window.PingPerformanceModes.AUTO_FRAMES);
  // Timeline edits are kept as a draft until "設定を保存", so a reload or crash does not lose them.
  const draftKey='ping-timeline-draft-v1';
  let savedProject=JSON.stringify(initialProject),startProject=initialProject;
  try {
    const draft=localStorage.getItem(draftKey);
    if(draft && draft!==savedProject) startProject=window.PingTimeline.normalize(JSON.parse(draft));
  } catch (_) { try { localStorage.removeItem(draftKey); } catch (_) {} }
  const upgraded=window.PingCompositions?.upgrade?.(startProject);
  if(upgraded) startProject=window.PingTimeline.normalize(upgraded);
  const timelineSaved=()=>JSON.stringify(app.getState().autoConfig.project)===savedProject;
  function trackDraft() {
    const saved=timelineSaved();
    markSaved(saved);
    try { if(saved) localStorage.removeItem(draftKey); else localStorage.setItem(draftKey,JSON.stringify(app.getState().autoConfig.project)); } catch (_) {}
  }
  app.configureAuto({...initialConfig,project:startProject});
  const editor=new window.PingTimelineEditor({
    mount:el('exTimelineEditor'),inspector:el('exAutoSettings'),project:startProject,clock:el('exClock'),
    getState:()=>app.getAutoPosition(),onNotice:note,
    onChange:project=>{app.configureAuto({...app.getState().autoConfig,project});trackDraft();},
    onSeek:seconds=>{if(app.seekAuto(seconds))refresh();},
    onTransport:command=>{if(command==='stop')el('exStop').click();else el('exStart').click();}
  });
  function markSaved(saved) {
    el('exSave').classList.toggle('is-dirty',!saved);
    el('exSave').title=saved?'設定とタイムラインを保存（Ctrl+S）':'未保存のタイムライン編集があります。保存（Ctrl+S）。保存前の編集はこのブラウザーに一時保存されます。';
  }
  markSaved(startProject===initialProject);
  if(upgraded){trackDraft();note('タイムラインの作例を最新版（1分半・卓球音／金属音ランダム）に置き換えました。残すときは「設定を保存」を押してください。');}
  else if(startProject!==initialProject) note('保存前のタイムライン編集を復元しました。残すときは「設定を保存」を押してください。');
  // No leave-page prompt: unsaved edits come back as a draft, and a prompt could block a relaunch on the day.
  document.addEventListener('keydown',event=>{
    if(dialog.hidden||!(event.ctrlKey||event.metaKey)||event.key.toLowerCase()!=='s')return;
    event.preventDefault();
    if(!el('exSave').disabled) el('exSave').click();
  });
  const levelBox=document.createElement('section');levelBox.className='ex-card ex-light-levels';
  levelBox.innerHTML='<h3>光量</h3>'+['left','right'].map((side,i)=>'<label>'+ (i?'右':'左')+'<input data-light-level="'+side+'" aria-label="'+(i?'右':'左')+'の基本光量" type="range" min="0" max="100" value="100"><output data-light-output="'+side+'">100%</output></label>').join('');
  el('audioPaneVolume').after(levelBox);
  levelBox.querySelectorAll('input').forEach(input=>input.oninput=()=>{
    app.setLightLevel(input.dataset.lightLevel,Number(input.value));refresh();
  });
  function updateTimeline(state) {
    timelinePlaying=state.operatingMode==='auto' && state.running && !state.muted && !dialog.hidden && selectedTab==='perform';
    if(!timelinePlaying && timelineFrame!==null){cancelAnimationFrame(timelineFrame);timelineFrame=null;}
    if(state.operatingMode!=='auto')return;
    editor.updatePosition(state);
    if(timelinePlaying && timelineFrame===null)timelineFrame=requestAnimationFrame(animateTimeline);
  }
  function animateTimeline(){
    timelineFrame=null;
    if(!timelinePlaying || dialog.hidden || selectedTab!=='perform')return;
    editor.updatePosition(app.getAutoPosition());
    timelineFrame=requestAnimationFrame(animateTimeline);
  }
  function refresh() {
    const state = app.getState();
    const author = state.operatingMode === 'author', automatic = state.operatingMode === 'auto';
    const canEdit = state.operatingMode !== 'visitor';
    if (state.running && !wasRunning) runningSince = performance.now();
    if (!state.running) runningSince = null;
    wasRunning = state.running;
    const controller = el('controllerStatus').textContent;
    const stamp = JSON.stringify({...state,autoElapsed:undefined,controller,sessionMode});
    if (stamp !== lastState) {record('状態変更',{...state,controller,sessionMode});lastState = stamp;}
    if (dialog.hidden) { const t=(state.running ? '▶ ' : '')+'ping-pong'; if (document.title!==t) document.title=t; return; }
    text('exAudio', state.audioState === 'running' ? (state.soundMode === 'PINGPONG' && state.sampleState !== 'ready' ? '素材を確認' : '準備済み') : '準備前');
    text('exLights',sessionMode==='preview'?'画面のみ':state.lightsReady?'接続済み':'未接続');
    text('exController',controller.includes('接続済み') ? '接続済み' : '画面で操作可');
    el('exController').title = controller;
    text('exRun',state.calibrationActive ? 'テスト中' : state.running ? '再生中' : '停止中');
    const title = (state.running ? '▶ ' : '') + 'ping-pong';
    if (document.title !== title) document.title = title;
    el('exOperatingMode').value = state.operatingMode;
    el('exSessionMode').value = sessionMode;
    dialog.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.mode===state.operatingMode)));
    dialog.querySelectorAll('[data-session]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.session===sessionMode)));
    const dot = (name, ok) => dialog.querySelector('[data-dot="' + name + '"]').dataset.ok = ok;
    dot('audio', state.audioState === 'running' ? (state.soundMode === 'PINGPONG' && state.sampleState !== 'ready' ? 'warn' : 'yes') : 'idle');
    dot('lights', sessionMode === 'preview' ? 'idle' : state.lightsReady ? 'yes' : 'no');
    dot('controller', controller.includes('接続済み') ? 'yes' : 'idle');
    text('exOutputState', el('exOutputChecked').checked ? '出力先と音量：確認済み' : '出力先と音量：未確認（再生時にも確認します）');
    if (!automatic) text('exClock', runningSince === null ? '--:--' : new Date(performance.now()-runningSince).toISOString().slice(14,19));
    el('exRewind').disabled = !automatic;
    text('exModeHelp',author ? '作者：手動演奏、音作り、校正。' : automatic ? '自動：光の関係・時間差・速さが変化します。自動演奏の範囲と音作りは変更できます。' : '体験者：光の関係・時間差・速さ・左右の発音。音作りと校正は作者が行います。');
    const current = automatic ? window.PingPerformanceModes.autoProfile(state.autoElapsed,state.autoConfig)
      : {phase:state.phase,offset:state.performanceOffsetMs,interval:state.soundInterval};
    text('exCurrentPhase',({SYNC:'同期',SPLIT:'左右反転',CHAOS:'ランダム'})[current.phase]);
    text('exCurrentOffset',current.offset===0 ? '0 ms' : (current.offset>0?'+':'')+Math.round(current.offset)+' ms');
    text('exCurrentInterval',Math.round(current.interval)+' ms');
    text('exCurrentSound',state.soundMode==='METAL'?'金属音':'卓球音');
    text('exModeStatus',automatic ? (state.running && state.muted?'一時停止 · ':'')+current.cycle+'周目 · '+current.stage : '');
    el('exAutoProgress').value=(current.position??0)/state.autoConfig.cycleSeconds;
    el('exManualControls').hidden=automatic;
    el('exStrikes').hidden=automatic;
    el('exAutoSettings').hidden=!automatic;
    el('exAutoTimeline').hidden=!automatic;
    el('exTimelineEditor').hidden=!automatic;
    dialog.querySelector('.ex-performance-workspace').classList.toggle('is-auto',automatic);
    dialog.classList.toggle('is-auto-mode',automatic);
    dialog.classList.toggle('is-running',state.running);
    const soundHome=automatic?sidebar:controlColumn;
    if(el('exSoundCard').parentNode!==soundHome)soundHome.append(el('exSoundCard'));
    updateTimeline(state);
    el('exTabdetails').disabled = !canEdit;
    el('exSound').disabled = !canEdit;
    el('exAudioSettings').disabled = !canEdit;
    el('exCap').disabled = !canEdit;
    el('exSave').disabled = !canEdit;
    el('resetSettingsBtn').disabled = !author;
    levelBox.querySelectorAll('input').forEach(input=>{const side=input.dataset.lightLevel;input.disabled=!canEdit;if(document.activeElement!==input)input.value=state.lightLevels[side];levelBox.querySelector('[data-light-output="'+side+'"]').textContent=state.lightLevels[side]+'%';});
    dialog.querySelectorAll('[data-sound]').forEach(button => {button.disabled = !canEdit;});
    text('exConnect',state.lightsReady ? '照明を切断' : '照明を接続');
    text('exCalibration',state.calibrationActive ? 'テスト終了' : state.muted ? '消音解除してテスト' : 'テスト開始');
    el('exCalibration').setAttribute('aria-pressed',String(state.calibrationActive));
    el('exCalibration').disabled = !author || (!state.calibrationActive && !!reason(state,false));
    el('exTestDuration').disabled = !author || !state.calibrationActive;
    el('exCalibrationMs').disabled = !author || !state.calibrationActive;
    const blocked = reason(state);
    // 再生 itself asks for the output check, prepares audio and lifts the mute; only other causes disable it.
    const hard = playBlock(state);
    el('exStart').disabled = !state.running && !!hard;
    el('exStart').dataset.state = state.running ? 'pause' : 'play';
    text('exStartLabel',preparing ? '準備中…' : state.running ? (automatic?'一時停止':'停止') : '再生');
    text('exMuteLabel',state.muted ? '消音中' : '消音');
    el('exMute').setAttribute('aria-pressed',String(state.muted));
    text('exReadiness',state.running ? '' : hard || (el('exOutputChecked').checked ? '' : '「再生」を押すと、出力先と音量を確認してから鳴らします。'));
    text('exElapsed',runningSince === null ? '' : Math.floor((performance.now()-runningSince)/60000)+'分');
    const performanceDisabled = automatic || !!blocked;
    for (const id of ['speedSlider','performanceOffset','resetSyncBtn']) el(id).disabled=performanceDisabled;
    el('speedControl').querySelectorAll('button').forEach(button=>{button.disabled=performanceDisabled;});
    el('phaseControls').querySelectorAll('button').forEach(button=>{button.disabled=performanceDisabled;});
    dialog.querySelectorAll('[data-ex-strike]').forEach(button => {button.disabled = automatic || !!blocked;});
    dialog.querySelectorAll('[data-test-kind]').forEach(button => {
      button.disabled = !author || !state.calibrationActive || state.muted || !el('exOutputChecked').checked || state.audioState !== 'running' ||
        (button.dataset.testKind === 'paddle' && state.soundMode !== 'PINGPONG') ||
        (sessionMode === 'exhibition' && ['light','paired'].includes(button.dataset.testKind) && !state.lightsReady);
    });
    text('exLatencyHint','単発の予約余裕：音のみ12ms、実物ライト接続時は基準35ms。光を早める設定では余裕を追加します。実測遅延ではありません。');
    el('exPrepare').disabled = preparing;
    text('exPrepare',preparing ? '準備中…' : state.audioState === 'running' ? '音を再準備' : '音を準備');
  }
  function open(tab = selectedTab) {
    managed = true;
    attachControls();
    el('exCap').value = app.getState().volumeCap;
    el('exCalibrationMs').value = app.getState().calibrationMs;
    dialog.hidden=false;
    document.body.classList.remove('operator-artwork');
    document.body.classList.add('operator-open');
    selectTab(tab);
    el('exStart').focus();
  }
  async function prepare() {
    preparing = true;refresh();
    try { await app.prepare(); note('音を準備しました。出力先と音量を確認してください。'); return true; }
    catch (error) {record('音の準備失敗',String(error));note('音を準備できませんでした。停止して再読み込みしてください。'); return false;}
    finally {preparing = false;refresh();}
  }
  launcher.onclick = () => open();
  // 作品表示: keep the screen clean; controls and cursor appear only while the mouse moves.
  let idleTimer = null;
  function wake() {
    if (!document.body.classList.contains('operator-artwork')) return;
    document.body.classList.add('art-awake');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => document.body.classList.remove('art-awake'), 2500);
  }
  document.addEventListener('pointermove', wake);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };
  fullscreenButton.onclick = toggleFullscreen;
  document.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement ? '全画面を解除（F）' : '全画面（F）';
  });
  function showArtwork() {
    if (app.getState().calibrationActive) app.setCalibrationMode(false);
    closeConfirm();
    detachControls(); dialog.hidden=true;
    document.body.classList.remove('operator-open');
    document.body.classList.add('operator-artwork');
    document.activeElement?.blur?.();
    wake();
  }
  el('closeExhibition').onclick = showArtwork;
  el('exPrepare').onclick = prepare;
  el('exOperatingMode').onchange = event => {
    app.setOperatingMode(event.target.value);
    record('操作モード変更',event.target.value);
    note('操作モードを変更して停止・消音しました。「再生」で始めます。');
    if (event.target.value==='auto' || (selectedTab==='details' && event.target.value==='visitor')) selectTab('perform');
    refresh();
  };
  el('exSessionMode').onchange = event => {
    app.handleInput({type:'stop'});app.handleInput({type:'mute',value:true});
    sessionMode = event.target.value;app.setLightOutputEnabled(sessionMode==='exhibition');
    el('exOutputChecked').checked = false;
    note('出力先を変更して停止・消音しました。次の再生で出力先と音量を確認します。');refresh();
  };
  // Reasons 再生 cannot resolve by itself (it handles the output check, audio preparation and mute).
  function playBlock(state) {
    if (preparing) return '音を準備しています。';
    const ready = state.audioState === 'running';
    return reason({...state,audioState:'running',sampleState:ready?state.sampleState:'ready'},false,true);
  }
  let confirmThen = null;
  function askOutput(then) {
    confirmThen = then;
    const cap = app.getState().volumeCap;
    text('exConfirmText', (sessionMode==='preview' ? '出力先：PC試聴（このPCのスピーカー・ヘッドホン）。' : '出力先：実機（オーディオインターフェースと照明）。') +
      '音量の上限：' + cap + '%。機器本体の音量を下げてから進めてください。');
    text('exConfirmOk', then === 'play' ? '確認して再生' : '確認した');
    el('exConfirm').hidden = false;
    el('exConfirmOk').focus();
  }
  function closeConfirm() { el('exConfirm').hidden = true; confirmThen = null; }
  el('exConfirmOk').onclick = () => {
    const then = confirmThen; closeConfirm();
    el('exOutputChecked').checked = true; record('出力先確認', sessionMode);
    if (then === 'play') play(true); else { note('出力先と音量を確認しました。'); refresh(); }
  };
  el('exConfirmCancel').onclick = () => { closeConfirm(); note('取り消しました。'); el('exStart').focus(); refresh(); };
  el('exConfirm').addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); el('exConfirmCancel').click(); } });
  el('exConfirmOutput').onclick = () => askOutput(null);
  // PC試聴: confirm once per output choice. 実機: confirm again whenever a muted output would be unmuted.
  async function play(confirmed = false) {
    if (!el('exOutputChecked').checked) { askOutput('play'); return; }
    if (app.getState().audioState !== 'running' && !await prepare()) return;
    const state = app.getState(), blocked = reason(state,false);
    if (blocked) { note(blocked); return; }
    if (state.muted && sessionMode === 'exhibition' && !confirmed) { askOutput('play'); return; }
    if (state.muted) app.handleInput({type:'mute',value:false});
    app.handleInput({type:'start'});
    note(sessionMode === 'preview' ? 'PCで試聴しています。' : '演奏を開始しました。'); refresh();
  }
  el('exRewind').onclick = () => { if (app.seekAuto(0)) refresh(); };
  el('exConnect').onclick = () => el('connectLightsBtn').click();
  el('exSound').onclick = () => selectTab('details');
  el('exAudioSettings').onclick = () => {
    selectTab('details',true);
    el('outputControl').scrollIntoView({block:'start'});
  };
  el('exCap').onchange = event => {
    app.setVolumeCap(event.target.value);event.target.value=app.getState().volumeCap;note('音量の上限を適用しました。保存すると次回も使います。');refresh();
  };
  el('exCap').oninput = event => {
    if (event.target.value === '' || !event.target.validity.valid) return;
    app.setVolumeCap(event.target.value);note('音量の上限を適用しました。保存すると次回も使います。');refresh();
  };
  el('exCalibrationMs').onchange = event => {
    app.setCalibration(event.target.value);event.target.value=app.getState().calibrationMs;note('実機の光の補正を適用しました。');refresh();
  };
  el('exCalibration').onclick = () => {
    const state=app.getState();
    if (!state.calibrationActive && reason(state,false)) {note(reason(state,false));return;}
    const entering=!state.calibrationActive;
    if (!app.setCalibrationMode(entering)) return;
    if (entering && state.muted) app.handleInput({type:'mute',value:false});
    note(entering ? 'テスト開始' : 'テスト終了');refresh();
  };
  dialog.querySelectorAll('[data-ex-strike]').forEach(button => {
    button.onclick=()=>{app.handleInput({type:'trigger',channelId:button.dataset.exStrike,source:'interface'});refresh();};
  });
  dialog.querySelectorAll('[data-test-side]').forEach(button => {
    button.onclick=async()=>{
      if (button.disabled) return;
      try {
        const duration=Number(el('exTestDuration').value);
        const accepted=await app.calibrate(button.dataset.testSide,button.dataset.testKind,duration);
        note(accepted ? (button.dataset.testSide==='left'?'左':'右')+'：'+button.textContent+'を送信（実出力は現物で確認）' : '消音・音色・素材の準備を確認してください。');
      } catch(error) {record('調整失敗',String(error));note('調整できませんでした。停止して接続を確認してください。');}
      refresh();
    };
  });
  el('exStart').onclick=()=>{
    const state=app.getState();
    if (state.running && state.operatingMode==='auto') {app.pauseAuto();note('一時停止しました。');}
    else if (state.running) {app.handleInput({type:'stop'});note('演奏を停止しました。');}
    else {play();return;}
    refresh();
  };
  el('exMute').onclick=()=>{app.handleInput({type:'mute',value:!app.getState().muted});note(app.getState().muted ? '消音しました。' : '消音を解除しました。');refresh();};
  el('exStop').onclick=()=>{app.handleInput({type:'stop'});app.handleInput({type:'mute',value:true});note('停止・消音しました。');refresh();};
  el('exNext').onclick=()=>selectTab('perform',true);
  el('exSave').onclick=()=>{
    try {
      const state=app.getState();
      localStorage.setItem(key,JSON.stringify({calibrationMs:state.calibrationMs,volumeCap:state.volumeCap}));
      localStorage.setItem('perceptual-shift-settings-v1',JSON.stringify(app.snapshot()));
      savedProject=JSON.stringify(state.autoConfig.project);trackDraft();
      note('音・自動演奏・実機の設定を保存しました。');
    } catch(_) {note('保存できませんでした。ブラウザーの保存設定を確認してください。');}
  };
  el('exLog').onclick=()=>{
    const blob=new Blob([JSON.stringify({application:'ping-pong',version:2,created:new Date().toISOString(),sessionMode,outputConfirmed:el('exOutputChecked').checked,state:app.getState(),history},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='ping-diagnostics-'+Date.now()+'.json';document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);note('診断記録を書き出しました。');
  };
  const typing = target => target.closest?.('input,select,textarea,[contenteditable="true"]');
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
    const key = event.key;
    if (document.body.classList.contains('operator-artwork')) {
      if (key === 'Escape') { event.preventDefault(); open(); }
      else if (key === 'f' || key === 'F') { event.preventDefault(); toggleFullscreen(); }
      else if (key === ' ') {
        event.preventDefault();
        // An unconfirmed output asks in the system screen, so the question is visible.
        if (!el('exOutputChecked').checked && !app.getState().running) open();
        el('exStart').click();
      }
      return;
    }
    if (dialog.hidden || !el('exConfirm').hidden || event.target.closest?.('.daw-menu')) return;
    if (key === ' ' && !event.target.closest?.('button,[role="button"],summary')) { event.preventDefault(); if (!el('exStart').disabled) el('exStart').click(); }
    else if (key === 'm' || key === 'M') { event.preventDefault(); el('exMute').click(); }
    else if (key === 'Home' && !el('exRewind').disabled) { event.preventDefault(); el('exRewind').click(); }
    else if (['1','2','3'].includes(key)) {
      const [tab] = TABS[Number(key) - 1];
      if (!el('exTab' + tab).disabled) { event.preventDefault(); selectTab(tab); }
    }
  });
  // 作品表示を長時間出すので、画面が消えたりスリープしたりしないようにする
  let wakeLock = null;
  async function keepAwake() {
    if (wakeLock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    catch (_) { /* not available (e.g. battery saver); Windows power settings still apply */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  keepAwake();
  // Only one window may drive the speakers and lights: a newly opened one takes over.
  const windows = 'BroadcastChannel' in window ? new BroadcastChannel('ping-pong-window') : null;
  if (windows) {
    windows.onmessage = async event => {
      if (event.data !== 'takeover') return;
      windows.close();
      await app.releaseOutputs();
      document.body.innerHTML = '<p class="ex-retired">別のウィンドウで ping-pong を開いたため、このウィンドウは停止しました。閉じてください。</p>';
      document.title = '停止 – ping-pong';
    };
    windows.postMessage('takeover');
  }
  setInterval(refresh,500);
  if (managed) open('perform');
})();
