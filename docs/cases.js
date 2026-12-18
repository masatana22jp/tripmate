const $=id=>document.getElementById(id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const val=(form,name)=>form.elements.namedItem(name).value.trim();
const uid=()=>crypto.randomUUID();
let records=[],current,active,urls=[];
function message(text){$('notice').textContent=text}
function guarded(action){return async event=>{
 event.preventDefault();
 const target=event.currentTarget,button=target.querySelector('button')||target;
 if(button.disabled)return;button.disabled=true;
 try{await action(target)}catch(e){message('操作を完了できませんでした。'+(e.message||''))}
 finally{button.disabled=false}
}}
function options(select,items,id){select.replaceChildren(...items.map(item=>new Option(item.name,item.id)));if(items.some(i=>i.id===id))select.value=id}
async function refresh(id=current?.id,vid=active?.id){
 records=(await allCases()).filter(v=>(v.tripId||TripStore.legacy)===TripStore.scope());current=records.find(c=>c.id===id)||records.at(-1);
 options($('list'),records.map(c=>({id:c.id,name:c.trip+' ｜ '+c.title})),current?.id);
 $('detail').hidden=!current;$('new').open=false;if(!current)return; window.refreshPaste?.();
 const here=new URL(location.href);if(current.taskId)here.searchParams.set('task',current.taskId);else here.searchParams.delete('task');here.hash=current.id;history.replaceState(null,'',here);
 $('trip').textContent=current.trip;$('heading').textContent=current.title;
 $('brief').textContent=[current.place,current.date,current.checkout?'チェックアウト '+current.checkout:'',current.party||(current.people?current.people+'名':''),current.wish].filter(Boolean).join('　／　');
 const vendors=current.vendors;active=vendors.find(v=>v.id===vid)||vendors.find(v=>v.id===(current.booking?.vendor||current.decision))||vendors[0];
 options($('vendor'),vendors,active?.id);$('work').hidden=!active;$('confirmPanel').hidden=!active;
 renderOffers();renderComparison();renderCompany();
 const b=current.booking,f=$('booking');options(f.elements.vendor,vendors,b?.vendor||active?.id);
 for(const k of ['date','time','meeting','contact','payment'])f.elements[k].value=b?.[k]??({date:current.date,payment:'支払い状況未確認'}[k]||'');
 $('booked').textContent=b?'旅程に反映済み ｜ '+vendors.find(v=>v.id===b.vendor).name+' ／ '+b.meeting:'先方から予約確定の連絡が届いたら登録してください。';
 $('calendar').hidden=$('withdraw').hidden=!b;if(b)$('calendar').href=TripStore.url('schedule.html',TripStore.scope(),b.date);
}
function renderComparison(){
 const vendors=current.vendors,t=$('compare');t.replaceChildren();if(!vendors.length)return;
 function row(label,cells){const tr=el('tr','');tr.append(el('th',label));for(const cell of cells){const td=el('td','');td.append(cell);tr.append(td)}t.append(tr)}
 row('比較項目',vendors.map(v=>v.name));row('状況',vendors.map(v=>current.booking?.vendor===v.id?'先方確認済み':current.decision===v.id?'決定':v.stage));
 for(const [key,label] of Object.entries(fields)){
 row(key==='total'?'全員の見積総額':label,vendors.map(v=>{
 const values=new Map();v.replies.forEach((r,i)=>r.rows.filter(x=>x.field===key).forEach(x=>values.set(x.value,{...x,i})));
 if(!values.size)return '未確認';
 const cell=el('div','');if(key==='total'&&values.size>1)cell.append(el('strong','金額が複数あります。条件を確認'));
 for(const x of values.values()){const d=el('details','');d.append(el('summary',x.value),el('blockquote','返信 '+(x.i+1)+' ｜ '+x.evidence));cell.append(d)}
 return cell;
 }));
 }
}
function renderCompany(){
 urls.forEach(URL.revokeObjectURL);urls=[];const list=$('history');list.replaceChildren();if(!active)return;
 $('stage').value=active.stage;
 $('draft').value=active.draft??Arrangement.draft(current,active);
 $('letter').open=active.stage==='候補';
 active.replies.forEach((r,i)=>{
 const d=el('details','');d.append(el('summary',(r.source||'返信')+' '+(i+1)+' ｜ 添付 '+r.files.length+'件'),el('blockquote',r.body));
 for(const file of r.files){const a=el('a',file.name);a.href=URL.createObjectURL(file);urls.push(a.href);a.download=file.name;d.append(a,el('br',''))}list.prepend(d)
 });
}
$('list').onchange=()=>{message('');refresh($('list').value)};
$('vendor').onchange=()=>{active=current.vendors.find(v=>v.id===$('vendor').value);$('reply').reset();renderCompany()};
$('create').onsubmit=guarded(async f=>{
 const id=uid();const c={id,tripId:TripStore.scope(),trip:val(f,'trip'),title:val(f,'title'),date:val(f,'date'),people:Number(val(f,'people')),wish:val(f,'wish'),vendors:[],booking:null};
 if(!c.trip||!c.title)throw Error('旅行名と手配名を入力してください。');
 c.kind=Arrangement.kindOf(c);c.place=Arrangement.cityName(c.trip);c.vendors=Arrangement.choices(c.place,c.kind);await changeCase(id,()=>c);f.reset();await refresh(id);message('案件を作成しました。')
});
$('company').onsubmit=guarded(async f=>{
 const name=val(f,'name'),id=current.id,vid=uid();if(!name)throw Error('会社名を入力してください。');
 await changeCase(id,c=>{if(c.vendors.some(v=>v.name===name))throw Error('同じ会社がすでにあります。');c.vendors.push({id:vid,name,stage:'候補',replies:[]});return c});
 f.reset();await refresh(id,vid);message('候補を追加しました。')
});
$('stage').onchange=async()=>{const id=current.id,vid=active.id,stage=$('stage').value;try{await changeCase(id,c=>{c.vendors.find(v=>v.id===vid).stage=stage;return c});await refresh(id,vid)}catch{message('状況を保存できませんでした。')}};
$('whatsapp').onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent($('draft').value),'_blank','noopener,noreferrer');
$('reply').onsubmit=guarded(async f=>{
 const id=current.id,vid=active.id,body=val(f,'body'),files=Array.from(f.elements.files.files);
 if(!body&&!files.length)throw Error('原文または添付を追加してください。');
 if(files.some(file=>file.size>10*1024*1024))throw Error('添付は各10MBまでです。');
 message('返信を整理しています…');const source=val(f,'source');const {rows}=body?await analyzeReply(body,current.people):{rows:[]};
 await changeCase(id,c=>{const v=c.vendors.find(v=>v.id===vid);if(body&&!files.length&&v.replies.some(r=>r.body===body))throw Error('同じ返信は登録済みです。');v.replies.push({body,files,rows,source});if(v.stage==='候補')v.stage='問い合わせ済み';return c});
 f.reset();await refresh(id,vid);message('比較表と返信履歴に保存しました。')
});
$('booking').onsubmit=guarded(async f=>{
 const id=current.id,b=Object.fromEntries(['vendor','date','time','meeting','contact','payment'].map(k=>[k,val(f,k)]));
 if(!b.meeting)throw Error('集合場所を入力してください。');
 await changeCase(id,c=>{c.booking=b;c.decision=b.vendor;return c});await refresh(id,b.vendor);message('当日の旅程に反映しました。')
});
$('withdraw').onclick=guarded(async()=>{const id=current.id;await changeCase(id,c=>{c.booking=null;return c});await refresh(id);message('旅程から外しました。現地への連絡は送信されません。')});
document.querySelector('a[href="schedule.html"]').href=TripStore.url('schedule.html',TripStore.scope());
$('toTodos').href=TripStore.url('todo.html',TripStore.scope());
async function openCase(){
 const task=new URLSearchParams(location.search).get('task');
 if(!task)return refresh(location.hash.slice(1));
 const t=TodoUI.items(TripStore.scope()).find(t=>t.id===task);
 if(!t){message('この旅行に該当のTODOがありません。');return}
 const id='todo:'+TripStore.scope()+':'+task;
 await changeCase(id,existing=>existing||Arrangement.fromTask(id,t));await refresh(id);
}
function renderOffers(){
 const selected=current.booking?.vendor||current.decision;
 const winner=current.vendors.find(v=>v.id===selected);
 $('decision').textContent=winner?'決定　'+winner.name+(current.booking?'　｜　先方確認済み':'　｜　予約確定待ち'):'';
 const wrap=$('offers');wrap.replaceChildren();
 for(const v of current.vendors){
  const card=el('article','');if(v.id===selected)card.className='chosen';
  card.append(el('small',v.id===selected?'決定':v.channel?'検索・手配窓口':v.stage),el('h3',v.name));
  if(v.reason)card.append(el('p',v.reason));
  if(v.url){const a=el('a','施設・サービス情報');a.href=v.url;a.target='_blank';a.rel='noopener noreferrer';card.append(a)}
  const edit=el('button','問い合わせ・返信');edit.onclick=()=>{$('vendor').value=v.id;$('vendor').onchange();$('work').scrollIntoView({block:'start'});};card.append(edit);
  const decide=el('button',v.id===selected?'選択済み':'この候補に決定');decide.disabled=v.id===selected||!!current.booking;
  decide.onclick=guarded(async()=>{const id=current.id;await changeCase(id,c=>{if(c.booking)throw Error('先方確認済みです。');c.decision=v.id;return c});await refresh(id,v.id);message(v.name+'に決定しました。')});card.append(decide);wrap.append(card)
 }
}
$('copyDraft').onclick=async()=>{try{await navigator.clipboard.writeText($('draft').value);message('問い合わせ文をコピーしました。')}catch{$('draft').focus();$('draft').select();message('選択した問い合わせ文をコピーしてください。')}};
$('draft').onchange=async()=>{const id=current.id,vid=active.id,value=$('draft').value;active.draft=value;try{await changeCase(id,c=>{c.vendors.find(v=>v.id===vid).draft=value;return c})}catch{message('文面を保存できませんでした。')}};
$('gmail').onclick=()=>{const q=new URLSearchParams({view:'cm',fs:'1',su:'Travel enquiry | '+active.name+' | '+current.date,body:$('draft').value});window.open('https://mail.google.com/mail/?'+q,'_blank','noopener,noreferrer')};
openCase().catch(()=>message('ブラウザの保存領域を開けませんでした。'));
