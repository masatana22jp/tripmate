const Arrangement = (() => {
 const cities = ['Buenos Aires','Puerto Iguazú','Foz do Iguaçu','Rio de Janeiro','Lima','Cusco','Ollantaytambo','Santiago','Hanga Roa','Kyoto','Osaka','Tokyo','Paris','Brussels','Amsterdam','Rome','Florence','Bangkok','Chiang Mai'];
 const english = Object.fromEntries(Object.keys(placeVendors).map((c,i)=>[c,cities[i]]));
 const kindOf = t => {
  const s=t.title;
  if(/入場券|チケット/.test(s))return 'チケット';
  if(/ショー|公演/.test(s))return '公演';
  if(/ホテル|宿泊/.test(s)&&!/送迎|空港から/.test(s))return 'ホテル';
  if(/送迎/.test(s))return '送迎';
  if(/航空券|フライト/.test(s))return '航空券';
  if(/ツアー|ガイド/.test(s))return 'ツアー';
  return t.kind||'その他';
 };
 const map=(name,place)=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name+' '+place);
 const special={
  '送迎':[['Nomades','空港シャトル。乗合・往復の条件を確認','https://www.nomades.com/en/easter-island/airport-shuttle-id1720'],['Easter Island Turism','マタベリ空港の往復送迎','https://www.turismeasterisland.com/servicios'],['Tahai Loft','宿の送迎。宿泊者の利用条件を確認']],
  '公演':[['Kari Kari','生演奏とラパ・ヌイのダンス','https://www.karikari.cl/en'],["Te Ra’ai",'伝統料理とダンスの夕べ','https://www.easterisland.travel/things-to-do/shows/book-te-raai/'],['Vai Te Mihi','海沿いの会場で観る公演','https://www.easterisland.travel/things-to-do/shows/']],
  'チケット':[['Rapa Nui National Park','入園券の公式購入窓口','https://www.rapanuinationalpark.com/'],['Uku Rapa Nui','認定ガイドと訪問日・入園券の条件を相談'],['Easter Island Travel','ガイド付き見学と入園条件の相談','https://www.easterisland.travel/']]
 };
 const searches={
  'ホテル':[['Booking.com','宿泊施設を探す','https://www.booking.com/'],['Expedia','宿泊施設を探す','https://www.expedia.com/'],['Agoda','宿泊施設を探す','https://www.agoda.com/']],
  '航空券':[['Google Flights','運航便・航空会社を探す','https://www.google.com/travel/flights'],['Skyscanner','運賃を比較する','https://www.skyscanner.com/'],['Expedia','航空券の手配窓口','https://www.expedia.com/Flights']],
  '都市間移動':[['Rome2Rio','経路と運行会社を調べる','https://www.rome2rio.com/'],['Bookaway','交通機関の手配窓口','https://www.bookaway.com/'],['Omio','交通機関の手配窓口','https://www.omio.com/']],
  'その他':[['GetYourGuide','現地体験の手配窓口','https://www.getyourguide.com/'],['Viator','ガイド付き体験の手配窓口','https://www.viator.com/'],['Civitatis','現地ツアーの手配窓口','https://www.civitatis.com/']]
 };
 function choices(place,kind){
  let rows,channel=false;
  if(place==='ハンガロア'&&special[kind]) rows=special[kind];
  else if(placeVendors[place]?.[kind]) rows=placeVendors[place][kind].map(v=>[v.name.trim(),v.address,v.website]);
  else{rows=searches[kind]||searches['その他'];channel=true}
  return [...new Map(rows.map(row=>[row[0],row])).values()].slice(0,4).map(([name,reason,url])=>({id:crypto.randomUUID(),name,reason,url:url||map(name,english[place]||place),channel,stage:'候補',replies:[]}));
 }
 function cityName(raw){const s=(raw||'').split('→').at(-1).trim();return s.includes('イースター島')?'ハンガロア':Object.keys(placeVendors).find(c=>s.includes(c))||s}
 function fromTask(id,t){
  const tripId=TripStore.scope(),trip=TripStore.read(tripId),day=trip?.days.find(d=>d.date===t.date);
  const place=cityName(day?.place||itinerary[t.date]?.place||trip?.answers.route),kind=kindOf(t);
  const party=trip?.answers?.companions||(!trip?'大人2名':'');
  const norm=party.normalize('NFKC');const counts=[...norm.matchAll(/(\d+)\s*(?:人|名)/g)];
  const people=counts.length?counts.reduce((sum,m)=>sum+Number(m[1]),0):/一人|ひとり/.test(norm)?1:null;
  const nights=kind==='ホテル'&&day?trip.days.slice(trip.days.indexOf(day)).find(d=>d.date>t.date&&(d.place!==day.place||d.night===false))?.date:'';
  return {id,taskId:t.id,tripId,trip:trip?.name||'サンプル：イースター島',title:t.title,date:t.date,people,party,place,kind,checkout:nights,wish:trip?.answers.other||'',vendors:choices(place,kind),booking:null};
 }
 const detail={
  'ホテル':'Is a room available? Please specify the room and bed type, breakfast, taxes, and cancellation deadline.',
  'ツアー':'Could you share the itinerary, duration, guide language, entrance fees, lunch, and pickup arrangements?',
  '送迎':'Could you quote a transfer and specify shared or private service, vehicle, luggage allowance and meeting point?',
  '公演':'Is the show running that evening? Please share the start time and prices for show-only and dinner options.',
  'チケット':'How can we obtain admission? Please confirm the valid dates, guide requirements and any separate charges.',
  '航空券':'Please specify the route, flight times, baggage allowance and change fees.',
  '都市間移動':'Please specify the route, departure time, luggage allowance, duration and cancellation terms.'
 };
 function draft(c,v){
  return ['Hello '+v.name+' team,','', 'I am planning a visit'+(c.place?' to '+(english[c.place]||c.place):'')+' on '+c.date+(c.checkout?' (check-out '+c.checkout+')':'')+(c.people?' for '+c.people+' guest(s)':'')+'.',detail[c.kind]||'Could you confirm availability and the details of this arrangement?', ...(!c.taskId||!detail[c.kind]?['Request: '+c.title]:[]),...(c.wish?['Additional preferences: '+c.wish]:[]),'Please quote the total for our party, including currency and any extra fees, and confirm the cancellation terms.','Thank you!'].join('\n');
 }
 return {choices,fromTask,draft,cityName,kindOf};
})();
