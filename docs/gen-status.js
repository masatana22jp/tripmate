// 旅行案の生成で「どの方式が、どの段階か」を表示するための状態管理。
// 状態遷移は画面に依存しない。画面は bind() で後から接続する。
// 入力本文・旅程は保持せず、外部へも送らない（計測値は経過時間のみ）。
const GenStatus=(()=>{
 const STAGES={check:'利用可否を確認中',prepare:'モデルの取得・準備中',generate:'旅程を生成中'};
 const ORDER=['check','prepare','generate'];
 const METHODS={native:'Chrome内蔵AI（Gemini Nano）',gpu:'端末用AI（Qwen・WebGPU）'};
 let view=()=>{},timingView=()=>{},clock=()=>performance.now(),cur=null,last=null;
 // 進捗率は取得できた値だけ使う。不明なら null のまま（バーも％も出さない）。
 const ratioOf=v=>typeof v==='number'&&Number.isFinite(v)?Math.min(1,Math.max(0,v)):null;
 const emit=()=>view(cur&&{method:cur.method,stage:cur.stage,label:STAGES[cur.stage],detail:cur.detail,ratio:cur.ratio,cancellable:cur.stage!=='check'});
 // 開始。method が未定なら null（確認中）。
 function begin(method,stage='check'){cur={method,stage,detail:'',ratio:null,t0:clock(),readyAt:null};last=null;timingView(null);emit()}
 // 方式・段階を更新する。実行中なら開始時刻を引き継ぎ、なければ新規に開始する。
 function use(method,stage){if(!cur)return begin(method,stage);cur.method=method;cur.stage=stage;cur.detail='';cur.ratio=null;cur.readyAt=null;emit()}
 // 取得・準備中の補足と進捗率。生成中は進捗率を出さない。
 function progress(detail,ratio){if(!cur)return;cur.detail=detail||'';cur.ratio=cur.stage==='prepare'?ratioOf(ratio):null;emit()}
 // モデルの準備完了＝生成の開始。ここまでを「準備」として計測する。
 function ready(){if(!cur)return;cur.readyAt=clock();cur.stage='generate';cur.detail='';cur.ratio=null;emit()}
 // 生成完了。開始〜準備完了と、準備完了〜生成完了を別々に返す（ミリ秒）。
 function finish(){
  if(!cur||cur.readyAt===null)return null;
  const now=clock();
  last={method:cur.method,readyMs:Math.round(cur.readyAt-cur.t0),generateMs:Math.round(now-cur.readyAt),totalMs:Math.round(now-cur.t0)};
  timingView(last);return last;
 }
 // 表示を消す。成功・失敗・中断・非対応のどの終わり方でも必ず呼ぶ。
 function end(){cur=null;emit()}
 function bind(panel,timingEl,showTiming){
  const q=s=>panel.querySelector(s),items=[...panel.querySelectorAll('#deviceStages li')];
  view=st=>{
   panel.hidden=!st;if(!st)return;
   // 方式が決まるまで（利用可否の確認中）は、AIが動いているように見える方式・段階表示を出さない。
   const known=!!METHODS[st.method];q('#deviceMethod').hidden=!known;q('#deviceStages').hidden=!known;
   q('#deviceMethod').textContent=known?'方式：'+METHODS[st.method]:'';
   const at=ORDER.indexOf(st.stage);
   items.forEach(li=>{const i=ORDER.indexOf(li.dataset.stage);li.className=i<at?'done':i===at?'now':'';if(i===at)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')});
   q('#deviceMessage').textContent=st.label+(st.detail?'　'+st.detail:'')+(st.ratio===null?'':'　'+Math.round(st.ratio*100)+'%');
   const bar=q('#deviceProgress');bar.hidden=st.ratio===null;if(st.ratio!==null)bar.value=st.ratio;
   q('#cancelDevice').hidden=!st.cancellable;
  };
  timingView=t=>{
   if(!showTiming||!timingEl)return;
   timingEl.hidden=!t;
   if(t)timingEl.textContent='計測（この端末・この1回、開発用）　'+METHODS[t.method]+'：開始〜モデル準備完了 '+(t.readyMs/1000).toFixed(1)+'秒／準備完了〜生成完了 '+(t.generateMs/1000).toFixed(1)+'秒／合計 '+(t.totalMs/1000).toFixed(1)+'秒';
  };
 }
 return {begin,use,progress,ready,finish,end,bind,STAGES,METHODS,get current(){return cur&&{...cur}},get last(){return last},setClock(fn){clock=fn},setViews(v,t){view=v||(()=>{});timingView=t||(()=>{})}};
})();
