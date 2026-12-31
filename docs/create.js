const $=id=>document.getElementById(id),make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const params=new URLSearchParams(location.search);
// 旧版の「下書き1件だけ」の保存場所は、下書き一覧へ移してから空ける。
try{const old=JSON.parse(localStorage.getItem('tripmate:planner-draft')||'null');if(old?.id&&!TripStore.read(old.id)&&!localStorage.getItem(TripStore.draftPrefix+old.id))localStorage.setItem(TripStore.draftPrefix+old.id,JSON.stringify({...old,updated:old.updated||Date.now()}));localStorage.removeItem('tripmate:planner-draft')}catch{}
// サンプルと「別案を作る」は従来どおり専用の保存場所。それ以外は旅行ごとの下書き（?draft=<id>）。
const special=params.has('sample')?'tripmate:planner-draft:sample':params.has('from')?'tripmate:planner-draft:copy:'+params.get('from'):'';
let draftKey=special||(params.get('draft')?TripStore.draftPrefix+params.get('draft'):'');
const questions=['どこから、どんな交通手段で出発しますか？','どこを旅したいですか？','いつからいつまで旅行しますか？','誰と旅行しますか？','旅行全体の予算はどのくらいですか？','現地で何を楽しみたいですか？','どのくらいのペースで回りたいですか？','すでに予約が済んでいるものはありますか？','ほかに考えていることはありますか？（任意）'];
let s=(draftKey&&JSON.parse(localStorage.getItem(draftKey)||'null'))||{id:(!special&&params.get('draft'))||crypto.randomUUID(),step:0,a:{booked:[]},history:[],plan:[],phase:'questions'};
if(!draftKey)draftKey=TripStore.draftPrefix+s.id;
if(TripStore.read(s.id)){localStorage.removeItem(draftKey);location.replace(TripStore.url('schedule.html',s.id))}
// 初めて保存した時点で URL に下書きの id を付ける（再読み込みや一覧からの再開で同じ下書きに戻れる）。
const save=()=>{s.updated=Date.now();localStorage.setItem(draftKey,JSON.stringify(s));if(!special&&params.get('draft')!==s.id){params.set('draft',s.id);try{history.replaceState(null,'','?'+params)}catch{}}};
GenStatus.bind($('deviceStatus'),$('timingNote'),params.has('timing'));
function field(name,label,kind='text',options=[],initial=''){
 const box=make('label',label),tag=kind==='select'?'select':kind==='textarea'?'textarea':'input',input=document.createElement(tag);
 if(tag==='input')input.type=kind;
 if(tag==='select')options.forEach(o=>input.add(new Option(o,o)));
 input.name=name;input.required=!['other','changes','note'].includes(name);input.value=s.a[name]??(initial||options[0]||'');box.append(input);$('inputs').append(box);return input;
}
function btn(label,fn,primary=false){
 const b=make('button',label);b.type=fn?'button':'submit';if(fn)b.onclick=fn;if(primary)b.className='primary';$('actions').append(b);return b;
}
function log(text,mine=false){s.history.push({text,mine})}
function render(){
 $('tripPaste').hidden=s.phase!=='questions';$('guided').open=s.phase!=='questions'||s.step>0;$('guidedTitle').hidden=s.phase!=='questions';
 $('error').textContent='';$('chat').replaceChildren(...s.history.map(m=>{const p=make('div',m.text);p.className='bubble'+(m.mine?' mine':'');return p}));
 $('inputs').replaceChildren();$('actions').replaceChildren();$('plan').hidden=!s.plan.length;
 if(s.plan.length){
  const p=$('plan');p.replaceChildren(make('h2',s.a.route+'の旅行案'),make('p',[s.a.companions,s.a.budget,s.a.pace,s.a.other].filter(Boolean).join(' ／ ')));
  describeRoute(p,s.plan,s.a);
  for(const d of s.plan){const section=make('div','');section.className='proposal';section.append(make('b',d.date+'　'+[d.country,d.place].filter(Boolean).join(' ／ ')),make('p',d.activities.join('　')));p.append(section)}
 }
 if(s.phase==='alternative'){showDeviceOptions();return}
 if(s.phase==='chat'){showChatHandoff();return}
 if(s.phase==='revise'){showRevise();return}
 if(s.phase==='questions'){
 $('step').textContent=(s.step+1)+' / '+questions.length;$('prompt').textContent=questions[s.step];
 switch(s.step){
 case 0:field('origin','出発地');field('transport','主な交通手段','select',['飛行機','鉄道・車','その他']);break;
 case 1:field('route','地域・国・都市（例：南米、またはリマ→クスコ）');break;
 case 2:field('start','出発日','date');field('end','最終日','date');break;
 case 3:field('companions','人数・同行者（例：大人2名）');break;
 case 4:field('budget','予算（例：2人で40万円、未定）');break;
 case 5:field('interests','やりたいこと（例：遺跡巡り、現地料理、海辺で休憩）','textarea');break;
 case 6:field('pace','旅のペース','select',['ゆったり','バランスよく','しっかり観光']);break;
 case 7:for(const kind of ['航空券','ホテル','ツアー','都市間移動']){const l=make('label','');const c=document.createElement('input');c.type='checkbox';c.name='booked';c.value=kind;c.checked=s.a.booked.includes(kind);l.append(c,kind+'（全日程で手配済み）');$('inputs').append(l)}
 field('tour','現地ツアーを組み込む？','select',['検討する','希望しない']);break;
 case 8:field('other','食事・宿・移動など、自由に入力','textarea');break;
 }
 if(s.step)btn('前の回答へ',()=>{s.step--;s.history.splice(s.step*2);save();render()});
 btn(s.step===8?'旅行案を作る':'回答する',null,true);
 }else if(s.phase==='review'){
 $('step').textContent='旅程の調整';$('prompt').textContent='どこを変えたいですか？';
 const fold=title=>{const d=make('details','');d.append(make('summary',title));return d};
 showReviseWish($('inputs'));
 // 決まった予定を自分で足す・直す（ChatGPTを使わない）
 const self=fold('自分で予定を足す・直す'),free=document.createElement('textarea');free.placeholder='例：2日目の午後はホテルで休憩';free.setAttribute('aria-label','旅行案への変更希望');
 self.append(make('p','「2日目の〇〇」と書くと、その日の予定に足します。'),free,reviseButton('この修正を反映',()=>{try{const changes=parsePlanEdits(free.value,s.plan);for(const [day,text] of changes)day.activities.push(text);log(free.value,true);save();render()}catch(e){$('error').textContent=e.message}}));
 const advanced=fold('項目別に編集する'),before=[...$('inputs').children];
 field('target','変更する日','select',s.plan.map(d=>d.date));
 field('changeType','変更内容','select',['予定を追加','その日の予定を置き換え','滞在都市を変更','その日の最後の予定を削除']);
 const t=field('changes','希望する変更','textarea');t.placeholder='例：午後はホテルで休憩';
 for(const child of [...$('inputs').children])if(!before.includes(child))advanced.append(child);
 const manual=make('button','項目別の修正を反映');manual.type='submit';advanced.append(manual);self.append(advanced);
 const redo=fold('最初から作り直す');
 redo.append(reviseButton('ChatGPTと相談して作り直す',()=>{s.phase='chat';save();render()}),reviseButton('旅行条件を見直す',()=>{s.step=0;s.phase='questions';s.history=[];s.plan=[];delete s.revise;delete s.undo;save();render()}));
 $('inputs').append(self,redo);
 btn('この旅行案でよい（最終確認へ）',()=>{s.phase='confirm';save();render()},true);
 }else{
 $('step').textContent='最終確認';$('prompt').textContent='この旅行計画でよいですか？';$('inputs').append(make('p','反映すると、カレンダーに予定（時刻の目安つき）が入り、予約が必要なものがTODOになります。'));
 const tasks=TripStore.tasks(s.plan,s.a);$('inputs').append(make('p','OKを押すと、'+s.plan.length+'日分の予定と未手配のTODO '+tasks.length+'件を登録します。'));
 for(const t of tasks)$('inputs').append(make('div',t.date+'　'+t.title));
 btn('修正に戻る',()=>{s.phase='review';save();render()});btn('カレンダーに反映する',null,true);
 }
}
$('form').onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget;if(f.inert)return;const data=new FormData(f);f.inert=true;
 try{
 if(s.phase==='alternative'||s.phase==='chat'||s.phase==='revise'){return}
 if(s.phase==='questions'){
  const vals=Object.fromEntries([...data].map(([k,v])=>[k,v.trim()]));
  if(Object.values(vals).some(v=>!v)&&s.step!==8)throw Error('回答を入力してください。');
  if(s.step===2)TripStore.dates(vals.start,vals.end);
  if(s.step===7){vals.booked=data.getAll('booked');vals.wantTour=vals.tour==='検討する'}
  Object.assign(s.a,vals);

  if(s.step===8){s.phase='chat';save();render();return}
  log(questions[s.step]);log(Object.entries(vals).filter(([k])=>k!=='wantTour').map(([k,v])=>k==='booked'?'手配済み：'+(v.join('、')||'なし'):v).join(' ／ ')||'追加の希望なし',true);
  if(s.phase==='questions')s.step++;
 }else if(s.phase==='review'){
  const d=s.plan.find(p=>p.date===data.get('target')),text=data.get('changes').trim(),type=data.get('changeType');
  if(type!=='その日の最後の予定を削除'&&!text)throw Error('変更したい内容を入力してください。');
  if(type==='予定を追加')d.activities.push(text);
  if(type==='その日の予定を置き換え'){d.activities=text.split(/\n+/).map(v=>v.trim()).filter(Boolean);delete d.spots;delete d.times}
  if(type==='滞在都市を変更'){const old=d.place;d.place=text;d.country=RouteGuide.places[text]?.country||'';d.activities=d.activities.map(v=>v.replaceAll(old,text));delete d.spots}
  if(type==='その日の最後の予定を削除'){if(d.activities.length===1)throw Error('最後の1件は「置き換え」で編集できます。');d.activities.pop();d.spots?.splice(d.activities.length);d.times?.splice(d.activities.length)}
  log(d.date+'　'+type+'　'+text,true);log('旅行案を更新しました。続けて別の日も修正できます。');
 }else{
  const t=TripStore.confirm(s.id,s.a,s.plan);localStorage.removeItem(draftKey);location.assign(TripStore.url('schedule.html',t.id,t.days[0].date));return;
 }
 save();render();$('prompt').scrollIntoView({block:'center'});
 }catch(err){$('error').textContent=err.message}finally{f.inert=false}
};
// Offer a replacement to returning travelers with a draft from the old generator.
const copyId=new URLSearchParams(location.search).get('from');
if(copyId&&TripStore.read(copyId)&&(!s.history.length||s.from===copyId)){
 if(s.from!==copyId){const original=TripStore.read(copyId);s={id:crypto.randomUUID(),from:copyId,step:8,a:{...original.answers},history:[],plan:original.days,phase:'review'};save()}
}
if(params.has('sample')&&!s.plan.length&&!s.history.length){
 s.a={origin:'日本',route:'南米',start:'2030-06-01',end:'2030-06-11',companions:'大人2名',budget:'80万円',pace:'バランスよく',other:'長時間移動は避けたい',interests:'現地でしかできない体験',transport:'飛行機',booked:[],wantTour:true};
 s.plan=RouteGuide.build(s.a,TripStore.dates(s.a.start,s.a.end));s.phase='review';s.method='11日間のサンプル';s.generation=2;save();
}
render();
if(s.plan.length&&!s.generation&&s.phase==='confirm'){s.phase='review';save();render()}
if(s.plan.length&&!s.generation&&s.phase==='review'){
 $('prompt').textContent='以前の下書きです。「端末内AIで別案を作る」で具体的な周遊案を表示できます。';
}
