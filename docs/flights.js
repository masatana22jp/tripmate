// 航空便：予約確認メール（Gmail などからコピーしたもの）の読み取りと、手入力。
// 読み取りはこのブラウザの中だけで行い、メールの本文はどこにも送らない。保存するのは便の情報だけ。
const Flights=(()=>{
 const key=id=>'tripmate:flights:'+id;
 function list(id){try{const v=JSON.parse(localStorage.getItem(key(id))||'[]');return Array.isArray(v)?v:[]}catch{return []}}
 function write(id,items){localStorage.setItem(key(id),JSON.stringify(items))}
 const pad=n=>String(n).padStart(2,'0');
 const MONTHS={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
 // 大文字3文字でも空港コードではない語
 const NOT_IATA=new Set('THE AND FOR YOU JST UTC GMT PST EST CST MST CET PDF VAT TAX FEE USD JPY EUR CLP ARS BRL PEN ANA JAL WWW COM NET APP ETA ETD REF PNR SEAT ROW MON TUE WED THU FRI SAT SUN JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC NEW CAN NOT ALL ONE TWO PER VIA DEP ARR'.split(' '));
 const FLIGHT=/(?<![A-Za-z0-9])([A-Z]{2}|[A-Z][0-9]|[0-9][A-Z])\s?-?([0-9]{1,4})(?![0-9:年月\/])/g;

 function normTime(h,m,ap){h=+h;if(ap){ap=ap.toLowerCase();if(/p/.test(ap)&&h<12)h+=12;if(/a/.test(ap)&&h===12)h=0}return h<24&&+m<60?pad(h)+':'+pad(m):''}
 function times(s){return [...s.matchAll(/(午後|午前)?\s*(?<![0-9])([0-2]?[0-9])[:：]([0-5][0-9])\s*(AM|PM|am|pm|a\.m\.|p\.m\.)?/g)].map(m=>({t:normTime(m[2],m[3],m[4]||(m[1]==='午後'?'pm':m[1]==='午前'?'am':'')),i:m.index})).filter(x=>x.t)}
 function dates(s,year){
  const out=[],add=(y,mo,d,i)=>{y=+y||year;if(!y||mo<1||mo>12||d<1||d>31)return;out.push({d:y+'-'+pad(mo)+'-'+pad(d),i})};
  for(const m of s.matchAll(/(\d{4})\s*[年\/.-]\s*(\d{1,2})\s*[月\/.-]\s*(\d{1,2})日?/g))add(m[1],+m[2],+m[3],m.index);
  for(const m of s.matchAll(/(?<![\d年\/.-])(\d{1,2})月(\d{1,2})日/g))add(0,+m[1],+m[2],m.index);
  for(const m of s.matchAll(/(?<![A-Za-z])(\d{1,2})\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,?\s*(\d{4})?(?!\d)/gi))add(m[3],MONTHS[m[2].slice(0,3).toLowerCase()],+m[1],m.index);
  for(const m of s.matchAll(/(?<![A-Za-z])(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?!\d)(?:st|nd|rd|th)?,?\s*(\d{4})?/gi))add(m[3],MONTHS[m[1].slice(0,3).toLowerCase()],+m[2],m.index);
  return out.sort((a,b)=>a.i-b.i);
 }
 function airports(s){
  const out=[];
  for(const m of s.matchAll(/(?<![A-Za-z])([A-Z]{3})(?![A-Za-z])/g))if(!NOT_IATA.has(m[1]))out.push({a:m[1],i:m.index});
  // 「羽田」「パリ（シャルル・ド・ゴール）」のような日本語の地名：「発」「着」の直前
  for(const m of s.matchAll(/([一-龥ァ-ヴー・]{2,16}(?:[（(][^）)]{1,20}[）)])?)\s*(?:翌日?|\+1)?\s*(?:[0-2]?[0-9][:：][0-5][0-9])?\s*(発|着)/g))out.push({a:m[1],i:m.index,jp:m[2]});
  return out.sort((a,b)=>a.i-b.i);
 }
 const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);

 // 予約確認メールから便を読み取る。確かでない項目は空のまま返し、画面で確認・修正してもらう。
 function parse(text,tripDates=[]){
  const src=String(text||'').normalize('NFKC');
  const year=+(tripDates[0]||'').slice(0,4)||new Date().getFullYear();
  const hits=[...src.matchAll(FLIGHT)].filter(m=>!/^\d+$/.test(m[1]+m[2])&&!/^(AM|PM|NO|TO|ID|OK|JP|US|UK)$/.test(m[1]));
  const found=[];
  const lineStart=i=>src.lastIndexOf('\n',i-1)+1;
  hits.forEach((m,k)=>{
   const start=Math.max(lineStart(m.index),k?hits[k-1].index+hits[k-1][0].length:0),next=hits[k+1]?Math.max(lineStart(hits[k+1].index),m.index+m[0].length):Math.min(src.length,m.index+600);
   const block=src.slice(start,next),before=src.slice(Math.max(0,start-200),start),after=block.slice(m.index-start+m[0].length);
   const t=times(after),ds=dates(block,year),ps=airports(after);
   let dep=ds[0]?.d||dates(before,year).at(-1)?.d||'';
   let arrDate=ds[1]?.d||'';
   if(!arrDate&&dep){const plus=/\+\s?1|翌日|翌\s?\d|next day/i.test(block);arrDate=plus?addDays(dep,1):dep}
   const jpFrom=ps.find(p=>p.jp==='発'),jpTo=ps.find(p=>p.jp==='着'),codes=ps.filter(p=>!p.jp);
   const f={number:m[1]+m[2],date:dep,depTime:t[0]?.t||'',from:jpFrom?.a||codes[0]?.a||'',arrDate,arrTime:t[1]?.t||'',to:jpTo?.a||codes[1]?.a||''};
   // 便名らしさ：日付か時刻か空港のどれかが近くにあること
   if(!f.date||!f.depTime&&!f.from)return;
   if(found.some(x=>x.number===f.number&&x.date===f.date))return;
   found.push(f);
  });
  return found;
 }
 function check(f){
  const issues=[];
  if(!/^[A-Z0-9]{2}\d{1,4}$/.test(f.number))issues.push('便名（例：JL45）');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f.date))issues.push('出発日');
  if(!/^\d{2}:\d{2}$/.test(f.depTime))issues.push('出発時刻');
  if(f.arrTime&&!/^\d{2}:\d{2}$/.test(f.arrTime))issues.push('到着時刻');
  if(f.arrDate&&f.date&&f.arrDate<f.date)issues.push('到着日（出発日より前になっています）');
  return issues;
 }
 function clean(f){
  const s=v=>String(v||'').trim().slice(0,40);
  return {id:f.id||'f-'+Math.random().toString(36).slice(2,10),number:s(f.number).toUpperCase().replace(/[\s-]/g,''),date:s(f.date),depTime:s(f.depTime),from:s(f.from),arrDate:s(f.arrDate)||s(f.date),arrTime:s(f.arrTime),to:s(f.to),source:f.source==='mail'?'mail':'manual'};
 }
 function add(id,f){const c=clean(f),issues=check(c);if(issues.length)throw Error('次を確認してください：'+issues.join('、'));const all=list(id).filter(x=>!(x.number===c.number&&x.date===c.date));all.push(c);all.sort((a,b)=>(a.date+a.depTime).localeCompare(b.date+b.depTime));write(id,all);return c}
 function remove(id,flightId){write(id,list(id).filter(f=>f.id!==flightId))}
 const md=d=>Number(d.slice(5,7))+'/'+Number(d.slice(8));
 // カレンダーの予定にする：出発日に出発、日付が違えば到着日に到着。どちらも「確定」。
 function entries(id){
  const out={};
  for(const f of list(id)){
   const route=[f.from,f.to].filter(Boolean).join(' → '),arr=f.arrTime?(f.arrDate!==f.date?md(f.arrDate)+' ':'')+f.arrTime+'着':'';
   const note=[(f.from?f.from+' ':'')+f.depTime+'発',arr&&(f.to?f.to+' ':'')+arr].filter(Boolean).join(' → ')+(f.source==='mail'?'（予約確認メールから）':'');
   (out[f.date]??=[]).push([f.depTime,'✈ '+f.number+(route?' '+route:''),'確定',note,null,'flight']);
   if(f.arrTime&&f.arrDate&&f.arrDate!==f.date)(out[f.arrDate]??=[]).push([f.arrTime,'✈ '+f.number+(f.to?' '+f.to+'に到着':' 到着'),'確定',note,null,'flight']);
  }
  return out;
 }
 return {list,parse,check,add,remove,entries,key};
})();

