// 旅行一覧：作成中の下書きと保存した旅行を、旅行ごとのカードで管理する。
if(['#intake','#editor'].includes(location.hash))location.replace('notes.html'+location.hash);
const H=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const link=(text,href,cls)=>{const a=H('a',text,cls);a.href=href;return a};
const button=(text,fn,cls)=>{const b=H('button',text,cls);b.type='button';b.onclick=fn;return b};
const fmt=d=>d?Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日':'';
const year=d=>d?d.slice(0,4)+'年':'';
const notice=t=>{document.getElementById('homeNotice').textContent=t};

function period(start,end,length){
 if(!start)return '日程未定';
 return year(start)+fmt(start)+(end&&end!==start?' 〜 '+(end.slice(0,4)!==start.slice(0,4)?year(end):'')+fmt(end):'')+(length?'（'+length+'日間）':'');
}
function placeLine(places){
 if(!places.length)return '';
 return places.length>5?places.slice(0,4).join(' → ')+' → … → '+places.at(-1):places.join(' → ');
}
// 予約TODOの状況（決定・返信待ち・次にやること）。
function todoBox(id){const box=document.createElement('div');TodoUI.status(box,id);return box}
function actions(id,first){
 const row=H('div','','links');
 row.append(link('カレンダー',TripStore.url('schedule.html',id,first),'action'),link('予約TODO',TripStore.url('todo.html',id)));
 return row;
}

function tripCard(t){
 const card=H('article','','panel tripCard'),s=TripStore.summary(t);card.dataset.trip=t.id;
 const title=H('h3',t.name);
 card.append(title,H('p',period(s.start,s.end,s.length),'meta'));
 const line=placeLine(s.places);if(line)card.append(H('p',line,'places'));
 card.append(todoBox(t.id),actions(t.id,s.start));
 const tools=H('div','','tools'),edit=H('div','','inline'),msg=H('p','','cardMsg');msg.setAttribute('role','status');
 // 名前の変更（その場で編集）
 const rename=button('名前を変更',()=>{
  const input=H('input');input.value=t.name;input.maxLength=80;input.setAttribute('aria-label','旅行名');
  const ok=button('保存',()=>{try{t=TripStore.rename(t.id,input.value);title.textContent=t.name;edit.replaceChildren();tools.hidden=false;msg.textContent='名前を変更しました。'}catch(e){msg.textContent=e.message}},'primary');
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ok.click()}if(e.key==='Escape')cancel.click()};
  const cancel=button('キャンセル',()=>{edit.replaceChildren();tools.hidden=false;msg.textContent=''});
  edit.replaceChildren(input,ok,cancel);tools.hidden=true;msg.textContent='';input.focus();input.select();
 },'quiet');
 // 削除（ページ内で確認してから）
 const del=button('削除',()=>{
  const go=button('削除する',async()=>{
   go.disabled=true;
   let casesKept=false;try{await deleteTripCases(t.id)}catch{casesKept=true}
   try{TripStore.remove(t.id)}catch(e){msg.textContent=e.message;go.disabled=false;return}
   render();notice('「'+t.name+'」を削除しました。'+(casesKept?'手配案件の記録は削除できませんでした。':''));
  },'danger');
  const cancel=button('キャンセル',()=>{edit.replaceChildren();tools.hidden=false});
  edit.replaceChildren(H('p','「'+t.name+'」を削除します。この旅行のカレンダー・予約TODO・登録した便の記録も消え、元に戻せません。','warn'),go,cancel);tools.hidden=true;cancel.focus();
 },'quiet');
 tools.append(rename,del);
 card.append(tools,edit,msg);
 return card;
}

function sampleCard(){
 const id=TripStore.legacy,card=H('article','','panel tripCard sample');card.dataset.trip=id;
 card.append(H('small','サンプル（架空）','tag'),H('h3','サンプル：イースター島'),H('p','2030年5月20日 〜 5月24日（5日間）','meta'),H('p','サンティアゴ → イースター島','places'),todoBox(id),actions(id,'2030-05-20'));
 return card;
}

function draftCard(d){
 const a=d.a||{},card=H('article','','panel tripCard draft');card.dataset.draft=d.id;
 const stage=d.phase==='review'?'旅行案を調整中':d.phase==='confirm'?'最終確認の前':d.phase==='chat'?'ChatGPTの返答待ち':d.phase==='revise'?'修正案の返答待ち':d.phase==='alternative'?'旅行案の作り方を選択中':d.pasteText&&!d.step?'貼り付けた文章あり':'質問に回答中（'+Math.min((d.step||0)+1,9)+' / 9）';
 card.append(H('small','作成中 ｜ '+stage,'tag'),H('h3',a.route?a.route+'の旅':d.pasteText?.trim()?d.pasteText.trim().replace(/\s+/g,' ').slice(0,28)+(d.pasteText.trim().length>28?'…':''):'行き先未定の旅'),H('p',a.start?period(a.start,a.end,(()=>{try{return TripStore.dates(a.start,a.end).length}catch{return 0}})()):'日程未定','meta'));
 if(d.updated)card.append(H('p','最終更新 '+new Date(d.updated).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),'places'));
 const row=H('div','','links'),edit=H('div','','inline');
 row.append(link('続きから作成','create.html?draft='+encodeURIComponent(d.id),'action'),button('下書きを削除',()=>{
  edit.replaceChildren(H('p','この下書きを削除します。元に戻せません。','warn'),button('削除する',()=>{TripStore.removeDraft(d.id);render();notice('下書きを削除しました。')},'danger'),button('キャンセル',()=>{edit.replaceChildren();row.hidden=false}));row.hidden=true;
 },'quiet'));
 card.append(row,edit);
 return card;
}

function render(){
 let drafts=[];try{drafts=TripStore.drafts()}catch{}
 document.getElementById('draftSection').hidden=!drafts.length;
 document.getElementById('drafts').replaceChildren(...drafts.map(draftCard));
 const trips=TripStore.trips(),host=document.getElementById('trips');
 host.replaceChildren(...trips.map(tripCard));
 document.getElementById('tripSection').hidden=!trips.length;
}
render();
// 別のタブで旅行を作成・更新したときや、戻るボタンで戻ったときも一覧を最新にする。
window.addEventListener('storage',render);window.addEventListener('pageshow',e=>{if(e.persisted)render()});
