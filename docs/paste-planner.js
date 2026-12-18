Paste.pane($('tripPaste'),{title:'どんな旅にしたいですか？',hint:'出発地・行き先・日程・人数と、やりたいことを自由に書いてください。ChatGPTで相談した文章をそのまま貼り付けてもかまいません。',example:'東京から南米へ。2030年6月1日から11日まで、大人2名、予算100万円。滝とタンゴを楽しみたい。',button:'ChatGPTへの依頼文を作る',initial:s.pasteText||'',change:v=>{s.pasteText=v;save()},parse:t=>Paste.plan(t,s.a),
draw(a,out){const labels={origin:'出発地',route:'行き先',start:'出発日',end:'最終日',companions:'同行者',budget:'予算',pace:'ペース'};
 const dl=document.createElement('dl');for(const [k,label] of Object.entries(labels))if(a[k])dl.append(Paste.el('dt',label),Paste.el('dd',a[k]));out.append(dl);
 const missing=['origin','route','start','end'].filter(k=>!a[k]);if(missing.length){out.append(Paste.el('p','文章に追記してください：'+missing.map(k=>labels[k]).join('・')));return false}
 TripStore.dates(a.start,a.end);return true},
async save(a){s.a=a;s.phase='chat';log(a.other,true);save();render();$('form').scrollIntoView({block:'start'})}});

function parsePlanEdits(raw,plan){
 const lines=Paste.clean(raw).split(/\n|。/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length)throw Error('変えたい日と追加する内容を入力してください。');
 return lines.map(line=>{
  const index=line.match(/^(\d+)日目(?:の|は|に|、|[:\s])*/),date=line.match(/^(?:(\d{4})[年/-])?(\d{1,2})[月/-](\d{1,2})日?(?:の|は|に|、|[:\s])*/),short=line.match(/^(\d{1,2})日(?:の|は|に|、|[:\s])*/);
  const matches=index?[plan[+index[1]-1]].filter(Boolean):plan.filter(d=>(date?(!date[1]||+d.date.slice(0,4)===+date[1])&&+d.date.slice(5,7)===+date[2]&&+d.date.slice(8)===+date[3]:short&&+d.date.slice(8)===+short[1]));
  const content=line.slice((index||date||short)?.[0].length||0).trim();if(matches.length!==1||!content)throw Error('日付または「2日目」のように対象日と予定を書いてください。');
  if(/削除|取り消|取消|置き換|変更して|代わりに|キャンセル/.test(content))throw Error('予定を削除・置換するときは「項目別に編集する」から対象を指定してください。');
  return [matches[0],content];
 });
}