// カレンダー画面の「航空便」欄。schedule.js から mountFlights(tripId, 日付一覧, 再描画) で呼ぶ。
function mountFlights(host,tripId,tripDates,onChange){
 const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const status=make('p','','footnote');status.setAttribute('role','status');
 const saved=make('ul','','flightList');
 const FIELDS=[['number','便名','text','JL45'],['date','出発日','date'],['depTime','出発時刻（現地）','time'],['from','出発空港','text','HND'],['arrDate','到着日','date'],['arrTime','到着時刻（現地）','time'],['to','到着空港','text','CDG']];
 function form(f,label,source){
  const box=make('form','','flightForm');box.noValidate=true;
  const inputs={};
  for(const [k,name,type,ph] of FIELDS){const l=make('label',name),i=make('input');i.type=type;i.value=f[k]||'';if(ph)i.placeholder=ph;i.name=k;if(k==='number')i.autocapitalize='characters';l.append(i);box.append(l);inputs[k]=i}
  const msg=make('p','','formMsg');msg.setAttribute('role','status');
  const btn=make('button',label);btn.type='submit';
  box.append(btn,msg);
  box.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value]));v.source=source;
   try{const c=Flights.add(tripId,v);status.textContent=c.number+'（'+c.date+' '+c.depTime+'発）をカレンダーに入れました。';box.remove();if(source==='manual')resetManual();render();onChange(c.date)}catch(err){msg.textContent=err.message}};
  return box;
 }
 function render(){
  const items=Flights.list(tripId);saved.replaceChildren();
  if(!items.length){saved.append(make('li','まだ登録した便はありません。'));return}
  for(const f of items){
   const li=make('li'),b=make('button','削除','quiet');b.type='button';
   b.onclick=()=>{Flights.remove(tripId,f.id);status.textContent=f.number+'を削除しました。';render();onChange(f.date)};
   li.append(make('b',f.number),' '+f.date+' '+f.depTime+'発'+(f.from?'（'+f.from+'）':'')+(f.arrTime?' → '+(f.arrDate!==f.date?f.arrDate.slice(5).replace('-','/')+' ':'')+f.arrTime+'着'+(f.to?'（'+f.to+'）':''):''),b);
   saved.append(li);
  }
 }
 // メールの貼り付け
 const mail=make('textarea');mail.rows=5;mail.placeholder='Gmail などの予約確認メール（eチケット控え）を開き、本文をすべてコピーしてここに貼り付け';mail.setAttribute('aria-label','予約確認メールの本文');
 const results=make('div','','flightResults');
 const read=make('button','メールから便を読み取る','primary');read.type='button';
 read.onclick=()=>{
  results.replaceChildren();const found=Flights.parse(mail.value,tripDates);
  if(!found.length){results.append(make('p','便名（例：JL45）が見つかりませんでした。下の「手入力で追加」から入れてください。','warn'));return}
  results.append(make('p',found.length+'便を読み取りました。内容を確かめて、足りない項目を入れてから保存してください。'));
  found.forEach(f=>results.append(form(f,f.number+' を保存','mail')));
  mail.value='';
 };
 const manual=make('details');manual.append(make('summary','手入力で追加'),make('p','便名・日付・時刻は、予約確認メールや航空会社のアプリに書かれているとおりに入れてください（時刻は各空港の現地時刻）。','footnote'));
 const resetManual=()=>{manual.querySelector('form')?.remove();manual.append(form({date:tripDates[0]||''},'この便を追加','manual'))};resetManual();
 manual.addEventListener('toggle',()=>{if(manual.open&&!manual.querySelector('form'))resetManual()});
 host.replaceChildren(make('h3','航空便'),make('p','予約確認メールを貼り付けると、便名と発着時刻を読み取って「確定」の予定としてカレンダーに入れます。メールはこのブラウザの中で読み取るだけで、どこにも送りません。','footnote'),mail,read,results,manual,make('h4','登録した便'),saved,status);
 render();
 return {render};
}
