const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../docs');
const storage = {getItem(k){return this[k] ?? null},setItem(k,v){this[k]=String(v)},removeItem(k){delete this[k]}};
const ctx = vm.createContext({console, localStorage: storage, URLSearchParams, location: {search:''}, AbortController, crypto: require('node:crypto').webcrypto});
for (const name of ['trips.js','todo-ui.js','itinerary.js','guides.js','extract.js','routes.js','route-ui.js','gen-status.js','device-planner.js','chat-handoff.js']) {
  vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),ctx,{filename:name});
}
(async () => {
  await vm.runInContext(`(async () => {
    const assert = check;
    const demo = TodoUI.items(TripStore.legacy);
    assert.equal(demo.length,3);
    assert.ok(demo.every(t => itinerary[t.date]),'全デモTODOに対応する日がある');
    assert.equal(Object.keys(guidedDays).length,5);
    const reply = await analyzeReply('Sample Tours A: The total is USD 360 for two guests. Hotel pickup is included. You can cancel 48 hours before departure.');
    assert.ok(reply.rows.some(r => r.field === 'total' && r.value === 'USD 360'));
    assert.ok(reply.rows.some(r => r.field === 'included' && r.evidence.includes('pickup')));
    assert.ok(reply.rows.some(r => r.field === 'cancellation'));
    const a={origin:'日本',route:'南米',start:'2030-06-01',end:'2030-06-11',companions:'大人2名',budget:'80万円',pace:'バランスよく',other:'長距離移動は避けたい',interests:'現地の文化',transport:'飛行機',booked:[],wantTour:true};
    const days=TripStore.dates(a.start,a.end);
    const preset=RouteGuide.build(a,days);
    assert.equal(preset.length,11);
    assert.equal(TripStore.confirm('smoke-trip',a,preset).days.length,11);
    assert.ok(TripStore.read('smoke-trip').tasks.length > 0);
    const issued=[];
    const mock=async (prompt,schema) => {
      issued.push(prompt);
      if (schema.properties.route) return JSON.stringify({route:'架空の周遊案'});
      const allowed=prompt.match(/次の日付だけを順番通り1日1件で出力：([^。]+)/)[1].split('、');
      return JSON.stringify({days:allowed.map(date=>({date,country:'チリ',place:'架空の都市',activities:['散策'],night:true,kind:'stay'}))});
    };
    const generated=await DevicePlanner.build(a,days,mock,()=>{},new AbortController().signal);
    assert.equal(generated.length,11);
    assert.equal(issued.length,4,'全体構成1回＋4日単位で3回');
  })()`,vm.createContext(Object.assign(ctx,{check:assert})));
  console.log('PASS: sample dates/TODO, quote extraction, preset planning, local persistence, mock generation batching');
})().catch(e => {console.error(e);process.exitCode=1});

// --- 生成状態表示（GenStatus）の遷移。DOM・実モデルなし。計測値は偽の時計で確認する ---
(() => {
  const g = vm.runInContext('GenStatus', ctx), views = [];
  let now = 1000; g.setClock(() => now);
  g.setViews(v => views.push(v), () => {});
  g.begin(null, 'check');
  assert.deepEqual([views.at(-1).stage, views.at(-1).method, views.at(-1).cancellable], ['check', null, false], '確認中は方式未定・中断不可');
  now += 50; g.use('native', 'prepare');
  assert.equal(views.at(-1).stage, 'prepare');
  g.progress('モデルをダウンロード中', 0.4); assert.equal(views.at(-1).ratio, 0.4, '取得できた進捗率だけ出す');
  g.progress('起動中', undefined); assert.equal(views.at(-1).ratio, null, '進捗率が不明なら出さない');
  g.progress('起動中', NaN); assert.equal(views.at(-1).ratio, null);
  now += 950; g.ready();
  assert.equal(views.at(-1).stage, 'generate');
  g.progress('旅程を作成中…', 0.5); assert.equal(views.at(-1).ratio, null, '生成中は進捗率を出さない');
  now += 3000;
  const t = g.finish();
  assert.deepEqual([t.readyMs, t.generateMs, t.totalMs], [1000, 3000, 4000], '準備完了までと生成は別計測（確認の時間は準備側に含む）');
  g.end(); assert.equal(views.at(-1), null, '終了で表示を消す');
  // 中断・失敗: finish を通らなければ計測値は残らない
  g.begin(null, 'check'); g.use('gpu', 'prepare'); g.end();
  assert.equal(g.last, null); assert.equal(views.at(-1), null);
  // 既定コース（AIなし）は begin → end だけで、AI方式の表示は一度も出ない
  const before = views.length; g.begin(null, 'check'); g.end();
  assert.ok(views.slice(before).every(v => v === null || v.method === null), '既定コースでAI方式は表示されない');
  // 別方式への切替: 段階を準備に戻し、前の進捗率を引きずらない
  g.begin(null, 'check'); g.use('native', 'prepare'); g.progress('x', 0.9); g.use('gpu', 'prepare');
  assert.deepEqual([views.at(-1).method, views.at(-1).ratio], ['gpu', null]); g.end();
})();
(async () => {
  // Chrome内蔵AIを模擬して、ダウンロード進捗が比率で渡ることを確認
  const seen = [];
  vm.runInContext('globalThis.LanguageModel={async availability(){return "downloadable"},async create({monitor}){monitor({addEventListener:(n,f)=>{f({loaded:0.25});f({loaded:1})}});return {close(){},destroy(){},async clone(){return{prompt:async()=>"{}",destroy(){}}}}}}', ctx);
  const e = await vm.runInContext('DevicePlanner', ctx).native(new AbortController().signal, (text, ratio) => seen.push(ratio));
  assert.deepEqual(seen, [0.25, 1]); e.close();
  console.log('PASS: GenStatus transitions (stage/method/progress/timing/cancel/switch)');
})().catch(e => {console.error(e);process.exitCode=1});

