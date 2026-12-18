const byId=id=>document.getElementById(id);
const DAY=86400000;
function utc(date){return new Date(date+'T00:00:00Z')}
function iso(date){return date.toISOString().slice(0,10)}
function shift(date,offset){return iso(new Date(+utc(date)+offset*DAY))}
function localDay(instant,zone){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant);
 const part=name=>parts.find(p=>p.type===name).value;
 return [part('year'),part('month'),part('day')].join('-');
}
function nextDayChange(now,zone){
 const today=localDay(now,zone);let low=now,high=now+30*3600000;
 while(high-low>1){const mid=Math.floor((low+high)/2);if(localDay(mid,zone)===today)low=mid;else high=mid}
 return high;
}
function detailMode(date,today){return date<=shift(today,2)}
function load(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const tripId=TripStore.scope(),userTrip=TripStore.read(tripId),legacy=tripId===TripStore.legacy;
if(!legacy&&!userTrip)location.replace('index.html');
const tripDays=legacy?itinerary:Object.fromEntries((userTrip?.days||[]).map(d=>[d.date,{place:[d.country,d.place].filter(Boolean).join(' ／ '),overview:d.kind==='transfer'?'移動と到着後の過ごし方':'旅行計画で選んだ予定',events:d.activities.map((a,i)=>{const spot=d.spots?.[i]||'',tm=d.times?.[i]||'',clock=/^\d{2}:\d{2}$/.test(tm)?tm:'';return [clock,a,tm?'目安':'計画','','','',spot?spot+' '+(d.place||''):'',clock?'':tm,spot]})}]));
const selector=byId('tripSwitch');for(const t of TripStore.catalog())selector.add(new Option(t.name,t.id));selector.value=tripId;
selector.onchange=()=>location.assign(TripStore.url('schedule.html',selector.value,TripStore.read(selector.value)?.days[0].date));
byId('todoLink').href=TripStore.url('todo.html',tripId);
if(userTrip){const edit=document.createElement('a');edit.textContent='同じ回答から別案を作る';edit.href='create.html?from='+encodeURIComponent(userTrip.id);byId('tripSwitch').parentElement.after(edit);byId('tripName').textContent=userTrip.name;document.querySelector('.destinations').hidden=true;document.querySelector('.destinations').style.display='none'}
const pref='tripmate-schedule-zone',storage='tripmate-calendar-events'+(legacy?'':':'+tripId);
const locations={'America/La_Paz':'ボリビア','America/Santiago':'チリ本土','Pacific/Easter':'イースター島','America/Asuncion':'パラグアイ','America/Argentina/Buenos_Aires':'アルゼンチン','America/Sao_Paulo':'ブラジル','Asia/Tokyo':'日本'};
const zones=byId('zone');
for(const [id,name] of Object.entries(locations))zones.add(new Option(name,id));
zones.value=load(pref,'auto');if(!zones.value)zones.value='auto';
function zone(){return zones.value==='auto'?Intl.DateTimeFormat().resolvedOptions().timeZone:zones.value}
let custom=load(storage,{}),today=localDay(Date.now(),zone()),selected=userTrip?.days[0].date||(legacy?demoStart:today),month=selected.slice(0,7),timer;
let bookings={},flightEntries=Flights.entries(tripId),decisionEntries=TodoState.entries(tripId);
const linkedDate=new URLSearchParams(location.search).get('date');
if(/^\d{4}-\d{2}-\d{2}$/.test(linkedDate)&&Number.isFinite(+utc(linkedDate))){selected=linkedDate;month=selected.slice(0,7)}
async function reloadBookings(){try{bookings=calendarBookings((await allCases()).filter(c=>(c.tripId||TripStore.legacy)===tripId));draw()}catch{byId('notice').textContent='手配案件を読み込めませんでした。'}}
window.addEventListener('pageshow',reloadBookings);window.addEventListener('focus',reloadBookings);
window.addEventListener('storage',e=>{if(e.key==='tripmate-case-update')reloadBookings()});
reloadBookings();
function element(tag,value){const el=document.createElement(tag);el.textContent=value;return el}
function choose(date){selected=date;window.refreshAgendaPaste?.();month=date.slice(0,7);byId('notice').textContent='';draw()}
function dateLabel(date,options){return utc(date).toLocaleDateString('ja-JP',{timeZone:'UTC',...options})}
let expandedDay=new URLSearchParams(location.search).get('view')==='guide'?selected:null;
function draw(){
 TodoUI.draw(byId('dayTasks'),tripId,selected,true,()=>{decisionEntries=TodoState.entries(tripId);flightEntries=Flights.entries(tripId);draw()});TodoUI.status(byId('tripStatus'),tripId);
 byId('zoneLabel').textContent=zone();
 const quick=byId('quick');quick.replaceChildren();
 ['今日','明日','明後日'].forEach((name,i)=>{const date=shift(today,i),button=element('button',name+' '+dateLabel(date,{month:'numeric',day:'numeric'}));button.setAttribute('aria-pressed',date===selected);button.onclick=()=>choose(date);quick.append(button)});
 const start=month+'-01',calendar=byId('calendar');calendar.replaceChildren();
 byId('month').textContent=dateLabel(start,{year:'numeric',month:'long'});
 for(const name of '月火水木金土日')calendar.append(element('span',name));
 for(let i=0;i<(utc(start).getUTCDay()+6)%7;i++)calendar.append(element('span',''));
 for(let date=start;date.startsWith(month);date=shift(date,1)){
  const button=element('button',String(+date.slice(-2))),has=Boolean(tripDays[date]||custom[date]?.length||bookings[date]?.length||flightEntries[date]?.length||decisionEntries[date]?.length);
  button.classList.toggle('has',has);button.setAttribute('aria-pressed',date===selected);button.setAttribute('aria-label',date+(has?' 予定あり':''));if(date===today)button.setAttribute('aria-current','date');
  button.onclick=()=>choose(date);calendar.append(button);
 }
 const plan=tripDays[selected],near=detailMode(selected,today),detail=near||expandedDay===selected;
 const density=byId("density");density.hidden=near;density.textContent=detail?"概要に戻す":"時間別に見る";density.onclick=()=>{expandedDay=detail?null:selected;draw()};
 byId('day').textContent=dateLabel(selected,{month:'long',day:'numeric',weekday:'long'});
 byId('mode').textContent=detail?'時間別の予定':'大まかな予定';
 byId('place').textContent=plan?.place??'';
 const agenda=byId('agenda');agenda.replaceChildren();
 if(plan)agenda.append(element('p',plan.overview));
 const added=[...(custom[selected]??[]),...(bookings[selected]??[]),...(flightEntries[selected]??[]),...(decisionEntries[selected]??[])];
 const base=plan?.events?.length?plan.events:plan?[['',plan.place+'での予定','予定',plan.overview]]:[];
 const entries=[...base];
 for(const extra of added){
  const insert=extra[0]?entries.findIndex(row=>/^\d{2}:/.test(row[0])&&row[0]>extra[0]):-1;
  if(insert<0)entries.push(extra);else entries.splice(insert,0,extra);
 }
 entries.forEach(entry=>agenda.append(visualCard(entry,detail,plan?.place)));
 if(legacy&&guidedDays[selected]){
  const nav=element('nav','');nav.className='islandDays';
  for(const date of Object.keys(guidedDays).sort()){const btn=element('button',dateLabel(date,{month:'numeric',day:'numeric'}));btn.setAttribute('aria-pressed',selected===date);btn.onclick=()=>choose(date);nav.append(btn)}
  agenda.append(nav);
 }
 if(!plan&&!added.length)agenda.append(element('p','この日の予定はまだ登録されていません。'));
 else if(detail&&!entries.length)agenda.append(element('small','時刻が決まったら、この日に予定を追加できます。'));
}
// 名所の写真の切替。既定はオン。
{const op=byId('onlinePhotos');if(op){op.checked=PhotoMatch.enabled();op.onchange=()=>{PhotoMatch.setEnabled(op.checked);byId('photoStatus').textContent=op.checked?'写真を探しています。見つからない予定はイラストのままです。':'';draw()}}}
window.onlinePhotoError=()=>{byId('photoStatus').textContent='写真のサイト（Wikipedia）に接続できなかったため、手元の写真とイラストを表示しています。'};
function browse(offset){const date=utc(month+'-01');date.setUTCMonth(date.getUTCMonth()+offset);month=iso(date).slice(0,7);draw()}
byId('prev').onclick=()=>browse(-1);byId('next').onclick=()=>browse(1);
function refresh(){
 clearTimeout(timer);
 const now=Date.now(),updated=localDay(now,zone());
 if(updated!==today){if(selected===today){selected=updated;month=updated.slice(0,7)}today=updated}
 draw();timer=setTimeout(refresh,Math.max(1,nextDayChange(now,zone())-Date.now()));
}
zones.onchange=()=>{try{localStorage.setItem(pref,JSON.stringify(zones.value))}catch{}refresh()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});window.addEventListener('pageshow',refresh);window.addEventListener('focus',refresh);
window.addEventListener('storage',event=>{if(event.key?.startsWith('tripmate:'))draw();if(event.key===storage){custom=load(storage,{});draw()}if(event.key===Flights.key(tripId)||event.key===TodoState.key(tripId)){flightEntries=Flights.entries(tripId);decisionEntries=TodoState.entries(tripId);draw()}});
byId('form').onsubmit=e=>{
 e.preventDefault();const title=byId('title').value.trim();if(!title)return;
 const latest=load(storage,{});latest[selected]=[...(latest[selected]??[]),[byId('time').value,title,byId('status').value,'追加した予定',null,byId('eventImage').value]];
 try{localStorage.setItem(storage,JSON.stringify(latest));custom=latest;e.target.reset();draw();byId('notice').textContent='追加しました。'}catch{byId('notice').textContent='保存できませんでした。ブラウザの設定を確認してください。'}
};
refresh();

const pasteSchedule=mountAgenda(false,()=>selected,(date,data)=>{custom=data;choose(date)});window.refreshAgendaPaste=()=>pasteSchedule.update();

if(TripStore.catalog().length<2)byId('switchLabel').hidden=true;
