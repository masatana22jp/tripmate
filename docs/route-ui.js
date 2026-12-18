function validateRoute(plan,dates){
 if(!Array.isArray(plan)||plan.length!==dates.length)throw Error('指定期間の全日を含むJSON配列を入力してください。');
 const allowed=['outbound','arrival','stay','transfer','return','home'];
 return plan.map((d,i)=>{
 if(!d||d.date!==dates[i]||typeof d.country!=='string'||!d.country.trim()||typeof d.place!=='string'||!d.place.trim()||/^(南米|南アメリカ|北米|ヨーロッパ|アジア|アフリカ|欧州|中南米)$/.test(d.place.trim())||!Array.isArray(d.activities)||!d.activities.length||!d.activities.every(x=>typeof x==='string'&&x.trim())||typeof d.night!=='boolean'||!allowed.includes(d.kind))throw Error(dates[i]+' の国・都市・予定・宿泊を確認してください。');
 return {date:d.date,country:d.country,place:d.place,activities:d.activities,night:d.night,kind:d.kind};
 });
}
let generation=null;
const PRESET_LABEL='モデルコース（登録済みコース・AI不使用）',FALLBACK_LABEL='モデルコース（端末内AIで作成できなかったため切替・AI不使用）';
async function generateRoute(){
 if(generation)throw Error('別の旅行案を作成中です。完了または中断してからお試しください。');
 const dates=TripStore.dates(s.a.start,s.a.end);
 let method=PRESET_LABEL;
 GenStatus.begin(null,'check');
 try{
  // A ready native model can run immediately, without downloading anything.
  if(await DevicePlanner.nativeStatus()==='available'){
   if(await runDevice('native',dates,false))return;
   method=FALLBACK_LABEL;
  }
 }finally{GenStatus.end()}
 // 既定コースは登録済みデータから作るだけで、AIは動かさない（AI用の表示は出さない）。
 const plan=RouteGuide.build(s.a,dates);
 s.plan=plan||[];s.generation=2;s.method=method;s.phase=plan?'review':'alternative';
}
async function runDevice(type,dates,interactive=true){
 if(generation)return false;
 const controller=new AbortController();generation=controller;
 GenStatus.use(type,'prepare');
 $('cancelDevice').onclick=()=>controller.abort();
 const timer=setTimeout(()=>controller.abort(new Error('準備または生成がタイムアウトしました。')),20*60*1000);
 const controls=[$('guided'),$('tripPaste')],locked=controls.map(el=>el.inert);controls.forEach(el=>el.inert=true);
 let engine;
 try{
  engine=await DevicePlanner[type](controller.signal,GenStatus.progress);controller.signal.throwIfAborted();
  GenStatus.ready();
  const plan=await DevicePlanner.build(s.a,dates,engine.ask,GenStatus.progress,controller.signal);controller.signal.throwIfAborted();
  GenStatus.finish();
  s.plan=plan;s.phase='review';s.generation=2;s.method=type==='gpu'?'端末内AI（Qwen）':'端末内AI（ブラウザ内蔵）';
  if(interactive){save();render();$('plan').scrollIntoView({block:'start'})}
  return true;
 }catch(e){
  if(!interactive&&controller.signal.aborted)throw Error('生成を中断しました。');
  if(interactive)$('error').textContent=controller.signal.aborted?'生成を中断しました。希望条件を使って再試行できます。':'旅程を作成できませんでした。通信・空き容量を確認して再試行してください。 '+String(e.message||'').slice(0,160);
  return false;
 }finally{try{engine?.close()}finally{clearTimeout(timer);generation=null;GenStatus.end();controls.forEach((el,i)=>el.inert=locked[i])}}
}
function regenerate(){if(!generation){s.phase='alternative';save();render()}}
async function showDeviceOptions(){
 $('step').textContent='旅行案を作成';$('prompt').textContent='この端末で旅行案を作る';
 const info=make('p','利用できる端末内AIを確認中…');$('inputs').append(info);
 const dates=TripStore.dates(s.a.start,s.a.end);
 const back=()=>{s.phase=s.plan.length?'review':'questions';s.step=0;save();render()};
 btn(s.plan.length?'元の旅行案に戻る':'希望条件を見直す',back);
 const chat=btn('ChatGPTなどのチャットAIで作る（無料）',()=>{s.phase='chat';save();render()},true);
 const [native,gpu]=await Promise.all([DevicePlanner.nativeStatus(),DevicePlanner.hasGPU()]);if(!info.isConnected)return;
 if(native==='unavailable'&&!gpu){info.textContent='この端末ではAIを動かせません。ChatGPTなどのチャットAIで作った旅行案を取り込めます。';return}
 info.textContent='ChatGPTなどのチャットAIで作るのが、いちばん質の高い旅行案になります。この端末のAIでも作れますが、提案は簡単になり、初回はモデルのダウンロードに数GBの通信と空き容量を使うことがあります。';
 if(native!=='unavailable')btn(native==='available'?'端末内AIで旅行案を作る':'ブラウザ内蔵AIを準備して作る',()=>runDevice('native',dates));
 if(gpu)btn(native==='unavailable'?'端末用AIを準備して旅行案を作る':'別の端末用AI（Qwen）で作る',()=>runDevice('gpu',dates));
}
function describeRoute(p,plan,a){
 if(!s.generation)return;
 const blocks=[];for(const d of plan){if(d.night===false&&plan.length>1)continue;let b=blocks.at(-1);if(!b||b.place!==d.place){b={place:d.place,country:d.country,n:0};blocks.push(b)}if(d.night!==false)b.n++}
 const summary=make('aside','');summary.className='routeSummary';
 summary.append(make('small',s.method+' ｜ 旅程候補'),make('h3',blocks.map(b=>b.place+' '+b.n+'泊').join(' → ')),make('p','訪問国　'+[...new Set(blocks.map(b=>b.country).filter(Boolean))].join('・')));
 const slow=/ゆったり|長時間移動|連泊/.test(a.pace+a.other);
 summary.append(make('p',slow?'移動日は宿周辺だけにして、観光は連泊中にまとめる案です。長距離の国際移動が必要な場合は乗継・休息の時間を先に確保します。':'都市が変わる日は移動と近場の散策を中心にし、まとまった観光は翌日以降に配置します。'));
 const amount=String(a.budget).replace(/,/g,'').match(/([0-9.]+)\s*(万)?円/);
 if(amount){const total=Number(amount[1])*(amount[2]?10000:1);summary.append(make('p','予算の目安　旅行全体で'+a.budget+'。日割りではグループ全体で約'+Math.round(total/plan.length).toLocaleString('ja-JP')+'円／日。航空券代を先に引いて、残額を宿泊・現地体験に配分します。'))}
 const countries=new Set(blocks.map(b=>b.country));if(countries.has('ペルー')||countries.has('アルゼンチン')||countries.has('チリ')){
 const refs=[['ペルー','Perú Travel・聖なる谷','https://www.peru.travel/attractions/sacred-valley'],['アルゼンチン','Visit Argentina・イグアス','https://www.argentina.travel/actividades/puerto-iguazu'],['チリ','Chile Travel・サンティアゴ','https://chile.travel/atractivos/barrio-lastarria-y-bellas-artes/']];
 for(const [country,label,url] of refs)if(countries.has(country)){const a=make('a',label);a.href=url;a.target='_blank';a.rel='noopener';summary.append(a,'　')}
 }
 if(s.method===ChatHandoff.LABEL&&s.cautions?.length){const ul=make('ul','');s.cautions.forEach(c=>ul.append(make('li',c)));summary.append(make('strong','チャットAIが挙げた注意点'),ul)}
 summary.append(make('small','泊数は現地宿泊の想定です。航空便・宿・入場枠の空き、実際の総額は手配時に確認します。'));p.append(summary)
}