// --- チャットAIの返答の取り込み（ChatHandoff） ---
(() => {
  const H = vm.runInContext('ChatHandoff', ctx), dates = ['2031-04-01','2031-04-02','2031-04-03'];
  const a = {origin:'大阪',transport:'飛行機',route:'ヨーロッパ',companions:'大人2名',budget:'60万円',interests:'美術館',pace:'ゆったり',booked:['ホテル'],other:''};
  const p = H.prompt(a, dates);
  assert.match(p, /2031-04-01 〜 2031-04-03（3日間/); assert.match(p, /手配済み：ホテル/); assert.doesNotMatch(p, /undefined|null/);
  // きれいな返答（説明文＋コードブロック）
  const good = '旅程案です。\n```json\n' + JSON.stringify({days:[
    {date:'2031-04-01',country:'日本',place:'関西空港',activities:['夜便でパリへ'],night:false,kind:'outbound'},
    {date:'2031-04-02',country:'フランス',place:'パリ',activities:['ルーヴル美術館','セーヌ川散策'],night:true,kind:'arrival'},
    {date:'2031-04-03',country:'日本',place:'大阪',activities:['帰着'],night:false,kind:'home'}],cautions:['ルーヴルは日時指定予約を推奨']}) + '\n```\nよい旅を！';
  const r = H.parse(good, dates);
  assert.equal(r.plan.length, 3); assert.equal(JSON.stringify(r.cautions), JSON.stringify(['ルーヴルは日時指定予約を推奨']));
  // チャットAIがよく出すずれ：かぎ括弧の引用符、末尾のカンマ、日付の書き方、日本語の区分、文字列の予定
  const messy = '{“days”: [ {“date”:“2031/4/1”,“country”:“日本”,“place”:“関西空港”,“activities”:“夜便でパリへ”,“night”:“なし”,“kind”:“出発”},'+
    '{“date”:“4月2日”,“country”:“フランス”,“place”:“パリ”,“activities”:“ルーヴル美術館\\nフォス・ド・イグアス風の名前、そのまま”,“night”:“あり”,“kind”:“到着”},'+
    '{“date”:“2031-04-03”,“country”:“日本”,“place”:“大阪”,“activities”:[“帰着”,],“night”:false,“kind”:“帰宅”},]}';
  const m = H.parse(messy, dates);
  assert.equal(JSON.stringify(m.plan.map(d => [d.date, d.night, d.kind])), JSON.stringify([['2031-04-01',false,'outbound'],['2031-04-02',true,'arrival'],['2031-04-03',false,'home']]));
  assert.equal(JSON.stringify(m.plan[1].activities), JSON.stringify(['ルーヴル美術館','フォス・ド・イグアス風の名前、そのまま']), '地名の「・」や文中の「、」で分割しない');
  // 直せない問題：日の欠け・地域名・期間外。まとめて示し、修正依頼文を作れる
  const bad = JSON.stringify({days:[{date:'2031-04-01',country:'日本',place:'ヨーロッパ',activities:['出発'],night:false,kind:'outbound'},{date:'2031-04-09',country:'フランス',place:'パリ',activities:['観光'],night:true,kind:'stay'}]});
  let err; try { H.parse(bad, dates) } catch (e) { err = e }
  assert.ok(err && err.fixable);
  assert.ok(err.issues.some(x => /2031-04-09 は旅行期間/.test(x)), err.issues);
  assert.ok(err.issues.some(x => /2031-04-02、2031-04-03 の日がありません/.test(x)), err.issues);
  assert.ok(err.issues.some(x => /2031-04-01：place/.test(x)), err.issues);
  assert.match(H.fixPrompt(err.issues, dates), /全3件のJSON/);
  // JSON がない／空
  try { H.parse('いい旅になりますように。', dates); assert.fail() } catch (e) { assert.ok(e.fixable); assert.match(e.message, /JSON/) }
  try { H.parse('  ', dates); assert.fail() } catch (e) { assert.equal(e.fixable, false) }
  console.log('PASS: ChatHandoff prompt / tolerant parse / issue list / fix prompt');
})();

