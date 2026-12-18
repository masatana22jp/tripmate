// 予約TODO：未着手 → 返信待ち（相手と問い合わせ日） → 決定（内容を入れるとカレンダーに「確定」で入る）。
// 保存はこのブラウザの中だけ。旧版の「完了チェック」は「決定」として読み替える。
const TodoState=(()=>{
 const key=id=>'tripmate:todo:'+id,pad=n=>String(n).padStart(2,'0');
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
 const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
 const daysSince=d=>Math.floor((Date.parse(today()+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/864e5);
 const md=d=>d?Number(d.slice(5,7))+'/'+Number(d.slice(8)):'';
 function all(id){try{return JSON.parse(localStorage.getItem(key(id))||'{}')||{}}catch{return {}}}
 function get(id,taskId){return all(id)[taskId]||(TripStore.done(id,taskId)?{state:'done'}:{state:'todo'})}
 function put(id,taskId,v){
  const a=all(id);if(!v||v.state==='todo')delete a[taskId];else a[taskId]=v;
  localStorage.setItem(key(id),JSON.stringify(a));TripStore.setDone(id,taskId,v?.state==='done');
 }
 const kindOf=t=>t.kind==='航空券'?'flight':t.kind==='ホテル'?'hotel':'other';
 function wait(id,taskId,who,since){
  const w=String(who||'').trim().slice(0,60);if(!w)throw Error('問い合わせた相手（会社名・宿の名前など）を入れてください。');
  put(id,taskId,{state:'waiting',who:w,since:since||today()});
 }
 function decide(id,task,detail){
  const k=kindOf(task),prev=get(id,task.id);let v={state:'done',kind:k,at:today()};
  if(k==='flight'){
   if(typeof Flights==='undefined')throw Error('この画面では便を登録できません。');
   if(prev.flightId)Flights.remove(id,prev.flightId);
   const f=Flights.add(id,{...detail,source:detail.source||'manual'});v.flightId=f.id;v.summary=f.number+' '+md(f.date)+' '+f.depTime+'発'+(f.to?' → '+f.to:'');
  }else if(k==='hotel'){
   const name=String(detail.name||'').trim().slice(0,80);if(!name)throw Error('宿の名前を入れてください。');
   if(!/^\d{4}-\d{2}-\d{2}$/.test(detail.inDate||''))throw Error('チェックイン日を入れてください。');
   if(detail.outDate&&detail.outDate<detail.inDate)throw Error('チェックアウト日がチェックイン日より前です。');
   v.detail={name,inDate:detail.inDate,inTime:detail.inTime||'',outDate:detail.outDate||'',outTime:detail.outTime||''};
   v.summary=name+'（'+md(detail.inDate)+(detail.outDate?'〜'+md(detail.outDate):'')+'）';
  }else{
   const text=String(detail.text||'').trim().slice(0,120);if(!text)throw Error('決まった内容を入れてください。');
   v.detail={text,date:detail.date||task.date,time:detail.time||''};v.summary=text+(detail.time?'（'+md(v.detail.date)+' '+detail.time+'）':'');
  }
  put(id,task.id,v);return v;
 }
 // 未着手に戻す。決定で登録した便も取り消す。
 function reset(id,taskId){const s=get(id,taskId);if(s.flightId&&typeof Flights!=='undefined')Flights.remove(id,s.flightId);put(id,taskId,null)}
 // 決定した宿・その他をカレンダーの「確定」の予定にする（便は Flights.entries が出す）。
 function entries(id){
  const out={},push=(d,e)=>{if(d)(out[d]??=[]).push(e)};
  for(const s of Object.values(all(id))){
   if(s.state!=='done'||!s.detail)continue;
   if(s.kind==='hotel'){const d=s.detail;push(d.inDate,[d.inTime,'🏨 チェックイン '+d.name,'確定',d.outDate?md(d.inDate)+'〜'+md(d.outDate)+' 宿泊':'',null,'hotel']);if(d.outDate)push(d.outDate,[d.outTime,'🏨 チェックアウト '+d.name,'確定','',null,'hotel'])}
   else push(s.detail.date,[s.detail.time,s.detail.text,'確定','',null,''])
  }
  return out;
 }
 // 旅行全体の状況。返信待ちが3日以上続いているものは「催促」を先に出す。
 function summary(id,items){
  const st=items.map(t=>({t,s:get(id,t.id)}));
  const waiting=st.filter(x=>x.s.state==='waiting'),stale=waiting.filter(x=>daysSince(x.s.since)>=3);
  const todo=st.filter(x=>x.s.state==='todo');
  const next=stale[0]?{task:stale[0].t,text:stale[0].s.who+'に催促：'+stale[0].t.title+'（'+daysSince(stale[0].s.since)+'日返事なし）'}:todo[0]?{task:todo[0].t,text:todo[0].t.title}:null;
  return {total:st.length,done:st.filter(x=>x.s.state==='done').length,waiting:waiting.length,stale:stale.length,todo:todo.length,next};
 }
 // 返事が来ない相手への催促文を、ChatGPTに作ってもらう依頼文。
 function nudgePrompt(task,s){return '旅行の手配で「'+task.title+'」について、'+s.who+'に'+md(s.since)+'に問い合わせましたが、まだ返信がありません。相手に失礼にならない、短く丁寧な催促のメッセージを書いてください。必要なら英語版も付けてください。'}
 return {get,wait,decide,reset,entries,summary,kindOf,daysSince,nudgePrompt,today,addDays,md,key};
})();

const TodoUI=(()=>{
 function items(id){
  const legacyTasks=[
  {id:'park',date:'2030-05-21',kind:'ツアー',title:'国立公園の入場券を確認'},
  {id:'pickup',date:'2030-05-20',kind:'送迎',title:'マタベリ空港から宿への送迎予約を確認'},
  {id:'show',date:'2030-05-23',kind:'ツアー',title:'ダンスショーの公演と予約希望を確認'}];
  let manual=[];try{manual=JSON.parse(localStorage.getItem('tripmate:manual:'+id)||'[]')}catch{}
  return [...(id===TripStore.legacy?legacyTasks:TripStore.read(id)?.tasks||[]),...manual].sort((a,b)=>a.date.localeCompare(b.date));
 }
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const input=(label,type,value,name,ph)=>{const l=make('label',label),i=make('input');i.type=type;i.value=value||'';i.name=name;if(ph)i.placeholder=ph;l.append(i);return l};
 const LABEL={todo:'未着手',waiting:'返信待ち',done:'決定'};
 async function copy(text,button){const old=button.textContent;try{await navigator.clipboard.writeText(text);button.textContent='コピーしました'}catch{button.textContent='コピーできませんでした'}setTimeout(()=>{button.textContent=old},1800)}

 // 状況のまとめ（一覧・カレンダー・TODO画面の一番上）
 function status(container,id,link=true){
  const s=TodoState.summary(id,items(id));container.replaceChildren();container.className='tripStatus';
  if(!s.total){container.append(make('p','予約TODOはありません。'));return s}
  const bar=make('progress');bar.max=s.total;bar.value=s.done;bar.setAttribute('aria-label','決定したTODOの数');
  const nums=make('p','','statusNums');
  nums.append(make('b','決定 '+s.done+' / '+s.total),make('span','返信待ち '+s.waiting+(s.stale?'（うち'+s.stale+'件は3日以上返事なし）':''),s.stale?'stale':''),make('span','未着手 '+s.todo));
  container.append(nums,bar);
  if(s.next){const p=make('p','','next');p.append(make('span','次にやること：'));const a=make(link?'a':'b',s.next.text);if(link)a.href=TripStore.url('todo.html',id)+'#t-'+encodeURIComponent(s.next.task.id);p.append(a);container.append(p)}
  else container.append(make('p','すべて決定しました。よい旅を！','next'));
  return s;
 }

 function draw(container,id,date,showDone=true,after=()=>{}){
  container.replaceChildren();
  const tasks=items(id).filter(t=>(!date||t.date===date)&&(showDone||TodoState.get(id,t.id).state!=='done'));
  if(!tasks.length){container.append(make('p',date?'この日の予約TODOはありません。':'該当するTODOはありません。','empty'));return}
  for(const task of tasks)container.append(row(task));
  function row(task){
   const s=TodoState.get(id,task.id),el=make('div','','todo');el.dataset.state=s.state;el.id='t-'+task.id;
   const head=make('div','','todoHead');head.append(make('b',task.title));
   if(!date){const a=make('a',TodoState.md(task.date)+'の予定');a.href=TripStore.url('schedule.html',id,task.date);head.append(a)}
   const info=make('p','','todoInfo');
   if(s.state==='waiting'){const d=TodoState.daysSince(s.since);info.textContent='返信待ち：'+s.who+'（'+TodoState.md(s.since)+'に問い合わせ・'+(d<=0?'今日':d+'日')+'）';if(d>=3)info.classList.add('stale')}
   if(s.state==='done')info.textContent='決定'+(s.summary?'：'+s.summary:'');
   const seg=make('div','','seg');seg.setAttribute('role','group');seg.setAttribute('aria-label',task.title+'の状況');
   const form=make('div','','todoForm');
   for(const st of ['todo','waiting','done']){
    const b=make('button',LABEL[st]);b.type='button';b.setAttribute('aria-pressed',s.state===st);
    b.onclick=()=>open(st);seg.append(b);
   }
   el.append(head,seg,info,form);
   if(s.state==='waiting'){const n=make('button','催促文をChatGPTで作る（依頼文をコピー）','quiet');n.type='button';n.onclick=()=>copy(TodoState.nudgePrompt(task,s),n);el.insertBefore(n,form)}
   function done(msg){after();if(msg){const c=document.getElementById('t-'+task.id);c?.querySelector('.todoInfo')?.append(make('span','　'+msg,'saved'))}}
   function fail(e){msg.textContent=e.message}
   const msg=make('p','','formMsg');msg.setAttribute('role','status');
   function open(st){
    form.replaceChildren();msg.textContent='';
    if(st==='todo'){
     if(s.state==='todo')return;
     const ok=make('button',s.state==='done'?'決定を取り消して未着手に戻す':'未着手に戻す','danger');ok.type='button';
     ok.onclick=()=>{TodoState.reset(id,task.id);done()};
     form.append(make('p',s.state==='done'?'決定した内容'+(s.flightId?'と登録した便':'')+'をカレンダーから外します。':''),ok);return;
    }
    const f=make('form','','todoFields');f.noValidate=true;
    if(st==='waiting'){
     f.append(input('問い合わせた相手','text',s.who,'who','例：ホテル・ル・マレ'),input('問い合わせた日','date',s.since||TodoState.today(),'since'));
     f.onsubmit=e=>{e.preventDefault();try{TodoState.wait(id,task.id,f.elements.who.value,f.elements.since.value);done('保存しました')}catch(err){fail(err)}};
     f.append(make('button','返信待ちにする','primary'),msg);
    }else{
     const k=TodoState.kindOf(task);
     if(k==='flight'){
      const mail=make('textarea');mail.rows=3;mail.placeholder='予約確認メールの本文を貼り付けると、下の欄に読み取ります（任意）';mail.setAttribute('aria-label','予約確認メールの本文');
      const read=make('button','メールから読み取る');read.type='button';
      const flds=[['便名','text','number','JL45'],['出発日','date','date'],['出発時刻（現地）','time','depTime'],['出発空港','text','from','HND'],['到着日','date','arrDate'],['到着時刻（現地）','time','arrTime'],['到着空港','text','to','CDG']];
      const grid=make('div','','grid');for(const [l,t,n,ph] of flds)grid.append(input(l,t,n==='date'?task.date:'',n,ph));
      read.onclick=()=>{const found=(typeof Flights!=='undefined'?Flights.parse(mail.value,[task.date]):[]);if(!found.length){msg.textContent='便名が見つかりませんでした。下の欄に入力してください。';return}
       const pick=found.find(x=>x.date===task.date)||found[0];for(const [,,n] of flds)if(pick[n])f.elements[n].value=pick[n];f.dataset.source='mail';
       msg.textContent=found.length>1?found.length+'便を読み取り、'+pick.number+'を入れました。ほかの便は、もう一方の航空券のTODOで同じメールを貼ってください。':pick.number+'を読み取りました。内容を確かめて保存してください。'};
      f.append(mail,read,grid);
      f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(flds.map(([,,n])=>[n,f.elements[n].value]));v.source=f.dataset.source;try{TodoState.decide(id,task,v);done('カレンダーに入れました')}catch(err){fail(err)}};
     }else if(k==='hotel'){
      const nextDay=TodoState.addDays(task.date,1);
      const grid=make('div','','grid');grid.append(input('宿の名前','text','','name','例：ホテル・ル・マレ'),input('チェックイン日','date',task.date,'inDate'),input('チェックイン時刻','time','15:00','inTime'),input('チェックアウト日','date',nextDay,'outDate'),input('チェックアウト時刻','time','11:00','outTime'));
      f.append(grid);
      f.onsubmit=e=>{e.preventDefault();try{TodoState.decide(id,task,{name:f.elements.name.value,inDate:f.elements.inDate.value,inTime:f.elements.inTime.value,outDate:f.elements.outDate.value,outTime:f.elements.outTime.value});done('カレンダーに入れました')}catch(err){fail(err)}};
     }else{
      const grid=make('div','','grid');grid.append(input('決まった内容','text','','text','例：セーヌ川クルーズ 19:30集合（乗り場：エッフェル塔前）'),input('日付','date',task.date,'date'),input('時刻（任意）','time','','time'));
      f.append(grid);
      f.onsubmit=e=>{e.preventDefault();try{TodoState.decide(id,task,{text:f.elements.text.value,date:f.elements.date.value,time:f.elements.time.value});done('カレンダーに入れました')}catch(err){fail(err)}};
     }
     f.append(make('button',k==='flight'?'この便で決定':'決定してカレンダーに入れる','primary'),msg);
    }
    form.append(f);f.querySelector('input,textarea')?.focus();
   }
   return el;
  }
 }
 return {draw,items,status};
})();
