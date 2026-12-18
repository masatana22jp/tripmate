// カレンダーの予定に合う画像を選ぶ。
// 方針：写真は「名所や都市が本当に一致するとき」だけ使う。合う写真がなければ、
// 予定の内容（美術館・滝・列車…）に合うイラストを出し、別の場所の写真は出さない。
// オンラインの写真（Wikipedia・Wikimedia Commons）は初期設定でオン。送るのは名所・都市の名前だけ。
const PhotoMatch=(()=>{
 // ---- 予定の種類 ----
 const CATS={
  pack:['出発・帰着',/帰着|帰宅|荷造り|出発準備|荷物をまとめ|宿を出発/],
  flight:['空の旅',/便で|便に|の便|航空|空路|国内線|国際線|フライト|搭乗|乗り?継|空港|を出発|帰る交通|帰路/],
  train:['列車の旅',/列車|鉄道|新幹線|特急|電車|駅から|駅へ|JR|私鉄|地下鉄/],
  car:['車での移動',/専用車|送迎|タクシー|車で|車を|バス|レンタカー|ドライブ|国境を渡|国境橋/],
  show:['ショー・夜の楽しみ',/タンゴ|ショー|劇場|コンサート|オペラ|ライブ|踊り|ダンス|バレエ/],
  museum:['美術館・博物館',/美術館|博物館|ギャラリー|絵画|美術/],
  falls:['滝・国立公園',/滝|喉笛/],
  heritage:['遺跡・歴史',/遺跡|神殿|寺院|寺|神社|大聖堂|聖堂|教会|礼拝堂|シャペル|宮殿|城|墓|廟|モアイ|祭壇|石切場|石垣|史跡|マチュピチュ|ピラミッド|像/],
  water:['水辺・クルーズ',/運河|クルーズ|川|港|ボート|舟|湖畔/],
  sea:['海辺',/海|ビーチ|海岸|浜|湾|サーフ|太平洋|大西洋/],
  nature:['自然・景色',/国立公園|山|渓谷|湖|氷河|トレッキング|ハイキング|森|展望|一望|絶景|火口|丘|谷|眺め/],
  market:['市場・買い物',/市場|マーケット|買い物|ショッピング|ショコラ|工房|雑貨|土産/],
  walk:['街歩き',/散策|散歩|歩く|歩き|街|広場|地区|旧市街|路地|巡/],
  meal:['食事',/夕食|昼食|朝食|ランチ|ディナー|レストラン|ビストロ|カフェ|食事|食べ|料理|パリージャ|屋台|ワイン|グルメ/],
  hotel:['宿でひと休み',/チェックイン|チェックアウト|宿|ホテル|宿泊|連泊|休憩|休む/]
 };
 const LOGISTICS=new Set(['pack','flight','train','car']),SIGHTS=new Set(['show','museum','falls','heritage','water','sea','nature','market','walk']);
 const sentences=t=>String(t||'').split(/。|\n/).map(x=>x.trim()).filter(Boolean);
 const catOf=t=>Object.keys(CATS).find(k=>CATS[k][1].test(t))||null;
 // 予定の最初の一文で決める。ただし最初が宿・食事で、後の文に観光があれば観光を優先する。
 function classify(title){
  const list=sentences(title);if(!list.length)return {cat:'walk',text:''};
  // 「AからBへ」は移動日。手段は文全体から決める（書いていなければ列車）。
  if(/^[^、]{1,20}から[^、]{1,24}へ(移動)?$/.test(list[0])&&!catOf(list[0])){const all=list.join('。');return {cat:/航空|便|空路|空港|国内線|国際線/.test(all)?'flight':/車|バス/.test(all)?'car':'train',text:list[0]}}
  // 「…を確認」で始まる予定は事務的な内容なので、後の文の観光を優先する。
  const first=/確認$/.test(list[0])?'hotel':catOf(list[0]);
  if(/に到着/.test(list[0])&&!LOGISTICS.has(first)||/^.{0,12}に到着し/.test(list[0]))return {cat:'arrival',text:list[0]};
  if(first&&!['hotel','meal'].includes(first))return {cat:first,text:list[0]};
  for(const s of list.slice(1)){const c=catOf(s);if(SIGHTS.has(c))return {cat:c,text:s}}
  return {cat:first||'walk',text:list[0]};
 }

 // ---- 手元の写真 ----
 const LANDMARKS=[
  [/トンガリキ.*(日の出|朝日)|(日の出|朝日).*トンガリキ/,'sunmoai'],[/ラノ・?ララク|石切場/,'quarry'],[/トンガリキ/,'tongariki'],[/ラノ・?カウ|オロンゴ/,'crater'],
  [/アキビ/,'akivi'],[/ヴィナプ|ビナプ/,'vinapu'],[/アカハンガ/,'akahanga'],[/ピト・?クラ/,'kura'],[/フリ・ア・ウレンガ/,'huria'],[/プナ・?パウ/,'puna'],
  [/アナケナ/,'beach'],[/マタベリ/,'airport'],[/セバスティアン|エングレール/,'museum'],[/タハイ|ハンガロア/,'town'],
  [/イグアス|悪魔の喉笛/,'falls'],[/コスタネラ/,'sky'],[/モネダ/,'santiago'],[/プエルト・?マデーロ/,'ba']
 ];
 const CITY={'サンティアゴ':'santiago','ブエノスアイレス':'ba','アスンシオン':'asuncion','サンタクルス':'bolivia','ハンガロア':'town','イースター島':'town','プエルト・イグアス':'falls','フォス・ド・イグアス':'falls'};
 const LABELS={falls:'イグアスの滝',tongariki:'アフ・トンガリキ',sunmoai:'トンガリキの日の出',quarry:'ラノ・ララク',beach:'アナケナの海岸',crater:'ラノ・カウ',akivi:'アフ・アキビ',vinapu:'ヴィナプ',kura:'テ・ピト・クラ',akahanga:'アカハンガ',huria:'アフ・フリ・ア・ウレンガ',puna:'プナ・パウ',museum:'セバスティアン・エングレール博物館',arts:'ラパ・ヌイの踊り',town:'ハンガロアの港',airport:'マタベリ空港',santiago:'サンティアゴ市内',sky:'コスタネラ・センター',asuncion:'アスンシオン市内',ba:'ブエノスアイレス市内',bolivia:'サンタクルス市内'};
 // サンプル旅程が指定する画像名のうち、汎用のもの（車・飛行機…）はイラストにする。
 const GENERIC={car:'car',flight:'flight',hotel:'hotel',meal:'meal',luggage:'pack',map:null};
 const MISSING={tahai:'town',vaihu:'quarry',dance:'arts'};
 const hasPhoto=k=>!!(k&&typeof photoCredits!=='undefined'&&photoCredits[k]);
 const cityOf=place=>String(place||'').split('／').pop().replace(/[（(].*$/,'').trim();
 const easter=place=>/ハンガロア|イースター島|ラパ・?ヌイ/.test(place||'');

 // 返り値：{kind:'photo',key,label,near} または {kind:'art',cat,label}
 function pick(title,place,image,{explicit=false,spot=''}={}){
  if(image&&image in GENERIC){if(GENERIC[image])return art(GENERIC[image])}
  else if(image&&explicit){const k=hasPhoto(image)?image:MISSING[image];if(hasPhoto(k))return photo(k,k!==image)}
  else if(image&&!explicit&&image==='beach'&&!easter(place))return art('sea');
  const {cat,text:first}=classify(title),city=cityOf(place),text=spot?first+' '+spot:first;
  if(!LOGISTICS.has(cat)){
   for(const [re,key] of LANDMARKS)if(re.test(text)&&hasPhoto(key)&&(key!=='beach'||easter(place)||/アナケナ/.test(text)))return photo(key,false);
   if(cat==='show'&&easter(place)&&hasPhoto('arts'))return photo('arts',false);
   if(['walk','arrival','nature','falls'].includes(cat)&&hasPhoto(CITY[city]))return photo(CITY[city],true);
  }
  return art(cat==='arrival'?'hotel':cat);
 }
 const photo=(key,near)=>({kind:'photo',key,label:LABELS[key]||'参考写真',near});
 const art=cat=>({kind:'art',cat,label:CATS[cat]?.[0]||'旅の予定'});

 // ---- イラスト（オフラインで描く。写真の代わりに、予定の雰囲気を伝える） ----
 let uid=0;
 const sky=(id,a,b)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
 const cloud=(x,y,s=1,o=.95)=>`<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><ellipse cx="0" cy="0" rx="22" ry="9"/><ellipse cx="-10" cy="-6" rx="11" ry="9"/><ellipse cx="8" cy="-8" rx="13" ry="11"/></g>`;
 const SCENES={
  flight:i=>`<defs>${sky('s'+i,'#ffb88a','#8ec5f2')}</defs><rect width="240" height="170" fill="url(#s${i})"/><circle cx="58" cy="120" r="30" fill="#ffe1a6" opacity=".9"/>${cloud(190,128,1.3)}${cloud(40,52,.9,.8)}${cloud(150,40,.7,.7)}<path d="M-10 132 Q70 118 118 92" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/><g transform="translate(150 78) rotate(-18)"><path d="M-14 -3 L-30 -34 L-20 -34 L8 -3Z" fill="#dfe8f2"/><path d="M-44 0 Q-44 -7 -33 -7 L30 -7 Q48 -7 54 0 Q48 7 30 7 L-33 7 Q-44 7 -44 0Z" fill="#fff"/><path d="M-14 3 L-30 34 L-20 34 L8 3Z" fill="#c8d6e6"/><path d="M-40 -4 L-50 -24 L-42 -24 L-30 -6Z" fill="#e65f4f"/><g fill="#7fa3c7">${[0,8,16,24,32].map(x=>`<rect x="${x-20}" y="-3" width="4" height="3" rx="1"/>`).join('')}</g><path d="M44 -3 Q50 -2 52 0" stroke="#7fa3c7" stroke-width="2" fill="none"/></g>`,
  train:i=>`<defs>${sky('s'+i,'#bfe3f7','#eef8fb')}</defs><rect width="240" height="170" fill="url(#s${i})"/>${cloud(60,38,.9)}${cloud(185,30,.7)}<path d="M0 110 Q60 70 130 96 T240 88 V170 H0Z" fill="#9fcf8e"/><path d="M0 128 Q80 104 160 122 T240 116 V170 H0Z" fill="#6fae63"/><rect x="0" y="140" width="240" height="30" fill="#5d9a55"/><rect x="0" y="138" width="240" height="3" fill="#6b5a4a"/><g transform="translate(36 100)"><rect x="0" y="0" width="170" height="34" rx="10" fill="#f4f1ea"/><path d="M150 0 Q178 2 182 30 L182 34 L150 34Z" fill="#f4f1ea"/><rect x="0" y="22" width="182" height="5" fill="#d8453b"/>${[10,40,70,100,130].map(x=>`<rect x="${x}" y="6" width="22" height="11" rx="3" fill="#2f5d7c"/>`).join('')}<path d="M156 6 Q172 8 176 18 L156 18Z" fill="#2f5d7c"/>${[24,70,116,160].map(x=>`<circle cx="${x}" cy="36" r="4" fill="#3d3d3d"/>`).join('')}</g>`,
  car:i=>`<defs>${sky('s'+i,'#ff9f6e','#ffd9a0')}</defs><rect width="240" height="170" fill="url(#s${i})"/><circle cx="170" cy="78" r="22" fill="#fff0c4"/><path d="M0 92 L50 60 L92 88 L140 50 L196 92 L240 70 V170 H0Z" fill="#b65f4b"/><path d="M0 100 H240 V170 H0Z" fill="#d99a63"/><path d="M104 100 L136 100 L210 170 L30 170Z" fill="#555a63"/><path d="M120 104 L120 112 M119 122 L118 134 M117 146 L116 162" stroke="#f7e3a3" stroke-width="3"/><g transform="translate(96 132)"><rect x="0" y="8" width="50" height="16" rx="5" fill="#2f7f86"/><path d="M8 8 L14 -2 L36 -2 L44 8Z" fill="#2f7f86"/><path d="M15 7 L18 1 L33 1 L38 7Z" fill="#cfe9ef"/><circle cx="11" cy="24" r="5" fill="#222"/><circle cx="39" cy="24" r="5" fill="#222"/><rect x="2" y="13" width="5" height="3" fill="#ffe59a"/></g>`,
  hotel:i=>`<defs>${sky('s'+i,'#2c3a6b','#e79d78')}</defs><rect width="240" height="170" fill="url(#s${i})"/><circle cx="190" cy="34" r="12" fill="#fff6d8"/><circle cx="196" cy="30" r="11" fill="#3a467a"/>${[[20,14],[60,40],[120,20],[150,52],[220,70]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.4" fill="#fff"/>`).join('')}<rect x="52" y="40" width="136" height="130" fill="#46506e"/><rect x="44" y="34" width="152" height="10" fill="#384160"/><rect x="96" y="22" width="48" height="14" rx="2" fill="#c9a24a"/><text x="120" y="33" font-size="9" text-anchor="middle" fill="#2c2c2c" font-family="sans-serif" font-weight="700">HOTEL</text>${[0,1,2,3].map(r=>[0,1,2,3,4].map(c=>`<rect x="${64+c*24}" y="${52+r*22}" width="14" height="12" fill="${(r*5+c)%3?'#ffd77a':'#6d7898'}"/>`).join('')).join('')}<rect x="106" y="140" width="28" height="30" fill="#c9a24a"/><rect x="0" y="164" width="240" height="6" fill="#2c3350"/>`,
  meal:i=>`<rect width="240" height="170" fill="#b8784a"/>${[0,1,2,3].map(r=>`<rect y="${r*44}" width="240" height="2" fill="#a2663c"/>`).join('')}<rect x="14" y="20" width="56" height="70" rx="4" fill="#e9e1d2" transform="rotate(-8 42 55)"/><circle cx="128" cy="88" r="56" fill="#f6f3ee"/><circle cx="128" cy="88" r="44" fill="#fff"/><path d="M104 96 Q112 70 132 74 Q154 78 152 100 Q140 112 120 110 Q106 108 104 96Z" fill="#9c4b2f"/><path d="M110 92 Q120 84 140 88" stroke="#c57145" stroke-width="3" fill="none"/>${[[100,72,'#5aa147'],[148,70,'#6cb555'],[152,108,'#e2543b'],[110,112,'#5aa147'],[132,64,'#f2c34a']].map(([x,y,c])=>`<circle cx="${x}" cy="${y}" r="7" fill="${c}"/>`).join('')}<rect x="52" y="54" width="5" height="80" rx="2" fill="#cfd4d8"/><rect x="198" y="54" width="5" height="80" rx="2" fill="#cfd4d8"/><circle cx="212" cy="34" r="17" fill="#f6eef0" opacity=".9"/><circle cx="212" cy="34" r="12" fill="#8e1f3a"/>`,
  show:i=>`<defs><radialGradient id="l${i}" cx=".5" cy=".85" r=".6"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs><rect width="240" height="170" fill="#1f1433"/><path d="M95 0 L145 0 L190 150 L50 150Z" fill="#fff3c9" opacity=".18"/><ellipse cx="120" cy="140" rx="90" ry="30" fill="url(#l${i})"/><rect x="0" y="150" width="240" height="20" fill="#5a3326"/><path d="M0 0 H52 Q40 60 52 120 Q30 140 0 150Z" fill="#b3263b"/><path d="M240 0 H188 Q200 60 188 120 Q210 140 240 150Z" fill="#b3263b"/><path d="M14 0 Q8 70 18 146 M34 0 Q26 70 36 136 M226 0 Q232 70 222 146 M206 0 Q214 70 204 136" stroke="#8c1b2e" stroke-width="3" fill="none"/><rect x="0" y="0" width="240" height="14" fill="#8c1b2e"/><g fill="#141018"><circle cx="106" cy="68" r="7"/><path d="M100 76 L112 76 L116 108 L124 138 L118 138 L108 112 L100 138 L94 138 L100 106Z"/><path d="M110 80 L132 72 L134 76 L114 86Z"/><circle cx="140" cy="62" r="7"/><path d="M134 70 L146 70 Q156 100 164 140 L126 140 Q132 100 134 70Z" fill="#c2253b"/><path d="M136 74 L118 82 L120 86 L138 80Z"/></g>`,
  museum:i=>`<defs>${sky('s'+i,'#9fd0f0','#e8f5fb')}</defs><rect width="240" height="170" fill="url(#s${i})"/>${cloud(46,34,.8)}${cloud(200,26,.6)}<path d="M30 62 L120 26 L210 62Z" fill="#efe6d6"/><path d="M50 58 L120 32 L190 58Z" fill="#e2d6c1"/><rect x="34" y="62" width="172" height="10" fill="#e8dcc8"/>${[44,72,100,128,156,184].map(x=>`<rect x="${x}" y="72" width="12" height="66" fill="#f5efe4"/><rect x="${x+9}" y="72" width="3" height="66" fill="#d8ccb6"/>`).join('')}<rect x="30" y="138" width="180" height="8" fill="#e8dcc8"/><rect x="22" y="146" width="196" height="8" fill="#ddd0ba"/><rect x="14" y="154" width="212" height="16" fill="#d2c3aa"/><rect x="112" y="84" width="16" height="40" fill="#c2453a"/>`,
  heritage:i=>`<defs>${sky('s'+i,'#c8e2f2','#f2f0e6')}</defs><rect width="240" height="170" fill="url(#s${i})"/><path d="M0 100 L46 30 L82 78 L130 18 L186 84 L240 40 V170 H0Z" fill="#7aa27a"/><path d="M118 34 L130 18 L142 34 L136 30 L130 36 L124 30Z" fill="#eef3f0"/><path d="M0 120 L240 104 V170 H0Z" fill="#9bbf86"/>${[0,1,2].map(r=>`<rect x="${20+r*10}" y="${112+r*14}" width="${200-r*20}" height="14" fill="#a89c88"/>${Array.from({length:9-r},(_,c)=>`<rect x="${24+r*10+c*22}" y="${114+r*14}" width="19" height="10" rx="2" fill="#bdb19c"/>`).join('')}`).join('')}<path d="M100 112 L108 84 L132 84 L140 112Z" fill="#8f8371"/><path d="M110 112 L114 92 L126 92 L130 112Z" fill="#3d3a33"/>`,
  nature:i=>`<defs>${sky('s'+i,'#8ccbf0','#e6f6fb')}</defs><rect width="240" height="170" fill="url(#s${i})"/><path d="M0 98 L60 30 L104 80 L150 22 L240 96 V120 H0Z" fill="#8aa8c9"/><path d="M134 36 L150 22 L166 36 L156 34 L150 40 L144 34Z" fill="#fff"/><path d="M0 110 L50 70 L98 104 L170 62 L240 108 V130 H0Z" fill="#5f8f6f"/><rect x="0" y="120" width="240" height="50" fill="#5ea7c9"/><path d="M0 120 H240 V126 H0Z" fill="#7fc0dc"/><path d="M30 140 H90 M120 150 H200 M60 158 H110" stroke="#c9e9f5" stroke-width="2"/>${[[24,120],[40,124],[206,118],[222,122]].map(([x,y])=>`<path d="M${x} ${y} L${x-8} ${y} L${x} ${y-26} L${x+8} ${y}Z" fill="#2f6b4c"/>`).join('')}`,
  falls:i=>`<defs>${sky('s'+i,'#9ad3f2','#e9f7fb')}</defs><rect width="240" height="170" fill="url(#s${i})"/><path d="M70 120 Q120 60 170 120" stroke="#ffd36e" stroke-width="3" fill="none" opacity=".5"/><path d="M70 120 Q120 64 170 120" stroke="#8fd0a0" stroke-width="3" fill="none" opacity=".45"/><path d="M0 40 H240 V70 H0Z" fill="#3f8a4f"/><path d="M0 70 H240 V100 H0Z" fill="#7a6a55"/>${[40,86,132,178].map(x=>`<rect x="${x}" y="58" width="26" height="74" fill="#f2fbff"/><rect x="${x+6}" y="58" width="3" height="74" fill="#cfeaf6"/><rect x="${x+16}" y="58" width="3" height="74" fill="#cfeaf6"/>`).join('')}<rect x="0" y="126" width="240" height="44" fill="#6fb5c8"/>${[50,98,146,192].map(x=>`<ellipse cx="${x}" cy="128" rx="24" ry="9" fill="#fff" opacity=".85"/>`).join('')}${[[14,40],[30,38],[226,40],[210,38],[120,40]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="12" fill="#2f7340"/>`).join('')}`,
  sea:i=>`<defs>${sky('s'+i,'#7cc6ef','#d7f1fb')}<linearGradient id="w${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8fbf"/><stop offset="1" stop-color="#5cc5d6"/></linearGradient></defs><rect width="240" height="170" fill="url(#s${i})"/><circle cx="182" cy="40" r="18" fill="#fff1b0"/>${cloud(60,36,.9)}<rect y="90" width="240" height="50" fill="url(#w${i})"/><path d="M20 104 q10 -5 20 0 M90 116 q10 -5 20 0 M160 102 q10 -5 20 0 M130 128 q10 -5 20 0" stroke="#d6f3fb" stroke-width="2" fill="none"/><path d="M0 140 Q120 124 240 138 V170 H0Z" fill="#f0d9a6"/><path d="M0 136 Q120 120 240 134" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/><path d="M196 148 Q192 110 204 76" stroke="#8a5a36" stroke-width="5" fill="none"/>${['M204 76 Q184 66 170 80','M204 76 Q222 64 236 76','M204 76 Q196 58 182 56','M204 76 Q214 56 228 56'].map(d=>`<path d="${d}" stroke="#2f8a4b" stroke-width="6" fill="none" stroke-linecap="round"/>`).join('')}`,
  water:i=>`<defs>${sky('s'+i,'#a8d8f2','#eef8fc')}</defs><rect width="240" height="170" fill="url(#s${i})"/>${[['#c4553f',0,46],['#e6b14c',34,38],['#3f6f8c',66,52],['#d07a4c',104,40],['#6b8f5a',138,48],['#b54a5a',172,36],['#e0c27a',204,50]].map(([c,x,h])=>`<rect x="${x}" y="${100-h}" width="36" height="${h+6}" fill="${c}"/><path d="M${x} ${100-h} L${x+18} ${88-h} L${x+36} ${100-h}Z" fill="${c}"/>${[0,1].map(r=>`<rect x="${x+7}" y="${106-h+r*16}" width="7" height="9" fill="#fff8e8"/><rect x="${x+22}" y="${106-h+r*16}" width="7" height="9" fill="#fff8e8"/>`).join('')}`).join('')}<rect y="104" width="240" height="66" fill="#3d86a8"/><path d="M0 104 H240" stroke="#2c6d8a" stroke-width="3"/><path d="M60 170 Q120 96 180 170" stroke="#d7c3a3" stroke-width="12" fill="none"/><path d="M48 116 H90 M140 130 H200 M20 150 H70" stroke="#8cc4dc" stroke-width="2"/><g transform="translate(150 140)"><path d="M0 0 H52 L44 10 H6Z" fill="#7a4a2a"/><rect x="14" y="-8" width="20" height="8" rx="2" fill="#f3efe5"/></g>`,
  market:i=>`<rect width="240" height="170" fill="#f6ead5"/><rect y="120" width="240" height="50" fill="#c9a77d"/>${[0,1,2].map(s=>`<g transform="translate(${8+s*78} 20)">${[0,1,2,3,4,5].map(k=>`<rect x="${k*12}" y="0" width="12" height="26" fill="${k%2?'#fff':['#d8453b','#2f7f86','#e2a23b'][s]}"/>`).join('')}<path d="M0 26 ${[0,1,2,3,4,5].map(k=>`q6 8 12 0`).join(' ')}" fill="${['#d8453b','#2f7f86','#e2a23b'][s]}"/><rect x="4" y="26" width="4" height="94" fill="#8a6a48"/><rect x="64" y="26" width="4" height="94" fill="#8a6a48"/><rect x="0" y="82" width="72" height="38" fill="#a7774a"/>${[0,1,2,3,4].map(k=>`<circle cx="${10+k*13}" cy="80" r="7" fill="${['#e8742f','#d8453b','#7cb342','#f2c34a','#a0457a'][(k+s)%5]}"/>`).join('')}${[0,1,2,3].map(k=>`<circle cx="${16+k*13}" cy="70" r="6" fill="${['#7cb342','#e8742f','#f2c34a','#d8453b'][(k+s)%4]}"/>`).join('')}</g>`).join('')}`,
  walk:i=>`<defs>${sky('s'+i,'#9fd3f2','#eef8fb')}</defs><rect width="240" height="170" fill="url(#s${i})"/>${cloud(120,28,.8)}<path d="M0 20 L70 50 L70 170 L0 170Z" fill="#d9b48a"/><path d="M240 20 L170 50 L170 170 L240 170Z" fill="#c98b6b"/>${[0,1,2,3].map(r=>`<rect x="${12+r*3}" y="${46+r*26}" width="14" height="16" fill="#5a7a96"/><rect x="${40+r*2}" y="${56+r*24}" width="12" height="14" fill="#5a7a96"/><rect x="${214-r*3}" y="${46+r*26}" width="14" height="16" fill="#41617c"/><rect x="${188-r*2}" y="${56+r*24}" width="12" height="14" fill="#41617c"/>`).join('')}<path d="M70 170 L104 96 L136 96 L170 170Z" fill="#b9aa95"/>${[0,1,2,3,4].map(r=>`<path d="M${74+r*7} ${162-r*15} H${166-r*7}" stroke="#a39581" stroke-width="2"/>`).join('')}<rect x="104" y="80" width="32" height="18" fill="#e6d7bd"/><path d="M104 80 L120 66 L136 80Z" fill="#c4553f"/><rect x="82" y="96" width="3" height="54" fill="#33363a"/><circle cx="83.5" cy="94" r="5" fill="#ffe08a"/><circle cx="160" cy="112" r="14" fill="#5f9a5a"/><rect x="158" y="122" width="4" height="22" fill="#6b4a32"/>`,
  pack:i=>`<defs>${sky('s'+i,'#f6d6b8','#fdf2e6')}</defs><rect width="240" height="170" fill="url(#s${i})"/><rect x="0" y="134" width="240" height="36" fill="#c8a07a"/><rect x="150" y="30" width="62" height="104" rx="3" fill="#7a5238"/><rect x="156" y="36" width="50" height="98" fill="#9a6a48"/><circle cx="198" cy="88" r="3" fill="#f2c34a"/><g transform="translate(58 58)"><rect x="18" y="-14" width="30" height="16" rx="6" fill="none" stroke="#3d4a5a" stroke-width="5"/><rect x="0" y="0" width="66" height="78" rx="10" fill="#2f7f86"/><rect x="0" y="22" width="66" height="5" fill="#25676d"/><rect x="0" y="52" width="66" height="5" fill="#25676d"/><rect x="8" y="30" width="20" height="14" rx="3" fill="#f2c34a" transform="rotate(-10 18 37)"/><circle cx="48" cy="40" r="8" fill="#e8742f"/><circle cx="12" cy="82" r="5" fill="#333"/><circle cx="54" cy="82" r="5" fill="#333"/></g>`
 };
 function artSVG(cat){const id=++uid,draw=SCENES[cat]||SCENES.walk;return '<svg viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" role="img" aria-label="'+(CATS[cat]?.[0]||'旅の予定')+'のイラスト" xmlns="http://www.w3.org/2000/svg">'+draw(id)+'</svg>'}

 // ---- 画像要素 ----
 function figure(p){
  const fig=document.createElement('figure'),cap=document.createElement('figcaption');
  if(p.kind==='photo'){
   const img=document.createElement('img'),credit=photoCredits[p.key],a=document.createElement('a');
   img.src='photos/'+p.key+'.jpg';img.loading='lazy';img.alt=p.label;
   a.textContent=(p.near?'周辺・参考：':'')+p.label;a.href=credit[0];a.target='_blank';a.rel='noopener';a.title=[credit[1],credit[2]].filter(Boolean).join(' · ');
   img.onerror=()=>{img.replaceWith(Object.assign(document.createElement('div'),{className:'art',innerHTML:artSVG('walk')}));cap.textContent='イメージ'};
   cap.append(a);fig.append(img,cap);
  }else{
   const box=document.createElement('div');box.className='art';box.innerHTML=artSVG(p.cat);
   cap.textContent='イメージ：'+p.label;fig.append(box,cap);
  }
  return fig;
 }

 // ---- オンラインの写真（初期設定はオン。送るのは名所・都市の名前だけ） ----
 // 探す順番：日本語版Wikipediaの記事の写真 → 英語版の記事の写真 → Wikimedia Commons の写真検索。
 const ONLINE='tripmate-online-photos',CACHE='tripmate-photo-cache2';
 const STOP=/^(散歩|散策|夕食|昼食|朝食|宿|宿泊|ホテル|空港|観光|列車|午前|午後|夕方|翌日|翌朝|当日|到着|出発|移動|休憩|周辺|近く|街|市内|市街|広場|地区|旧市街|市場|港|駅|公園|国立公園|美術館|博物館|国立美術館|国立博物館|大聖堂|教会|作品|画家|絵|体験|見学|自由行動|日本|現地|カフェ|レストラン|食事|予定|旅程)$/;
 let cache=null;
 // 明示的にオフにしたときだけ止める（未設定＝オン）。
 const enabled=()=>{try{return localStorage.getItem(ONLINE)!=='0'}catch{return true}};
 function setEnabled(on){try{localStorage.setItem(ONLINE,on?'1':'0')}catch{}}
 function store(){if(!cache){try{cache=JSON.parse(localStorage.getItem(CACHE)||'{}')}catch{cache={}}}return cache}
 function persist(){try{localStorage.setItem(CACHE,JSON.stringify(cache))}catch{}}
 // 予定の文から、名所らしい名前の候補を取り出す（送るのはこの名前だけ）。
 function names(text){
  const out=[],add=s=>{s=s.replace(/(沿い|周辺|付近|界隈|近く|一帯|方面|側)$/,'').trim();if(s.length>=2&&s.length<=24&&/[ァ-ヴ一-龥]/.test(s)&&!/[ぁ-ゖ]$/.test(s)&&!STOP.test(s)&&!out.includes(s))out.push(s)};
  const clean=String(text||'').replace(/[（(][^）)]*[）)]/g,'');
  for(const seg of clean.split(/から|まで|では|で|を|に|へ|と|の後|して|し、|、|。|\s+/)){add(seg);if(seg.includes('の'))seg.split('の').forEach(add)}
  return out.slice(0,4);
 }
 let fetcher=(u,o)=>fetch(u,o);
 async function api(host,params){
  const r=await fetcher('https://'+host+'/w/api.php?'+new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',...params}));
  if(!r.ok)throw Error('Wikipediaに接続できませんでした');return r.json();
 }
 const strip=h=>String(h||'').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
 // 記事の写真（とその記事の英語版の名前）。曖昧さ回避のページは使わない。
 async function article(lang,title){
  const j=await api(lang+'.wikipedia.org',{titles:title,redirects:'1',prop:'pageimages|langlinks|info|pageprops',piprop:'thumbnail',pithumbsize:'480',lllang:'en',inprop:'url',ppprop:'disambiguation'});
  const p=j.query?.pages?.[0];if(!p||p.missing||p.invalid||p.pageprops&&'disambiguation' in p.pageprops)return null;
  return {photo:p.thumbnail?.source?{src:p.thumbnail.source,title:p.title,url:p.fullurl,source:lang==='ja'?'Wikipedia':'Wikipedia（英語版）'}:null,en:p.langlinks?.[0]?.title||null};
 }
 // Commons の写真検索。ファイル名に名前が含まれるものだけ使う（無関係な写真を避ける）。
 const norm=s=>String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/^file:/,'').replace(/\.[a-z]+$/,'').replace(/[^a-z0-9]+/g,'');
 async function commons(name){
  if(!/[A-Za-z]{3}/.test(name))return null;
  const j=await api('commons.wikimedia.org',{generator:'search',gsrsearch:name+' filetype:bitmap',gsrnamespace:'6',gsrlimit:'5',prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'480',iiextmetadatafilter:'Artist|LicenseShortName'});
  const want=norm(name);
  const pages=(j.query?.pages||[]).sort((a,b)=>(a.index||0)-(b.index||0));
  for(const p of pages){const i=p.imageinfo?.[0];if(!i?.thumburl||!norm(p.title).includes(want))continue;
   return {src:i.thumburl,title:p.title.replace(/^File:/,'').replace(/\.[^.]+$/,''),url:i.descriptionurl,source:'Wikimedia Commons',credit:[strip(i.extmetadata?.Artist?.value),i.extmetadata?.LicenseShortName?.value].filter(Boolean).join(' · ')}}
  return null;
 }
 // 1つの名前について、日本語版 → 英語版 → Commons の順に探す。結果は名前ごとに保存する。
 async function find(name){
  const c=store();if(name in c)return c[name];
  let v=null;
  const latin=/^[\x20-\x7e\u00c0-\u024f'’-]+$/.test(name);
  const ja=latin?null:await article('ja',name);
  if(ja?.photo)v=ja.photo;
  else{
   const enName=latin?name:ja?.en;
   if(enName){const en=await article('en',enName);v=en?.photo||await commons(enName)}
  }
  c[name]=v;persist();return v;
 }
 // ChatGPT が返した名所名 → 予定の文中の名所名 → その日の都市、の順に探す。移動・宿・食事は名所名がなければ探さない。
 async function lookup(title,place,spot){
  const {cat,text}=classify(title);
  if(spot){const v=await find(String(spot).trim().slice(0,60));if(v)return v}
  if(LOGISTICS.has(cat)||cat==='hotel'||cat==='meal')return null;
  for(const n of names(text).slice(0,3)){const v=await find(n);if(v)return v}
  const city=cityOf(place);if(city&&city!=='日本'&&['walk','arrival','nature','water','sea','market','show'].includes(cat))return await find(city);
  return null;
 }
 let queue=Promise.resolve();
 function upgrade(fig,title,place,onError,spot){
  if(!enabled())return;
  queue=queue.then(()=>lookup(title,place,spot)).then(v=>{
   if(!v||!fig.isConnected)return;
   // 画面に入れる前に読み込むので loading=lazy は付けない（付けると読み込みが始まらない）。
   const img=document.createElement('img');img.alt=v.title;img.decoding='async';
   img.onload=()=>{const a=document.createElement('a');a.textContent='写真：'+v.source+'「'+v.title+'」';a.href=v.url;a.target='_blank';a.rel='noopener';if(v.credit)a.title=v.credit;const cap=document.createElement('figcaption');cap.append(a);fig.replaceChildren(img,cap)};
   img.src=v.src;
  }).catch(e=>onError?.(e));
 }
 return {classify,pick,figure,upgrade,lookup,find,names,enabled,setEnabled,artSVG,CATS,set fetcher(f){fetcher=f},clearCache(){cache={};persist()}};
})();