// --- カレンダーの画像の選び方（PhotoMatch）：迷いやすい予定 ---
(() => {
  const c = vm.createContext({localStorage: {getItem() { return null }, setItem() {}, removeItem() {}}});
  for (const f of ['photos/credits.js', 'photo-match.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8'), c);
  const PM = vm.runInContext('PhotoMatch', c);
  const got = (t, place, image, o) => { const p = PM.pick(t, place, image, o); return p.kind === 'photo' ? p.key + (p.near ? '~' : '') : '#' + p.cat };
  const cases = [
    ['イグアス国立公園の上部遊歩道で滝口を上から眺める。', 'アルゼンチン ／ プエルト・イグアス', 'falls'],
    ['国内線でイグアスへ。空港から宿へ車を手配し、滝観光は翌朝に回す。', 'アルゼンチン ／ プエルト・イグアス', '#flight'],
    ['ハンガロアからリマへ。航空便の直行・乗継候補を比較し、到着後は車で宿へ。', 'ペルー ／ リマ', '#flight'],
    ['ブエノスアイレスに到着し、宿へ移動。', 'アルゼンチン ／ ブエノスアイレス', 'ba~'],
    ['ミラフローレスに宿泊。海に面したマレコンの散歩道で太平洋を眺める。', 'ペルー ／ リマ', '#sea'],
    ['宿で翌日の国立公園の入園と送迎を確認。夕方は三国国境の川の合流点へ。', 'アルゼンチン ／ プエルト・イグアス', '#water'],
    ['オルセー美術館で印象派の絵を見てから、サンジェルマンのカフェへ。', 'フランス ／ パリ', '#museum'],
    ['アムステルダムの宿をチェックアウトし、東京へ帰る交通機関へ。', 'オランダ ／ アムステルダム', '#flight'],
    ['夜はタンゴの小劇場で', 'アルゼンチン ／ ブエノスアイレス', '#show'],
    ['ラノ・ララクの石切場からトンガリキの祭壇へ。', 'チリ ／ ハンガロア', 'quarry'],
    ['海辺で過ごす', 'フランス ／ ニース', '#sea'],
  ];
  for (const [t, place, want] of cases) assert.equal(got(t, place), want, t);
  // 指定された画像：汎用はイラスト、名所はサンプルのときだけ写真、壊れた写真は近くの写真
  assert.equal(got('宿を出発', 'ハンガロア', 'luggage', {explicit: true}), '#pack');
  assert.equal(got('アフ・トンガリキを見学', 'ハンガロア', 'tongariki', {explicit: true}), 'tongariki');
  assert.equal(got('海辺', 'パリ', 'beach'), '#sea', '自作の予定で「海辺」を選んでもイースター島の写真は出さない');
  assert.equal(got('夕日', 'ハンガロア', 'tahai', {explicit: true}), 'town~');
  // Wikipediaに送る名前の候補：名所の名前だけ（動詞や一般語は除く）
  assert.equal(JSON.stringify(PM.names('オルセー美術館で印象派の絵を見てから、サンジェルマンのカフェへ。')), JSON.stringify(['オルセー美術館', '印象派の絵', '印象派', 'サンジェルマンのカフェ']));
  assert.equal(JSON.stringify(PM.names('ルーヴル美術館（日時指定）')), JSON.stringify(['ルーヴル美術館']));
  console.log('PASS: PhotoMatch picks (landmark photo / city photo / illustration) and name extraction');
})();

