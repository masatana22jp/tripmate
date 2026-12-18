const Paste=(()=>{
 const el=(tag,t)=>Object.assign(document.createElement(tag),{textContent:t});
 const clean=s=>s.normalize('NFKC').trim();
 function date(y,m,d){
  const v=[y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-'),dt=new Date(v+'T12:00:00Z');
  if(!Number.isFinite(+dt)||dt.toISOString().slice(0,10)!==v)throw Error('日付を確認してください（'+v+'）。');return v;
 }
 function firstDate(s,year){
  const m=s.match(/(?<!\d)(?:(\d{4})[年./-]\s*)?(\d{1,2})[月./-]\s*(\d{1,2})(?:日)?(?!\d)/);
  return m&&{date:date(m[1]||year,+m[2],+m[3]),year:m[1],text:m[0],end:m.index+m[0].length};
 }
 function plan(text,base={}){
  const s=clean(text),a={...base},label=k=>s.match(new RegExp('(?:^|[、。\\n;])\\s*(?:'+k+')\\s*:\\s*([^、。\\n;]+)'))?.[1]?.trim();
  a.origin=label('出発地')||s.match(/([一-龯ぁ-んァ-ヶーA-Za-z]{1,14})(?:から出発|を出発|発(?:で|の|[、。\s]|$)|から)/)?.[1]||a.origin;
  const part=a.origin?s.replace(a.origin,''):s;
  const places=[...Object.keys(RouteGuide.places),'南米','南アメリカ','ヨーロッパ','欧州','東南アジア','イースター島','アルゼンチン','ブラジル','ペルー','チリ','イタリア','タイ','日本','フランス','ベルギー','オランダ'];
  const names=[...new Set(part.match(new RegExp(places.sort((a,b)=>b.length-a.length).join('|'),'g'))||[])],cities=names.filter(n=>RouteGuide.places[n]||n==='イースター島');
  a.route=label('行き先|目的地|旅行先')||(cities.length?cities:names).join('→')||part.match(/(?:から|目的地は|行き先は)\s*([ァ-ヶー一-龯]{2,18})(?:へ|に旅行)/)?.[1]||a.route;
  const d=firstDate(s,new Date().getFullYear());
  if(d){a.start=d.date;const rest=s.slice(d.end),end=firstDate(rest,+a.start.slice(0,4)),same=rest.match(/^\s*(?:から|[~〜–—-])\s*(\d{1,2})(?:日|(?=\s|[、。]|$))/),length=s.match(/(\d+)泊(?:\s*(\d+)日)?|(\d+)日間/);
   if(end){a.end=end.date;if(!end.year&&a.end<a.start)a.end=date(+a.end.slice(0,4)+1,+a.end.slice(5,7),+a.end.slice(8))}
   else if(same)a.end=date(+a.start.slice(0,4),+a.start.slice(5,7),+same[1]);
   else if(length)a.end=new Date(Date.parse(a.start+'T00:00:00Z')+(Number(length[2]||length[3]||+length[1]+1)-1)*86400000).toISOString().slice(0,10);
   else if(/日帰り/.test(s))a.end=a.start;
  }
  a.companions=label('人数|同行者')||s.match(/(?:大人|子供|子ども)?\d+\s*[名人]/g)?.join('・')||(/一人旅|ひとり旅/.test(s)?'1名':a.companions)||'人数未定';
  a.budget=label('予算')||s.match(/[\d,.]+\s*万?円|(?:USD|US\$)\s*[\d,.]+/i)?.[0]||a.budget||'未定';
  a.interests=s;a.other=s;a.pace=/ゆっくり|ゆったり|のんびり|長時間移動/.test(s)?'ゆったり':a.pace||'バランスよく';
  a.transport=/鉄道|新幹線|車で/.test(s)?'鉄道・車':/飛行機|航空券|フライト/.test(s)?'飛行機':a.transport||'その他';
  a.booked=[...new Set([...(a.booked||[]),...['ホテル','航空券','都市間移動','ツアー'].filter(k=>new RegExp(k+'(?:は|を|が)?(?:予約済|発券済|手配済)').test(s))])];
  a.wantTour=/ツアー(?:は)?(?:不要|なし)/.test(s)?false:/ガイド|ツアー/.test(s)||!!a.wantTour;return a;
 }
 function notes(text,ref){
  let day=ref;const rows=[];
  for(let line of clean(text).split(/\n|。/).map(x=>x.replace(/^\s*[-*・]\s*/,'').trim()).filter(Boolean)){
   const d=firstDate(line,+day.slice(0,4));if(d){day=d.date;line=line.replace(d.text,'').trim()}
   if(!line)continue;
   const m=line.match(/(午前|午後)?\s*(\d{1,2})(?::(\d{2})|時(?:(\d{1,2})分|半)?)/);let time='';
   if(m){let h=+m[2],min=+(m[3]||m[4]||(m[0].includes('半')?30:0));if(m[1]==='午後'&&h<12)h+=12;if(m[1]==='午前'&&h===12)h=0;if(h>23||min>59)throw Error('時刻を確認してください。');time=String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');line=line.replace(m[0],'').replace(/^\s*(?:に|から)\s*/,'').trim()}
   if(!line)throw Error('予定の内容も追記してください。');rows.push({date:day,time,title:line});
  }
  return rows;
 }
 function pane(host,{title,hint,example,button,parse,draw,save,initial='',change}){
  const box=el('textarea',''),view=el('div',''),go=el('button',button),msg=el('p','');
  box.rows=3;box.maxLength=24000;box.value=initial;box.placeholder=example;box.setAttribute('aria-label',title);
  msg.setAttribute('role','status');view.className='pasteView';host.classList.add('pastePane');go.type='button';go.className='primary';
  host.append(el('h2',title),el('p',hint),box,view,go,msg);
  let data,busy=false;
  function update(){view.replaceChildren();msg.textContent='';data=null;go.disabled=true;if(!box.value.trim())return;
   try{data=parse(box.value);go.disabled=!draw(data,view,()=>{go.disabled=!data.ready})}catch(e){msg.textContent=e.message}}
  box.oninput=()=>{change?.(box.value);update()};
  go.onclick=async()=>{if(!data||busy)return;busy=true;box.readOnly=true;go.disabled=true;try{const reply=await save(data);box.value='';change?.('');update();msg.textContent=reply||''}catch(e){msg.textContent=e.message;go.disabled=false}finally{busy=false;box.readOnly=false}};
  update();return {box,update};
 }
 return {plan,notes,pane,el,clean};
})();
