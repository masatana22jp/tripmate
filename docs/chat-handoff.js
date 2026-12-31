// ChatGPT などのチャットAIに旅行案を作ってもらい、その返答を取り込む。
// TripMate は依頼文を作り、返答の形式を確かめるだけで、どこにも通信しない（費用もかからない）。
const ChatHandoff=(()=>{
 const LABEL='チャットAIの提案（貼り付けて取り込み）';
 const KINDS=['outbound','arrival','stay','transfer','return','home'];
 const KIND_JA={出発:'outbound',出発日:'outbound',往路:'outbound',到着:'arrival',到着日:'arrival',滞在:'stay',観光:'stay',移動:'transfer',移動日:'transfer',都市間移動:'transfer',帰路:'return',帰国:'return',復路:'return',帰着:'home',帰宅:'home'};
 const REGION=/^(南米|南アメリカ|北米|ヨーロッパ|アジア|アフリカ|欧州|中南米|東南アジア|中東|オセアニア)$/;
 const jp=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日';

 // ---- 依頼文 ----
 function prompt(a,dates){
  const n=dates.length,line=(label,v)=>v&&String(v).trim()?'- '+label+'：'+String(v).trim().slice(0,600)+'\n':'';
  const booked=(a.booked||[]).length?a.booked.join('、')+'（これらは手配不要）':'';
  return 'あなたは経験豊富な旅行プランナーです。次の条件で、実際に実行できる旅程を作ってください。\n\n'+
  '【旅行条件】\n'+line('出発地',a.origin+(a.transport&&a.transport!=='その他'?'（主な交通手段：'+a.transport+'）':''))+line('行き先',a.route)+
  '- 期間：'+dates[0]+' 〜 '+dates.at(-1)+'（'+n+'日間。初日は出発日、最終日は出発地に帰着する日）\n'+
  line('同行者',a.companions)+line('予算',a.budget)+line('やりたいこと',a.interests)+line('ペース',a.pace)+line('手配済み',booked)+line('現地ツアー',a.tour)+(a.other!==a.interests?line('そのほか',a.other):'')+
  '\n【作り方】\n- 移動時間・時差・乗継を現実的に見積もり、移動日に観光を詰め込まない\n- 実在する都市・名所だけを使う。休業日や季節で行けない場所は避ける（最新情報を確認できる場合は確認する）\n- 便名・価格・空席は断定しない\n- ビザ、高山病、事前予約が必須の施設など、気を付ける点があれば cautions に書く\n'+
  '\n【出力形式】説明は自由に書いてかまいません。最後に、次の形式のJSONを ```json のコードブロックで1つだけ出力してください。days は '+dates[0]+' から '+dates.at(-1)+' まで、1日1件・日付順で全'+n+'件です。\n'+
  '```json\n{"days":[{"date":"'+dates[0]+'","country":"国名","place":"都市名","activities":["具体的な予定（場所と内容）"],"times":["09:30"],"spots":["その予定の主な名所の正式名"],"night":false,"kind":"outbound"}],"cautions":["注意点"]}\n```\n'+
  '- place：その日の宿泊地または主な滞在都市（「南米」のような地域名は不可）\n- activities：その日の予定を1〜4件\n- times：activities と同じ順・同じ件数で、各予定の開始時刻の目安（現地時刻、24時間制の "HH:MM"）。移動時間・営業時間・食事を考えて無理のない時刻にする。決めにくい予定は "午前"・"午後"・"夜" でもよい\n- spots：activities と同じ順・同じ件数で、各予定の主な名所・施設の正式名（日本語版Wikipediaの記事名。なければ現地語か英語の正式名）。名所がない予定（移動・食事など）は ""\n- night：その日の夜を現地の宿で過ごすなら true、機中泊や帰着日は false\n- kind：outbound（出発日）、arrival（到着日）、stay（滞在）、transfer（都市間の移動日）、return（帰路の日）、home（出発地に帰着した日）のどれか\n';
 }

 // ---- 返答の取り込み ----
 // 返答の中からJSONを探す。コードブロックを優先し、なければ本文中の { … } を試す。
 function candidates(text){
  const list=[...text.matchAll(/```(?:json|JSON)?\s*([\s\S]*?)```/g)].map(m=>m[1]).reverse();
  const a=text.indexOf('{'),b=text.lastIndexOf('}');if(a>=0&&b>a)list.push(text.slice(a,b+1));
  const c=text.indexOf('['),d=text.lastIndexOf(']');if(c>=0&&d>c)list.push(text.slice(c,d+1));
  return list;
 }
 // チャットAIがよく出すずれ（全角記号・かぎ括弧の引用符・末尾のカンマ・コメント）を直してから読む。
 function loose(raw){
  const t=raw.replace(/[“”„″]/g,'"').replace(/[‘’]/g,"'").replace(/｛/g,'{').replace(/｝/g,'}').replace(/［/g,'[').replace(/］/g,']').replace(/，/g,',')
   .replace(/^\s*\/\/.*$/gm,'').replace(/,\s*([}\]])/g,'$1');
  return JSON.parse(t);
 }
 // 正しい形ならそのまま読む（文中の “ ” を壊さない）。だめなときだけ直して読む。
 function read(raw){try{return JSON.parse(raw)}catch{return loose(raw)}}
 function isoDate(v,dates){
  const s=String(v??'').trim();let m=s.match(/^(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})日?/);
  if(m)return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  m=s.match(/^(\d{1,2})[/月](\d{1,2})日?/);
  if(m){const md='-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0');return dates.find(d=>d.endsWith(md))||dates[0].slice(0,4)+md}
  return s;
 }
 function bool(v){if(typeof v==='boolean')return v;const s=String(v??'').trim().toLowerCase();if(/^(true|yes|あり|有|はい|宿泊)$/.test(s))return true;if(/^(false|no|なし|無|いいえ|機中泊)$/.test(s))return false;return v}
 function kind(v){const s=String(v??'').trim();return KINDS.includes(s.toLowerCase())?s.toLowerCase():KIND_JA[s]||s}
 // 時刻の目安："9:30"→"09:30"。午前・午後・夜などはそのまま。読めなければ空。
 function timeOf(v){const s=String(v??'').normalize('NFKC').trim();const m=s.match(/^(?:午前|午後)?\s*([0-2]?\d)[:時]([0-5]\d)?/);if(m){let h=+m[1];if(/^午後/.test(s)&&h<12)h+=12;if(h<24)return String(h).padStart(2,'0')+':'+(m[2]||'00')}return /^(早朝|朝|午前|昼|午後|夕方|夜)$/.test(s)?s:''}
 function list(v){return (Array.isArray(v)?v:typeof v==='string'?v.split(/\n|／|;/):[]).map(x=>String(x??'').replace(/^[-・\s]+/,'').trim()).filter(Boolean)}

 // 日ごとの内容を読み取る。期間外・重複は問題として返す。
 function collect(raw,dates){
  const issues=[],byDate=new Map();
  for(const d of raw){
   if(!d||typeof d!=='object')continue;
   const day={date:isoDate(d.date,dates),country:String(d.country??'').trim(),place:String(d.place??d.city??'').trim(),activities:list(d.activities??d.plans),night:bool(d.night),kind:kind(d.kind),spots:(Array.isArray(d.spots)?d.spots:[]).map(x=>String(x??'').trim().slice(0,60)),times:(Array.isArray(d.times)?d.times:[]).map(timeOf)};
   if(!dates.includes(day.date)){issues.push(day.date+' は旅行期間（'+dates[0]+' 〜 '+dates.at(-1)+'）の外です。');continue}
   if(byDate.has(day.date)){issues.push(day.date+' が2件あります。1日1件にしてください。');continue}
   byDate.set(day.date,day);
  }
  return {byDate,issues};
 }
 // 1日分に足りないもの。
 function lacks(day){
  const bad=[];
  if(!day.country)bad.push('country（国名）');
  if(!day.place||REGION.test(day.place))bad.push('place（具体的な都市名）');
  if(!day.activities.length)bad.push('activities（予定）');
  if(typeof day.night!=='boolean')bad.push('night（true か false）');
  if(!KINDS.includes(day.kind))bad.push('kind（'+KINDS.join('／')+' のどれか）');
  return bad;
 }
 // 名所名（写真探し・地図用）と時刻は任意。予定と同じ順で、ある分だけ残す。
 function tidy(src){
  const p={date:src.date,country:src.country,place:src.place,activities:src.activities,night:src.night,kind:src.kind},n=src.activities.length,sp=src.spots.slice(0,n),tm=src.times.slice(0,n);
  if(sp.some(Boolean))p.spots=sp;if(tm.some(Boolean))p.times=tm;return p;
 }
 // 返答を旅程にする。直せない問題はまとめて返し、チャットAIへの修正依頼に使う。
 function parse(text,dates){
  const reply=String(text||'').trim();
  if(!reply)throw problem(['返答が空です。チャットAIの返答をすべて貼り付けてください。'],false);
  let data=null;for(const c of candidates(reply)){try{const v=read(c);if(Array.isArray(v)||Array.isArray(v?.days)){data=v;break}}catch{}}
  if(!data)throw problem(['返答の中に、指定した形式のJSON（"days" を含むもの）が見つかりません。'],true);
  const {byDate,issues}=collect(Array.isArray(data)?data:data.days,dates);
  const missing=dates.filter(d=>!byDate.has(d));
  if(missing.length)issues.push((missing.length>5?missing.slice(0,5).join('、')+' ほか計'+missing.length+'日':missing.join('、'))+' の日がありません。');
  for(const d of dates){
   const day=byDate.get(d);if(!day)continue;const bad=lacks(day);
   if(bad.length)issues.push(d+'：'+bad.join('、')+' を入れてください。');
  }
  if(issues.length)throw problem(issues,true);
  validateRoute(dates.map(d=>byDate.get(d)),dates);
  const plan=dates.map(d=>tidy(byDate.get(d)));
  const cautions=list(Array.isArray(data)?[]:data.cautions).slice(0,8).map(x=>x.slice(0,240));
  return {plan,cautions};
 }
 function problem(issues,fixable){const e=Error(issues.join('\n'));e.issues=issues;e.fixable=fixable;return e}
 function fixPrompt(issues,dates){
  return '先ほどの旅程のJSONに次の問題がありました。内容はそのままで直し、'+dates[0]+' から '+dates.at(-1)+' まで全'+dates.length+'件のJSONを ```json のコードブロックで1つだけ出力してください。\n'+issues.map(x=>'- '+x).join('\n');
 }
 // ---- 修正案（「〇〇したい」→ 2〜3案 → 選ぶ） ----
 // 変わる日だけを返してもらう。返答が短く済み、変えたくない日が勝手に変わらない。
 function revisePrompt(a,plan,wish){
  const line=(label,v)=>v&&String(v).trim()?'- '+label+'：'+String(v).trim().slice(0,600)+'\n':'',first=plan[0].date,last=plan.at(-1).date;
  const now=plan.map(d=>JSON.stringify({date:d.date,country:d.country,place:d.place,activities:d.activities,...(d.times?{times:d.times}:{}),...(d.spots?{spots:d.spots}:{}),night:d.night,kind:d.kind})).join(',\n');
  return 'あなたは経験豊富な旅行プランナーです。今の旅程を、次の希望に合わせて直す案を、方向性の違うもので2〜3個出してください。\n\n【変えたいこと】\n'+String(wish).trim().slice(0,1000)+'\n\n'+
  '【旅行条件】\n'+line('出発地',a.origin)+line('行き先',a.route)+line('同行者',a.companions)+line('予算',a.budget)+line('ペース',a.pace)+line('手配済み',(a.booked||[]).join('、'))+
  '\n【今の旅程】（1日目は '+first+'）\n['+now+']\n\n'+
  '【直し方】\n- 希望に関係する日だけを変え、ほかの日はそのままにする\n- 変えた日の前後で、移動や宿泊のつじつまが合うようにする（合わせるために変わる日も含める）\n- 移動時間・営業時間・休業日を考えて、無理のない予定にする。実在する場所だけを使い、便名・価格・空席は断定しない\n\n'+
  '【出力形式】説明は自由に書いてかまいません。最後に、次の形式のJSONを ```json のコードブロックで1つだけ出力してください。\n'+
  '```json\n{"options":[{"title":"案の短い名前","summary":"何がどう良くなるかを1〜2文で","days":[{"date":"'+first+'","country":"国名","place":"都市名","activities":["予定"],"times":["09:30"],"spots":["名所の正式名"],"night":true,"kind":"stay"}],"cautions":["注意点"]}]}\n```\n'+
  '- options：2〜3個\n- days：変わる日だけ（'+first+' 〜 '+last+' の中）。変わる日は、変えない予定も含めてその日の全部の予定を書く\n- times・spots：activities と同じ順・同じ件数。時刻は現地時刻の "HH:MM" か "午前"・"午後"・"夜"。名所がない予定は ""\n- night：その日の夜を現地の宿で過ごすなら true、機中泊や帰着日は false\n- kind：outbound（出発日）、arrival（到着日）、stay（滞在）、transfer（都市間の移動日）、return（帰路の日）、home（帰着した日）のどれか\n';
 }
 const same=(x,y)=>JSON.stringify([x.country,x.place,x.activities,x.times||[]])===JSON.stringify([y.country,y.place,y.activities,y.times||[]]);
 // 返答から案を読み取る。読めた案は選べるようにし、読めない案だけを skipped に数える。
 function parseOptions(text,plan){
  const reply=String(text||'').trim(),dates=plan.map(d=>d.date);
  if(!reply)throw problem(['ChatGPTの返答を貼り付けてください。'],false);
  let raw=null;
  for(const c of candidates(reply)){try{const v=read(c);if(Array.isArray(v?.options)){raw=v.options;break}if(Array.isArray(v?.days)){raw=[v];break}if(Array.isArray(v)&&v.some(x=>Array.isArray(x?.days))){raw=v;break}}catch{}}
  if(!raw)throw problem(['指定した形式のJSON（"options" を含むもの）が見つかりません。'],true);
  const options=[],issues=[];
  raw.slice(0,5).forEach((o,k)=>{
   const name='案'+(k+1),r=collect(Array.isArray(o?.days)?o.days:[],dates),bad=[...r.issues];
   for(const [d,day] of r.byDate){const l=lacks(day);if(l.length)bad.push(d+'：'+l.join('、')+' を入れてください。')}
   if(bad.length){issues.push(...bad.map(x=>name+'の '+x));return}
   const next=plan.map(d=>r.byDate.has(d.date)?tidy(r.byDate.get(d.date)):d),changed=next.filter((d,i)=>!same(d,plan[i])).map(d=>d.date);
   if(!changed.length){issues.push(name+'：今の旅程から変わっている日がありません。');return}
   options.push({title:String(o.title||name).trim().slice(0,60),summary:String(o.summary||'').trim().slice(0,300),plan:next,changed,cautions:list(o.cautions).slice(0,8).map(x=>x.slice(0,240))});
  });
  if(!options.length)throw problem(issues.length?issues:['options に案が入っていません。'],true);
  return {options,skipped:raw.slice(0,5).length-options.length};
 }
 function fixOptionsPrompt(issues){
  return '先ほどの修正案のJSONに次の問題がありました。内容はそのままで直し、2〜3案を "options" に入れたJSONを ```json のコードブロックで1つだけ出力してください。\n'+issues.map(x=>'- '+x).join('\n');
 }
 return {LABEL,prompt,parse,fixPrompt,jp,revisePrompt,parseOptions,fixOptionsPrompt};
})();

