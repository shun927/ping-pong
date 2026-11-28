(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports) module.exports=api;
  if(root) root.PingCompositions=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  // Ready-made automatic pieces, loadable from the timeline's ファイル menu.
  // Light levels stay at 0/100 with hold, so the pieces also play on firmware without dimming (no LEVEL).
  const k=(time,value,curve='hold')=>({time,value,curve});
  const hit=(time,side,strength)=>({time,side,strength});

  // 「ずれと残像」1分半。打ち始め→同期→光がずれる→左右反転→暗闇の音→音のない光→ランダム→余韻。
  // 卓球音は打球間隔を実際のラリーの速さに直して鳴らす（app.js realRallyMs）。
  const LENGTH=90;
  const piece={
    // 0:00 同期 / 0:38 左右反転 / 0:47 同期 / 0:58 ランダム / 1:14 同期へ戻る
    phase:[k(0,'SYNC'),k(38,'SPLIT'),k(47,'SYNC'),k(58,'CHAOS'),k(74,'SYNC')],
    // 0:00〜0:10 は単発打だけ。0:47〜0:52 の休符。1:22 でラリーが止まる
    rally:[k(0,0),k(10,1),k(47,0),k(52,1),k(82,0)],
    // 0:47〜0:52 は光を出さない（暗闇で音だけ）
    lights:[k(0,1),k(47,0),k(52,1)],
    // 光が少しずつ遅れ→一気に先回り→急に戻る。ランダムの中では前後に揺れる
    offset:[k(0,0),k(24,0,'linear'),k(32,120),k(32.01,-120,'fast'),k(38,0),
      k(58,0,'smooth'),k(62,80,'smooth'),k(66,-80,'smooth'),k(70,60,'smooth'),k(74,0)],
    // 打球の間隔：速まる→左右反転で速く→光だけの区間は中くらい→ランダムで加速→最後は球が止まるように間が開く
    interval:[k(0,1400),k(10,900,'smooth'),k(22,450),k(38,450,'fast'),k(41,300),
      k(52,600),k(58,400,'fast'),k(72,170),k(74,220,'slow'),k(82,1800)],
    // 左右反転の後半で片側ずつ消える（0/100だけ）
    left:[k(0,100),k(41,0),k(44,100)],
    right:[k(0,100),k(44,0),k(47,100)],
    // 0:52〜0:56 は音を出さず光だけ。終盤は音が弱まる
    volume:[k(0,100),k(52,0),k(56,100),k(74,100,'linear'),k(82,45)]
  };
  const notes=[
    // 打ち始め：間が詰まりながら強くなり、0:10でラリーへつながる
    hit(0.8,'left',55),hit(2.6,'right',60),hit(4.1,'left',66),hit(5.4,'right',72),hit(6.5,'left',78),
    hit(7.4,'right',84),hit(8.2,'left',90),hit(8.9,'right',96),hit(9.5,'left',100),
    // 0:47〜0:52 暗闇：音が遠ざかり、最後に一打で戻る
    hit(47.8,'left',70),hit(49.0,'right',50),hit(50.0,'left',35),hit(51.4,'right',90),
    // 1:14 ランダムから同期へ：左右同時の一打
    hit(74.0,'left',100),hit(74.0,'right',100),
    // ラリーが止まった後の余韻
    hit(83.4,'right',35),hit(85.6,'left',25),hit(88.0,'right',15)
  ];
  // Each pass through the loop plays with the table-tennis or the metal sound, chosen at random.
  const afterimage={version:1,name:'ずれと残像（1分半・卓球音／金属音ランダム）',duration:LENGTH,loop:true,loopStart:0,loopEnd:LENGTH,
    tracks:{...piece,sound:[k(0,'RANDOM')]},notes};

  const pieces=[{id:'afterimage',label:'作例：ずれと残像（1分半・卓球音／金属音ランダム）',project:afterimage}];
  // Earlier versions of a piece stay in saved settings and timeline drafts after an update.
  // The 3-minute one always played table tennis, then metal, then table tennis again from the top.
  const RETIRED={'ずれと残像（卓球音→金属音 各1分半）':'afterimage'};
  // Returns a fresh copy of the current version when the given project is a retired one, otherwise null.
  pieces.upgrade=project=>{
    const piece=pieces.find(c=>c.id===RETIRED[project?.name]);
    return piece?JSON.parse(JSON.stringify(piece.project)):null;
  };
  return Object.freeze(pieces);
});
