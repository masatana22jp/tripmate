// チャットAI連携：依頼文をコピー→返答を貼り付け→取り込み→修正→保存 を実ブラウザで確認する。
// Playwright が必要: `node tests/chat-flow.cjs`（なければ SKIP）。外部には一切通信しない。
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const {planViaChat}=require('./helpers.cjs'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
const DATES=['2031-04-01','2031-04-02','2031-04-03','2031-04-04','2031-04-05'];
const day=(date,country,place,acts,night,kind)=>({date,country,place,activities:acts,night,kind});
const GOOD={days:[day(DATES[0],'日本','関西空港',['夜便でパリへ'],false,'outbound'),day(DATES[1],'フランス','パリ',['シャルル・ド・ゴール空港に到着','ホテル周辺を散策'],true,'arrival'),day(DATES[2],'フランス','パリ',['ルーヴル美術館（日時指定）','オルセー美術館'],true,'stay'),day(DATES[3],'フランス','パリ',['午前は自由行動','夜便で帰国'],false,'return'),day(DATES[4],'日本','大阪',['関西空港に到着・帰宅'],false,'home')],cautions:['ルーヴル美術館は日時指定の事前予約が必要']};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),ctx=await browser.newContext();await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const reply=()=>page.locator('textarea[aria-label="チャットAIの返答"]');

 // 0) 登録済みコースのない行き先 → AIの選択画面に「チャットAIで作る」が強調表示で出る（行き止まりにならない）
 await page.goto(base+'create.html');
 await page.evaluate(()=>{s.a={origin:'日本',route:'架空の国',start:'2031-04-01',end:'2031-04-03',companions:'大人2名',budget:'未定',pace:'バランスよく',booked:[]};s.phase='alternative';render()});
 const chatBtn=page.locator('button:text-is("ChatGPTなどのチャットAIで作る（無料）")');
 await chatBtn.waitFor();assert.equal(await chatBtn.getAttribute('class'),'primary','チャットAIがおすすめとして強調される');
 await page.waitForFunction(()=>/AIを動かせません|チャットAIで作るのが/.test(document.getElementById('inputs').textContent));
 await chatBtn.click();await page.locator('textarea[aria-label="チャットAIへの依頼文"]').waitFor();
 assert.match(await page.locator('textarea[aria-label="チャットAIへの依頼文"]').inputValue(),/行き先：架空の国/);

 // 1) 旅の希望を貼り付け → すぐにChatGPTへの依頼文
 await page.goto(base+'create.html');
 await page.fill('#tripPaste textarea','大阪からヨーロッパへ。2031年4月1日から5日まで、大人2名、予算60万円。美術館を巡りたい。');
 await page.click('#tripPaste .primary:not([disabled])');

 // 1. 依頼文：条件と全日付・形式指定が入り、コピーできる
 const ask=page.locator('textarea[aria-label="チャットAIへの依頼文"]');
 const text=await ask.inputValue();
 assert.match(text,/出発地：大阪/);assert.match(text,/2031-04-01 〜 2031-04-05（5日間/);assert.match(text,/```json/);assert.doesNotMatch(text,/undefined/);
 await page.click('button:text-is("依頼文をコピー")');
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),text,'クリップボードに依頼文');
 assert.equal(await page.getAttribute('a:text-is("ChatGPTを開く")','target'),'_blank');

 // 2. 形式の崩れた返答 → 問題点と修正依頼文。途中で再読み込みしても貼り付けた返答は残る
 const broken='こちらが旅程です。\n```json\n'+JSON.stringify({days:GOOD.days.slice(0,3).map((d,i)=>i===2?{...d,place:'ヨーロッパ'}:d)})+'\n```';
 await reply().fill(broken);await page.reload();
 assert.equal(await reply().inputValue(),broken,'再読み込み後も返答が残る');
 await page.click('button:text-is("旅行案に取り込む")');
 const result=page.locator('.handoffResult');
 await result.locator('strong').waitFor();
 const issues=await result.locator('li').allTextContents();
 assert.ok(issues.some(x=>/2031-04-04、2031-04-05 の日がありません/.test(x))&&issues.some(x=>/2031-04-03：place/.test(x)),issues.join(' / '));
 assert.match(await page.locator('textarea[aria-label="チャットAIへの修正依頼"]').inputValue(),/全5件のJSON/);
 await page.click('button:text-is("修正依頼をコピー")');
 assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/2031-04-04、2031-04-05 の日がありません/);

 // 3. 正しい返答（かぎ括弧の引用符・末尾カンマ入り）→ 旅行案になり、注意点も出る
 const fixed='直しました。\n```json\n'+JSON.stringify(GOOD,null,1).replace(/"/g,'”').replace(/\n\s*\]/g,',\n]')+'\n```';
 await reply().fill(fixed);await page.click('button:text-is("旅行案に取り込む")');
 await page.waitForSelector('#plan:not([hidden]) .routeSummary');
 const summary=await page.textContent('.routeSummary');
 assert.match(summary,/チャットAIの提案（貼り付けて取り込み）/);assert.match(summary,/パリ 2泊/);assert.match(summary,/日時指定の事前予約が必要/);
 assert.equal(await page.locator('#plan .proposal').count(),5);

 // 4. 修正→承認で保存。一覧に並ぶ
 await (await page.click('summary:text-is("自分で予定を足す・直す")'),page.locator('textarea[aria-label="旅行案への変更希望"]')).fill('3日目の夜はセーヌ川クルーズ');
 await page.click('button:text-is("この修正を反映")');
 await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');
 await page.waitForURL(/schedule\.html/);const id=new URL(page.url()).searchParams.get('trip');
 const trip=await page.evaluate(id=>TripStore.read(id),id);
 assert.equal(trip.days.length,5);assert.ok(trip.days[2].activities.includes('夜はセーヌ川クルーズ'));
 assert.ok(trip.tasks.some(t=>/パリ/.test(t.title)),'取り込んだ旅程から予約TODOが作られる');
 await page.goto(base);assert.ok((await page.locator(`[data-trip="${id}"]`).count())===1,'一覧に保存した旅行が並ぶ');

 // 5. 旅行案の調整画面から「ChatGPTと相談して作り直す」に入れる
 await page.goto(base+'create.html?sample=1');await page.click('summary:text-is("最初から作り直す")');await page.click('button:text-is("ChatGPTと相談して作り直す")');
 await page.locator('textarea[aria-label="チャットAIへの依頼文"]').waitFor();
 await page.click('button:text-is("元の旅行案に戻る")');await page.waitForSelector('button:text-is("この旅行案でよい（最終確認へ）")');
 assert.deepEqual(errors,[],'ページのエラー: '+errors.join(' / '));
 console.log('PASS: チャットAI連携 依頼文コピー→崩れた返答に修正依頼→取り込み（注意点つき）→修正→保存→一覧');
 await browser.close();server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