// コピー：クリップボードが使えないときは、選択状態にして手動コピーを案内する。
async function copyText(area,button,note){
 const label=button.textContent;
 try{await navigator.clipboard.writeText(area.value);button.textContent='コピーしました'}
 catch{area.focus();area.select();let ok=false;try{ok=document.execCommand('copy')}catch{}button.textContent=ok?'コピーしました':'選択しました';if(!ok&&note)note.textContent='選択した文章を手動でコピーしてください（長押しまたは Ctrl+C）。'}
 setTimeout(()=>{button.textContent=label},1800);
}

// 作成画面の「チャットAIで作る」段階。create.js の $, make, btn, s, save, render, log を使う。
function showChatHandoff(){
 const dates=TripStore.dates(s.a.start,s.a.end),box=$('inputs');
 $('step').textContent='ChatGPTで旅行案を作る';$('prompt').textContent='ChatGPTに旅行案を作ってもらい、返答を貼り付けます';
 const part=(title,text)=>{const sec=make('section','');sec.className='handoff';sec.append(make('h3',title));if(text)sec.append(make('p',text));box.append(sec);return sec};
 const area=(value,label,readonly)=>{const t=document.createElement('textarea');t.value=value;t.readOnly=!!readonly;t.setAttribute('aria-label',label);return t};
 const tool=(label,fn,primary)=>{const b=make('button',label);b.type='button';b.onclick=fn;if(primary)b.className='primary';return b};

 const one=part('1. 依頼文をコピーして、ChatGPTに貼り付ける','旅の希望と、TripMateに取り込むための書き方の指定が入っています。ClaudeやGeminiでも使えます。');
 const ask=area(ChatHandoff.prompt(s.a,dates),'チャットAIへの依頼文',true);ask.rows=8;
 const note=make('p','');note.className='footnote';note.setAttribute('role','status');
 const row=make('div','');row.className='row';
 const open=make('a','ChatGPTを開く');open.href='https://chatgpt.com/';open.target='_blank';open.rel='noopener noreferrer';
 row.append(tool('依頼文をコピー',e=>copyText(ask,e.currentTarget,note),true),open);
 one.append(ask,row,note);

 const two=part('2. ChatGPTの返答をそのまま貼り付ける','返答の全文をコピーして貼り付けてください（説明の文章ごとでかまいません）。旅程の部分を読み取ります。イメージと違ったら、ChatGPTと相談して直してもらい、新しい返答を貼り直してください。');
 const reply=area(s.chatReply||'','チャットAIの返答');reply.rows=8;reply.placeholder='ここにチャットAIの返答を貼り付け';
 reply.oninput=()=>{s.chatReply=reply.value;save()};
 const result=make('div','');result.className='handoffResult';
 two.append(reply,tool('旅行案に取り込む',()=>{
  result.replaceChildren();
  try{
   const {plan,cautions}=ChatHandoff.parse(reply.value,dates);
   s.plan=plan;s.cautions=cautions;s.method=ChatHandoff.LABEL;s.generation=2;s.phase='review';delete s.chatReply;delete s.revise;delete s.undo;
   log('チャットAIの返答から旅行案を取り込みました（'+plan.length+'日分）。');save();render();$('plan').scrollIntoView({block:'start'});
  }catch(e){
   const issues=e.issues||[e.message];
   result.append(make('strong','取り込めませんでした'));const ul=make('ul','');issues.forEach(x=>ul.append(make('li',x)));result.append(ul);
   if(e.fixable){
    result.append(make('p','次の文章をチャットAIに送ると、直した形式で出し直してもらえます。返ってきた返答を、上の欄に貼り直してください。'));
    const fix=area(ChatHandoff.fixPrompt(issues,dates),'チャットAIへの修正依頼',true);fix.rows=4;
    const fnote=make('p','');fnote.className='footnote';
    result.append(fix,tool('修正依頼をコピー',ev=>copyText(fix,ev.currentTarget,fnote)),fnote);
   }
  }
 },true),result);

 btn(s.plan.length?'元の旅行案に戻る':'旅の希望を書き直す',()=>{s.phase=s.plan.length?'review':'questions';if(!s.plan.length)s.step=0;save();render()});
}