// --- ChatGPT の名所名（spots）：予定と同じ順で残し、なければ付けない ---
(() => {
  const H = vm.runInContext('ChatHandoff', ctx), dates = ['2031-04-01','2031-04-02'];
  const r = H.parse(JSON.stringify({days:[
    {date:'2031-04-01',country:'日本',place:'関西空港',activities:['夜便でパリへ'],spots:[''],night:false,kind:'outbound'},
    {date:'2031-04-02',country:'フランス',place:'パリ',activities:['印象派の名画を見る','川沿いを散歩'],spots:['オルセー美術館','セーヌ川','余分'],night:true,kind:'arrival'}]}), dates);
  assert.equal(r.plan[0].spots, undefined, '名所がない日は付けない');
  assert.equal(JSON.stringify(r.plan[1].spots), JSON.stringify(['オルセー美術館','セーヌ川']), '予定の件数に合わせる');
  assert.match(H.prompt({origin:'大阪',route:'パリ',booked:[]}, dates), /"spots":\["その予定の主な名所の正式名"\]/);
  console.log('PASS: ChatHandoff keeps spot names aligned with activities');
})();

// --- 予約確認メールの読み取り（Flights.parse）と時刻の目安（ChatHandoff times） ---
(() => {
  const c = vm.createContext({localStorage: {getItem() { return null }, setItem() {}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs/flights.js'), 'utf8'), c);
  const F = vm.runInContext('Flights', c), J = x => JSON.stringify(x.map(f => [f.number, f.date, f.depTime, f.from, f.arrDate, f.arrTime, f.to]));
  assert.equal(J(F.parse('2030年6月1日（土） JL045\n東京（羽田） 10:30発 → パリ（シャルル・ド・ゴール） 16:45着\n2030年6月11日（火） JL046\nパリ（シャルル・ド・ゴール） 19:00発 → 東京（羽田） 翌14:55着')),
    J([{number:'JL045',date:'2030-06-01',depTime:'10:30',from:'東京(羽田)',arrDate:'2030-06-01',arrTime:'16:45',to:'パリ(シャルル・ド・ゴール)'},{number:'JL046',date:'2030-06-11',depTime:'19:00',from:'パリ(シャルル・ド・ゴール)',arrDate:'2030-06-12',arrTime:'14:55',to:'東京(羽田)'}]), '日本語のメール・翌日着');
  assert.equal(J(F.parse('Flight LA 800  Departure: Sat 01 Jun 2030 23:55 NRT  Arrival: Sun 02 Jun 2030 06:40 SCL\nFlight LA0145 Departure Jun 5, 2030 7:10 AM SCL  Arrival Jun 5, 2030 10:15 AM EZE')),
    J([{number:'LA800',date:'2030-06-01',depTime:'23:55',from:'NRT',arrDate:'2030-06-02',arrTime:'06:40',to:'SCL'},{number:'LA0145',date:'2030-06-05',depTime:'07:10',from:'SCL',arrDate:'2030-06-05',arrTime:'10:15',to:'EZE'}]), '英語のメール・AM/PM');
  assert.equal(J(F.parse('06 Jun 2030\nAF 1340   CDG 09:10  →  AMS 10:30')), J([{number:'AF1340',date:'2030-06-06',depTime:'09:10',from:'CDG',arrDate:'2030-06-06',arrTime:'10:30',to:'AMS'}]), '日付が前の行');
  assert.equal(F.parse('ご旅行代金 120,000円 お問い合わせ番号 TR 2030 電話 03-1234-5678 午後3:00まで').length, 0, '便名でない番号は拾わない');
  assert.match(F.check({number:'JL45',date:'2030-06-01',depTime:''}).join(), /出発時刻/);
  const H = vm.runInContext('ChatHandoff', ctx), dates = ['2031-04-01'];
  const r = H.parse(JSON.stringify({days:[{date:'2031-04-01',country:'フランス',place:'パリ',activities:['a','b','c','d'],times:['9:30','午後2時','夜','あとで'],night:true,kind:'stay'}]}), dates);
  assert.equal(JSON.stringify(r.plan[0].times), JSON.stringify(['09:30','14:00','夜','']));
  console.log('PASS: Flights.parse (JP/EN/table/noise) and ChatHandoff times');
})();
