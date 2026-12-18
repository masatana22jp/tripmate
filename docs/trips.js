const TripStore=(()=>{
 const prefix='tripmate:plan:',legacy='south-america';
 const read=id=>JSON.parse(localStorage.getItem(prefix+id)||'null');
 const list=()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>read(k.slice(prefix.length))).filter(Boolean);
 const scope=()=>new URLSearchParams(location.search).get('trip')||legacy;
 const url=(page,id,date)=>page+'?'+new URLSearchParams({trip:id,...(date?{date}:{})});
 // サンプルは、サンプルを開いているときだけ切り替え候補に出す。
 function catalog(){return scope()===legacy?[{id:legacy,name:'サンプル：イースター島'},...list()]:list()}
 function dates(start,end){
  const first=Date.parse(start+'T00:00:00Z'),last=Date.parse(end+'T00:00:00Z');
  if(!Number.isFinite(first+last)||last<first||last-first>365*86400000)throw Error('日程は開始日から366日以内で入力してください。');
  return Array.from({length:1+(last-first)/86400000},(_,i)=>new Date(first+i*86400000).toISOString().slice(0,10));
 }
 function tasks(plan,a){
  const result=[];function add(day,kind,title){result.push({id:'task-'+result.length,date:day.date,kind,title})}
  const needed=k=>!a.booked.includes(k);
  const flies=a.transport==='飛行機'||a.transport!=='鉄道・車'&&plan.some(d=>/空港|便|フライト|飛行機|航空/.test(d.place+d.activities.join('')));
  if(needed('航空券')&&flies){add(plan[0],'航空券','往路の航空券を予約');add(plan.find(d=>d.kind==='return')||plan.at(-1),'航空券','復路の航空券を予約')}
  for(let i=0;i<plan.length;i++){
   const day=plan[i];
   if((day.night===undefined?i<plan.length-1&&day.place!==plan[i-1]?.place:day.night&&(!plan[i-1]?.night||day.place!==plan[i-1]?.place))&&needed('ホテル'))add(day,'ホテル',day.place+'の宿泊を予約');
   // 往路の到着・帰着は航空券のTODOで足りるので、都市間移動にしない。
   if(i&&day.kind!=='home'&&day.kind!=='arrival'&&plan[i-1].kind!=='outbound'&&day.place!==plan[i-1].place&&needed('都市間移動'))add(day,'都市間移動',plan[i-1].place+'から'+day.place+'への移動を手配');
   if(needed('ツアー')&&day.activities.some(v=>/ツアー|ガイド/.test(v)))add(day,'ツアー',day.place+'のツアーを予約');
  }
  if(a.wantTour&&needed('ツアー')&&!result.some(t=>t.kind==='ツアー')){const d=plan[Math.min(1,plan.length-1)];add(d,'ツアー',d.place+'の現地ツアーを選んで予約')}
  return result;
 }
 function confirm(id,a,plan){const existing=read(id);if(existing)return existing;
  const record={id,name:a.route+'の旅',answers:a,days:plan,tasks:tasks(plan,a),created:Date.now()};
  localStorage.setItem(prefix+id,JSON.stringify(record));return record;
 }
 function doneKey(id,key){return 'tripmate:done:'+id+':'+key}
 function done(id,key){return localStorage.getItem(doneKey(id,key))==='1'}
 function setDone(id,key,checked){if(checked)localStorage.setItem(doneKey(id,key),'1');else localStorage.removeItem(doneKey(id,key))}
 // ---- 複数の旅行の管理 ----
 // 作成途中の旅行（下書き）。旅行ごとに別の保存場所を持つので、何件でも並行して作れる。
 const draftPrefix='tripmate:draft:';
 function readDraft(id){try{return JSON.parse(localStorage.getItem(draftPrefix+id)||'null')}catch{return null}}
 function drafts(){return Object.keys(localStorage).filter(k=>k.startsWith(draftPrefix)).map(k=>readDraft(k.slice(draftPrefix.length))).filter(d=>d&&d.id&&!read(d.id)).sort((a,b)=>(b.updated||0)-(a.updated||0))}
 function removeDraft(id){localStorage.removeItem(draftPrefix+id)}
 // 保存した旅行。新しく作ったものを先に並べる。
 function trips(){return list().sort((a,b)=>(b.created||0)-(a.created||0))}
 function rename(id,name){
  const t=read(id),clean=String(name||'').trim().slice(0,80);
  if(!t)throw Error('旅行が見つかりません。');if(!clean)throw Error('旅行名を入力してください。');
  t.name=clean;localStorage.setItem(prefix+id,JSON.stringify(t));return t;
 }
 // 旅行と、その旅行だけに紐づくブラウザ内の記録（完了チェック・追加TODO・追加予定）を消す。
 // 手配案件（IndexedDB）は呼び出し側で deleteTripCases を使って消す。
 function remove(id){
  if(id===legacy)throw Error('サンプルは削除できません。');
  if(!read(id))throw Error('旅行が見つかりません。');
  const done='tripmate:done:'+id+':';
  for(const k of Object.keys(localStorage))if(k.startsWith(done))localStorage.removeItem(k);
  for(const k of [prefix+id,'tripmate:manual:'+id,'tripmate-calendar-events:'+id,'tripmate:flights:'+id,'tripmate:todo:'+id])localStorage.removeItem(k);
 }
 // 一覧に出す概要。日付・日数・主な滞在地。
 function summary(t){
  const days=t.days||[],places=[];
  for(const d of days){const p=d.place;if(p&&p!==places.at(-1))places.push(p)}
  return {start:days[0]?.date||'',end:days.at(-1)?.date||'',length:days.length,places};
 }
 return {read,list,scope,url,catalog,legacy,dates,tasks,confirm,done,setDone,draftPrefix,readDraft,drafts,removeDraft,trips,rename,remove,summary};
})();
