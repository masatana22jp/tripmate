// 複数の旅行：作成→保存→旅行ごとの管理（一覧・再開・名前変更・TODO進捗・削除）を実ブラウザで確認する。
// Playwright が必要: `node tests/trips-flow.cjs`（なければ SKIP）。AIは使わず既定コースで作る。
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const {planViaChat}=require('./helpers.cjs'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
const A='東京から南米へ。2030年6月1日から11日まで、大人2名、予算100万円。滝とタンゴを楽しみたい。';
const B='大阪から南米へ。2031年3月10日から16日まで、大人3名、予算120万円。遺跡を見たい。';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),page=await (await browser.newContext()).newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const pasteAndPlan=text=>planViaChat(page,text);
 const approve=async()=>{await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule\.html/)};
 const cards=()=>page.$$eval('#trips .tripCard:not(.sample) h3',a=>a.map(x=>x.textContent));
 const draftIds=()=>page.$$eval('#drafts .tripCard',a=>a.map(x=>x.dataset.draft));

 // 1) 旅行Aを作って保存
 await page.goto(base+'create.html');await pasteAndPlan(A);
 assert.match(page.url(),/[?&]draft=/,'下書きのidがURLに付く');
 await approve();const tripA=new URL(page.url()).searchParams.get('trip');

 // 2) 旅行Bは旅行案まで作って途中でやめる（下書き）
 await page.goto(base+'create.html');
 assert.equal(await page.$eval('#tripPaste textarea',e=>e.value),'','新規作成は前の旅行を引き継がない');
 await pasteAndPlan(B);const draftB=new URL(page.url()).searchParams.get('draft');
 // 3) さらに別の旅行Cを書きかけでやめる
 await page.goto(base+'create.html');await page.fill('#tripPaste textarea','名古屋からヨーロッパへ。');
 await page.waitForFunction(()=>location.search.includes('draft='));const draftC=new URL(page.url()).searchParams.get('draft');
 assert.notEqual(draftB,draftC);

 // 4) 一覧：保存した旅行1件＋サンプル、作成中2件
 await page.goto(base);
 assert.deepEqual(await cards(),['南米の旅']);
 assert.deepEqual((await draftIds()).sort(),[draftB,draftC].sort());
 const cardA=page.locator(`[data-trip="${tripA}"]`);
 assert.match(await cardA.locator('.meta').textContent(),/2030年6月1日 〜 6月11日（11日間）/);
 assert.match(await cardA.locator('.tripStatus').textContent(),/決定 0 \/ \d+/);
 assert.equal(await page.locator('.tripCard.sample').count(),0,'サンプルは並ばない');
 assert.match(await page.locator(`[data-draft="${draftB}"] .tag`).textContent(),/旅行案を調整中/);

 // 5) 下書きBを再開して保存 → 旅行は2件、作成中は1件
 await page.click(`[data-draft="${draftB}"] a:text-is("続きから作成")`);
 await page.waitForSelector('#plan:not([hidden]) .routeSummary');
 assert.equal(await page.evaluate(()=>s.a.start),'2031-03-10','下書きBの内容で再開');
 await approve();const tripB=new URL(page.url()).searchParams.get('trip');assert.equal(tripB,draftB);
 await page.goto(base);
 assert.equal((await cards()).length,2);assert.deepEqual(await draftIds(),[draftC]);
 assert.equal(await page.$eval('#trips .tripCard',e=>e.dataset.trip),tripB,'新しい旅行が先頭');

 // 6) 名前を変更
 await page.locator(`[data-trip="${tripA}"] button:text-is("名前を変更")`).click();
 await page.locator(`[data-trip="${tripA}"] input`).fill('家族でイグアスとブエノスアイレス');
 await page.locator(`[data-trip="${tripA}"] button:text-is("保存")`).click();
 assert.equal(await page.evaluate(id=>TripStore.read(id).name,tripA),'家族でイグアスとブエノスアイレス');
 await page.reload();assert.ok((await cards()).includes('家族でイグアスとブエノスアイレス'));
 await page.goto(base+'todo.html?trip='+tripA);
 assert.equal(await page.textContent('#name'),'家族でイグアスとブエノスアイレス','TODO画面にも新しい名前');

 // 7) 旅行BのTODOを1件完了 → 一覧の進捗に反映（旅行Aには影響しない）
 const before=await page.evaluate(id=>TodoUI.items(id).length,tripB);
 await page.goto(base+'todo.html?trip='+tripB);const first=page.locator('#list .todo').first();await first.locator('.seg button:text-is("返信待ち")').click();await first.locator('input[name=who]').fill('テスト旅行社');await first.locator('button:text-is("返信待ちにする")').click();await page.waitForFunction(id=>TodoUI.items(id).some(t=>TodoState.get(id,t.id).state==='waiting'),tripB);
 await page.goto(base);
 assert.match(await page.locator(`[data-trip="${tripB}"] .tripStatus`).textContent(),new RegExp('決定 0 / '+before+'.*返信待ち 1'));
 assert.match(await page.locator(`[data-trip="${tripA}"] .tripStatus`).textContent(),/返信待ち 0/,'旅行Aには影響しない');

 // 8) 旅行Aを削除（ページ内で確認）。Aの記録だけ消え、Bは残る
 await page.evaluate(id=>{localStorage.setItem('tripmate:done:'+id+':task-0','1');localStorage.setItem('tripmate:manual:'+id,'[]');localStorage.setItem('tripmate-calendar-events:'+id,'{}');localStorage.setItem('tripmate:todo:'+id,'{}')},tripA);
 await page.locator(`[data-trip="${tripA}"] button:text-is("削除")`).click();
 assert.equal(await page.evaluate(id=>!!TripStore.read(id),tripA),true,'確認前は消えない');
 await page.locator(`[data-trip="${tripA}"] button:text-is("キャンセル")`).click();
 await page.locator(`[data-trip="${tripA}"] button:text-is("削除")`).click();
 await page.locator(`[data-trip="${tripA}"] button:text-is("削除する")`).click();
 await page.waitForFunction(id=>!document.querySelector(`[data-trip="${id}"]`),tripA);
 const left=await page.evaluate(id=>Object.keys(localStorage).filter(k=>k.includes(id)),tripA);
 assert.deepEqual(left,[],'旅行Aの記録が残らない: '+left);
 assert.ok(await page.evaluate(id=>!!TripStore.read(id)&&TodoUI.items(id).some(t=>TodoState.get(id,t.id).state==='waiting'),tripB),'旅行Bと返信待ちは残る');
 assert.match(await page.textContent('#homeNotice'),/削除しました/);
 await page.goto(base+'schedule.html?trip='+tripA);await page.waitForURL(u=>!u.search.includes(tripA));
 // 9) 下書きCを削除
 await page.goto(base);
 await page.locator(`[data-draft="${draftC}"] button:text-is("下書きを削除")`).click();
 await page.locator(`[data-draft="${draftC}"] button:text-is("削除する")`).click();
 assert.equal(await page.locator('#draftSection').isHidden(),true);
 // 10) 旅行Bのカレンダーが開ける
 await page.goto(base+'schedule.html?trip='+tripB);
 assert.deepEqual(await page.$$eval('#tripSwitch option',o=>o.map(x=>x.value)),[tripB],'切り替え候補にサンプルは出さない');
 assert.equal(await page.isHidden('#switchLabel'),true,'旅行が1件なら切り替え自体を出さない');
 assert.deepEqual(errors,[],'ページのエラー: '+errors.join(' / '));
 console.log('PASS: 複数の旅行を作成・下書き保存・再開・名前変更・TODO進捗・削除（旅行ごとに独立）');
 await browser.close();server.close();process.exit(0);
})().catch(async e=>{console.error(e);process.exit(1)});
