function splitReplies(raw,vendors){
 const fold=s=>Paste.clean(s).toLowerCase().replace(/[\s.'’・_-]+/g,'');
 const matches=line=>vendors.filter(v=>fold(line).includes(fold(v.name)));
 let groups=[],part=null;
 function start(name){part={name,lines:[]};groups.push(part)}
 for(const line of raw.split(/\r?\n/)){
  if(!line.trim()&&!part)continue;
  const clean=Paste.clean(line);
  const header=clean.match(/^(?:会社名|会社|ホテル名|返信元|差出人|From)\s*:\s*(.{1,100})$/i)||clean.match(/^[【[]([^】\]]{1,90})[】\]]/);
  const prefix=clean.match(/^([^:]{1,80}):\s*(.+)$/);
  const hits=matches(clean);
  const namedPrefix=prefix&&!/^(?:total|price|rate|payment|cancellation|included|excluded|subject|date|to|sent|quote|料金|総額|合計|予約番号|キャンセル|支払い|日付|送迎)$/i.test(prefix[1])&&!/[\d?]/.test(prefix[1])&&(!part||hits.some(v=>fold(v.name)===fold(prefix[1]))||/\b(?:hotel|tours?|lodge|transfer)\b/i.test(prefix[1]));
  if(header)start(header[1].trim());
  else if(hits.length===1&&(fold(clean)===fold(hits[0].name)||clean.toLowerCase().startsWith(hits[0].name.toLowerCase()+' ')||clean.startsWith(hits[0].name+'は')||clean.startsWith(hits[0].name+'から')||clean.startsWith(hits[0].name+'：')||clean.toLowerCase().startsWith(hits[0].name.toLowerCase()+':')))start(hits[0].name);
  else if(namedPrefix)start(prefix[1].trim());
  else if(!part)start('');
  part.lines.push(line)
 }
 return groups.map(g=>{const body=g.lines.join('\n').trim();const found=matches(g.name||body);
  return {body,name:found.length===1?found[0].name:g.name,source:/whatsapp/i.test(body)?'WhatsApp':/gmail|^From:/mi.test(body)?'Gmail':'貼り付け',rows:readReply(body,current?.people)}});
}
let replyPane;
function setupReplyPane(){
 replyPane=Paste.pane($('replyPaste'),{title:'届いた返信を貼り付ける',hint:'メールやWhatsAppの原文から、会社ごとの金額と条件を読み取ります。複数社の返信もまとめて貼れます。',example:'サンプル送迎A: Total for two guests: CLP 27,500.\nPickup is included.\nサンプル送迎B: Total for two guests: CLP 72,500.',button:'比較表に反映',
 parse:raw=>({id:current?.id,groups:splitReplies(raw,current?.vendors||[])}),
 draw(batch,out,update){
  const ready=()=>{batch.ready=!!batch.groups.length&&batch.groups.every(g=>g.name.trim());return batch.ready};
  for(const g of batch.groups){const section=Paste.el('article','');if(g.name)section.append(Paste.el('strong',g.name));
   else{const lab=Paste.el('label','この返信の会社名　'),input=document.createElement('input');input.placeholder='会社名だけ入力';lab.append(input);section.append(lab);input.oninput=()=>{g.name=input.value.trim();ready();update()}}
   for(const r of g.rows)section.append(Paste.el('p',fields[r.field]+'　'+r.value));
   if(!g.rows.length)section.append(Paste.el('p','条件は読み取れませんでした。原文を保存できます。'));
   const details=Paste.el('details','');details.append(Paste.el('summary','原文'),Paste.el('blockquote',g.body));section.append(details);out.append(section)
  }
  return ready();
 },
 async save(batch){
  const id=batch.id||uid(),tripId=TripStore.scope();
  let count=0;
  await changeCase(id,c=>{
   if(!c&&batch.id)throw Error('手配案件を開き直してください。');
   c??={id,tripId,trip:TripStore.catalog().find(t=>t.id===tripId)?.name||'旅行',title:'貼り付けた見積もり',date:'',party:'',people:null,wish:'',vendors:[],booking:null};
   for(const g of batch.groups){const key=x=>Paste.clean(x).toLowerCase();let v=c.vendors.find(v=>key(v.name)===key(g.name));
    if(!v){v={id:uid(),name:g.name,stage:'候補',replies:[]};c.vendors.push(v)}
    if(v.replies.some(r=>r.body===g.body))continue;v.replies.push({body:g.body,files:[],rows:g.rows,source:g.source});if(v.stage==='候補')v.stage='問い合わせ済み';count++;
   }return c});
  await refresh(id);return count?count+'件を比較表に反映しました。':'同じ返信は登録済みです。';
 }});
}
setupReplyPane();

window.refreshPaste=()=>{const panel=$('replyPaste');panel.querySelector('h2').textContent=current?current.title+'の返信を貼り付ける':'届いた返信を貼り付ける';replyPane.update()};
