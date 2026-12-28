// 旅行案の修正画面。「〇〇したい」と書く → ChatGPTが2〜3案 → 選ぶ。create.js の $, make, btn, s, save, render, log を使う。
const REVISE_HINTS=['もっとゆったりしたい','移動を減らしたい','食事をもっと楽しみたい','費用を抑えたい','雨でも楽しめるようにしたい'];
const reviseButton=(label,fn,cls)=>{const b=make('button',label);b.type='button';b.onclick=fn;if(cls)b.className=cls;return b};
const reviseArea=(value,label,rows,readonly)=>{const t=document.createElement('textarea');t.value=value;t.rows=rows;t.readOnly=!!readonly;t.setAttribute('aria-label',label);return t};

// 修正画面の一番上：変えたいことを書く欄。
function showReviseWish(box){
 const rv=s.revise||(s.revise={wish:''}),sec=make('section','');sec.className='wish';
 const text=reviseArea(rv.wish||'','変えたいこと',3);text.placeholder='例：3日目をもっとのんびりにしたい';
 text.oninput=()=>{rv.wish=text.value;save()};
 const hints=make('div','');hints.className='hints';
 for(const h of REVISE_HINTS)hints.append(reviseButton(h,()=>{if(!text.value.includes(h))text.value=(text.value.trim()?text.value.trim()+'\n':'')+h;rv.wish=text.value;save()}));
 const msg=make('p','');msg.className='formMsg';msg.setAttribute('role','status');
 sec.append(make('p','「〇〇したい」と書くだけで、ChatGPTが2〜3案を考えます。日を決めずに書いてもかまいません。'),text,hints,
  reviseButton('修正案を出してもらう',()=>{if(!text.value.trim()){msg.textContent='変えたいことを書くか、下の例から選んでください。';text.focus();return}
   s.revise={wish:text.value.trim()};s.phase='revise';save();render();$('form').scrollIntoView({block:'start'})},'primary'),msg);
 if(s.undo){const u=reviseButton('修正案を選ぶ前に戻す',()=>{s.plan=s.undo.plan;s.cautions=s.undo.cautions;delete s.undo;log('修正案を選ぶ前の旅行案に戻しました。');save();render();$('plan').scrollIntoView({block:'start'})});u.className='undo';sec.append(u)}
 box.append(sec);
}

// 依頼文のコピー → 返答の貼り付け → 案を選ぶ。
function showRevise(){
 const rv=s.revise||(s.revise={wish:''}),box=$('inputs');$('plan').hidden=true;
 $('step').textContent='旅行案の修正';$('prompt').textContent='修正案を選ぶ';
 const quote=make('p','変えたいこと：'+rv.wish);quote.className='wishQuote';box.append(quote);
 const part=(title,text)=>{const sec=make('section','');sec.className='handoff';sec.append(make('h3',title),make('p',text));box.append(sec);return sec};
 const one=part('1. 依頼文をコピーして、ChatGPTに貼り付ける','今の旅行案と、変えたいことが入っています。');
 const ask=reviseArea(ChatHandoff.revisePrompt(s.a,s.plan,rv.wish),'修正の依頼文',4,true),note=make('p','');note.className='footnote';note.setAttribute('role','status');
 const row=make('div','');row.className='row';const open=make('a','ChatGPTを開く');open.href='https://chatgpt.com/';open.target='_blank';open.rel='noopener noreferrer';
 row.append(reviseButton('依頼文をコピー',e=>copyText(ask,e.currentTarget,note),'primary'),open);one.append(ask,row,note);
 const two=part('2. ChatGPTの返答をそのまま貼り付ける','返答の全文を貼り付けると、案を選べるように並べます。');
 const reply=reviseArea(rv.reply||'','修正案の返答',4);reply.placeholder='ここにChatGPTの返答を貼り付け';
 const result=make('div','');result.className='options';result.setAttribute('aria-live','polite');
 reply.oninput=()=>{rv.reply=reply.value;rv.shown=false;save()};
 function show(){
  result.replaceChildren();
  let r;try{r=ChatHandoff.parseOptions(reply.value,s.plan)}catch(e){
   const bad=make('div','');bad.className='handoffResult';bad.append(make('strong',e.fixable?'修正案をうまく読み取れませんでした':e.message));
   if(e.fixable){const fix=reviseArea(ChatHandoff.fixOptionsPrompt(e.issues||[e.message]),'修正案の出し直しの依頼',3,true),n=make('p','');n.className='footnote';bad.append(make('p','次の文章をChatGPTに送ると、出し直してもらえます。新しい返答を上の欄に貼り直してください。'),fix,reviseButton('出し直しの依頼をコピー',ev=>copyText(fix,ev.currentTarget,n)),n)}
   result.append(bad);return false}
  result.append(make('h3','3. 気に入った案を選ぶ'));
  if(r.skipped)result.append(make('p','ほかに'+r.skipped+'案ありましたが、内容が足りず読み取れませんでした。'));
  r.options.forEach((o,k)=>{
   const card=make('article','');card.className='option';card.append(make('h4','案'+(k+1)+'　'+o.title));if(o.summary)card.append(make('p',o.summary));
   for(const date of o.changed){const i=s.plan.findIndex(d=>d.date===date),d=o.plan[i],old=s.plan[i],day=make('div','');day.className='optionDay';
    day.append(make('b',(i+1)+'日目（'+ChatHandoff.jp(date)+'）　'+d.place));const ul=make('ul','');d.activities.forEach((x,j)=>{const li=make('li',(d.times?.[j]?d.times[j].replace(/^0/,'')+'　':'')+x);if(!old.activities.includes(x)){li.className='new';li.append(make('span','変更'))}ul.append(li)});day.append(ul);
    const gone=old.activities.filter(x=>!d.activities.includes(x));if(gone.length){const g=make('p','なくなる予定：'+gone.join('、'));g.className='gone';day.append(g)}card.append(day)}
   if(o.cautions.length)card.append(make('p','注意：'+o.cautions.join(' ／ ')));
   card.append(reviseButton('この案にする',()=>{s.undo=structuredClone({plan:s.plan,cautions:s.cautions||[]});s.plan=o.plan;s.cautions=[...new Set([...o.cautions,...(s.cautions||[])])].slice(0,8);log(rv.wish,true);log('「'+o.title+'」に変えました（'+o.changed.length+'日分）。ほかの日はそのままです。');delete s.revise;s.phase='review';save();render();$('plan').scrollIntoView({block:'start'})},'primary'));
   result.append(card);
  });
  return true;
 }
 two.append(reply,reviseButton('案を並べて見る',()=>{rv.shown=show();save();result.scrollIntoView({block:'start'})},'primary'));box.append(result);
 if(rv.shown)show();
 btn('変えたいことを書き直す',()=>{s.phase='review';save();render();$('form').scrollIntoView({block:'start'})});
}
