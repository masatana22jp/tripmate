const byId = id => document.getElementById(id);
const vendor = byId('vendor'), topic = byId('topic'), draft = byId('draft');
const names = {uku:'サンプルツアーA', shared:'日の出の乗合会社'};
const price = {uku:'Could you confirm the total price for two adults for both half-day tours on May 21 and 22, including any additional fees?',shared:'Could you confirm the total price for two adults for the shared Tongariki sunrise tour on May 23, and which fees are payable separately?'};
const questions = {airport:'Do you also offer round-trip transfers between the airport and our hotel on May 20 and 24? What is the total price for two adults, and is the transfer private?',break:'What is the longest stretch in the vehicle without a restroom stop? Can we stop for a break if needed?'};
let state = {drafts:{}, replies:[]};
try {Object.assign(state,JSON.parse(localStorage.getItem('tripmate-v1')))} catch {}
function notify(message){byId('msg').textContent=message}
function save(){try{localStorage.setItem('tripmate-v1',JSON.stringify(state))}catch{notify('このブラウザでは保存できません。')}}
function key(){return vendor.value+'-'+topic.value}
function showDraft(){draft.value=state.drafts[key()]??('Hello! Thank you for your reply. '+(topic.value==='price'?price[vendor.value]:questions[topic.value])+' Thank you!')}
vendor.onchange=topic.onchange=showDraft;
draft.oninput=()=>{state.drafts[key()]=draft.value;save()};
document.querySelectorAll('[data-pick]').forEach(button=>button.onclick=()=>{vendor.value=button.dataset.pick;byId('source').value=vendor.value;showDraft();byId('editor').scrollIntoView();draft.focus({preventScroll:true})});
byId('copy').onclick=async()=>{try{await navigator.clipboard.writeText(draft.value);byId('copy').textContent='コピーしました';setTimeout(()=>byId('copy').textContent='文面をコピー',1600)}catch{draft.focus();draft.select();notify('選択した文面をコピーしてください。')}};
byId('wa').onclick=()=>{if(draft.value.trim())window.open('https://wa.me/?text='+encodeURIComponent(draft.value),'_blank','noopener,noreferrer')};
function node(tag,text){const element=document.createElement(tag);element.textContent=text;return element}
function evidenceList(rows){
 const dl=document.createElement('dl');
 for(const [key,label] of Object.entries(fields)){
  const matches=rows.filter(r=>r.field===key);
  if(!matches.length && !['total','included'].includes(key))continue;
  dl.append(node('dt',label));
  if(!matches.length)dl.append(node('dd','この返信では確認できず'));
  for(const r of matches){
   const dd=node('dd',r.value);
   if(r.value!==r.evidence){const details=document.createElement('details');details.append(node('summary','根拠の原文'),node('blockquote',r.evidence));dd.append(details)}
   dl.append(dd);
  }
 }
 return dl;
}
function render(){
 const history=byId('history');history.replaceChildren();
 document.querySelectorAll('.update').forEach(el=>el.remove());
 for(const entry of state.replies.slice().reverse()){
  if(!Object.hasOwn(names,entry.source))continue;
  const rows=entry.analysis?.rows??readReply(entry.reply);
  const record=document.createElement('details');
  record.append(node('summary',names[entry.source]+' ｜ 返信の記録'),node('p',entry.reply),evidenceList(rows));
  if(entry.quote)record.append(node('p','メモ ｜ '+entry.quote));
  history.append(record);
  const card=document.querySelector('[data-pick="'+entry.source+'"]').parentNode;
  if(card.querySelector('.update'))continue;
  const update=document.createElement('div');update.className='update';
  update.append(node('h3','最新の返信'),node('small',entry.analysis?.mode??'簡易抽出'),evidenceList(rows));
  const prompts=[];
  if(!rows.some(r=>r.field==='total'))prompts.push(rows.some(r=>/attach|adjunt|添付/i.test(r.evidence))?'添付の旅程表で、2名総額と通貨を確認':'対象ツアーの2名総額と通貨を確認');
  if(!rows.some(r=>r.field==='included'))prompts.push('送迎・入園料など、料金に含まれる範囲を確認');
  if(rows.some(r=>r.field==='cancellation')&&!/refund|reembols|返金/i.test(entry.reply))prompts.push('キャンセル時の返金額を確認');
  if(prompts.length){update.append(node('strong','次に確認すること'));const ul=document.createElement('ul');prompts.forEach(q=>ul.append(node('li',q)));update.append(ul)}
  if(entry.quote)update.append(node('p','メモ ｜ '+entry.quote));
  card.insertBefore(update,card.lastElementChild);
 }
}
byId('example').onclick=()=>{byId('source').value='uku';byId('reply').value='Sample Tours A: The total is USD 360 for two guests. Hotel pickup is included. You can cancel 48 hours before departure.'};
byId('replyform').onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget,reply=byId('reply').value.trim();
 if(!reply||byId('analyze').disabled)return;
 const source=byId('source').value,quote=byId('quote').value.trim();
 const controls=[...form.elements];controls.forEach(el=>el.disabled=true);
 byId('progress').textContent='原文を読み取り中…';
 try{
  const analysis=await analyzeReply(reply);
  state.replies.push({source,quote,reply,analysis});save();render();
  byId('reply').value='';byId('quote').value='';
  byId('progress').textContent='比較カードに反映しました。';
  document.querySelector('[data-pick="'+source+'"]').parentNode.querySelector('.update').scrollIntoView({block:'start'});
 }catch{byId('progress').textContent='読み取りに失敗しました。もう一度お試しください。'}
 finally{controls.forEach(el=>el.disabled=false)}
};
showDraft();render();
