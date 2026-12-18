const labels={falls:'イグアスの滝',tongariki:'アフ・トンガリキ',sunmoai:'トンガリキの日の出',quarry:'ラノ・ララク',beach:'アナケナの海岸',crater:'ラノ・カウ',akivi:'アフ・アキビ',vinapu:'ヴィナプ',tahai:'タハイ',town:'ハンガロアの港',airport:'マタベリ空港',santiago:'サンティアゴ市内',sky:'コスタネラ・センター',asuncion:'アスンシオン市内',ba:'ブエノスアイレス市内',bolivia:'サンタクルス市内',kura:'テ・ピト・クラ',vaihu:'ヴァイフ',akahanga:'アカハンガ',huria:'アフ・フリ・ア・ウレンガ',puna:'プナ・パウ',museum:'博物館',dance:'ラパ・ヌイの踊り',car:'車移動の参考写真',flight:'航空機の参考写真',hotel:'宿泊の参考写真',meal:'食事の参考写真',arts:'ラパ・ヌイ文化の参考画像',luggage:'荷物の参考写真',map:'旅の参考画像'};
function localPhoto(title,place){
 if(/送迎|タクシー|専用車|車で|ホテルから空港/.test(title))return 'car';
 if(/航空|空港|乗り継ぎ|出発|到着|フライト|便で/.test(title))return 'flight';
 if(/夕食|昼食|朝食|食事|レストラン|ランチ/.test(title))return 'meal';
 if(/宿泊|ホテル|チェックイン/.test(title))return 'hotel';
 for(const [pattern,key] of [[/サンティアゴ/,'santiago'],[/イースター島/,'town'],[/パラグアイ/,'asuncion'],[/ブエノス/,'ba'],[/サンタクルス/,'bolivia']])if(pattern.test(place||''))return key;
 return 'map';
}
function visualCard(entry,detail,place){
 const [clock,title,status,note,id,image,map,period,spot]=entry;
 const card=element('article','');card.className='visit';
 // 画像は PhotoMatch で選ぶ（名所・都市が一致する写真だけ。なければ予定の内容に合うイラスト）。
 const pick=PhotoMatch.pick(title,place,image,{explicit:TripStore.scope()===TripStore.legacy,spot});
 const figure=PhotoMatch.figure(pick);
 // 名所に一致する手元の写真はそのまま。イラストと「周辺・参考」の写真だけ、インターネットで名所の写真を探す。
 if(pick.kind==='art'||pick.near)PhotoMatch.upgrade(figure,title,place,()=>window.onlinePhotoError?.(),spot);
 const body=element('div','');body.className='visitBody';
 // 時刻の確かさ：目安（ChatGPTの提案）／予定／確定（予約済み）。時刻があれば概要表示でも出す。
 const tier=/確定|確認済み/.test(status)?'confirmed':status==='目安'?'approx':'planned';card.dataset.tier=tier;
 const shown=clock?(tier==='approx'?clock.replace(/^0/,'')+'ごろ':clock):period;
 const meta=element('div','');meta.className='visitMeta';if(shown||detail)meta.append(element('b',shown||'時刻未定'));meta.append(element('span',status));
 body.append(meta,element('h4',title));
 const info=element('div','');if(note)info.append(element('p',note));
 if(map){const a=element('a','地図で場所を確認');a.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(map);a.target='_blank';a.rel='noopener';info.append(a)}
 if(id){const a=element('a','予約・原文・添付を開く');a.href=TripStore.url('cases.html',TripStore.scope())+'#'+encodeURIComponent(id);info.append(a)}
 if(detail)body.append(info);else if(info.childNodes.length){const more=element('details','');more.append(element('summary','予定の詳細'),info);body.append(more)}
 card.append(figure,body);return card;
}
