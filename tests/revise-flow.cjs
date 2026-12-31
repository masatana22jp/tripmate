// 旅行案の修正：「〇〇したい」と書く → 依頼文 → 返答から2〜3案 → 選ぶ → 選ぶ前に戻す（スマホ幅・外部通信なし）
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const {planViaChat}=require('./helpers.cjs'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
const day=(date,acts,times)=>({date,country:'アルゼンチン',place:'ブエノスアイレス',activities:acts,times,spots:acts.map(()=>''),night:true,kind:'stay'});
const wrap=o=>'3つの方向で考えました！\n```json\n'+JSON.stringify(o)+'\n```\nどれがお好みですか？';
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});await ctx.route(/wiki(pedia|media)\.org/,r=>r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'create.html');await planViaChat(page,'東京から南米へ。2030年6月1日から7日まで、大人2名、予算100万円。');
 const plan=()=>page.evaluate(()=>JSON.stringify(s.plan)),before=await plan();
 if(process.env.SHOTS)await (await page.$('#form')).screenshot({path:process.env.SHOTS+'/rv1.png'});
 // 何も書かないと進まない → 例を押して、自分の言葉も足す
 const wish=page.locator('textarea[aria-label="変えたいこと"]');
 await page.click('button:text-is("修正案を出してもらう")');assert.match(await page.textContent('.wish .formMsg'),/変えたいこと/);
 await page.click('.hints button:text-is("もっとゆったりしたい")');await wish.fill(await wish.inputValue()+'\n3日目は“夜遊び”もしたい');
 await page.click('button:text-is("修正案を出してもらう")');
 // 依頼文：希望・今の旅程・形式。画面には専門用語を出さない
 const ask=await page.inputValue('textarea[aria-label="修正の依頼文"]');
 assert.match(ask,/もっとゆったりしたい\n3日目は“夜遊び”もしたい/);assert.match(ask,/2〜3個/);for(const d of JSON.parse(before))assert.ok(ask.includes(d.date));assert.doesNotMatch(ask,/undefined/);
 assert.doesNotMatch(await page.evaluate(()=>document.querySelector('main').innerText),/JSON|options/,'画面の文章に専門用語を出さない');
 await page.click('button:text-is("依頼文をコピー")');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),ask);
 const reply=page.locator('textarea[aria-label="修正案の返答"]'),go=()=>page.click('button:text-is("案を並べて見る")');
 // 読めない返答 → 出し直しの依頼
 await reply.fill('いい感じに直しておきました！');await go();
 assert.match(await page.textContent('.options'),/うまく読み取れませんでした/);assert.match(await page.inputValue('textarea[aria-label="修正案の出し直しの依頼"]'),/2〜3案/);
 // 期間外の日だけの案・変化のない案は選ばせない
 await reply.fill(wrap({options:[{title:'期間外',days:[day('2031-01-01',['散歩'],['10:00'])]}]}));await go();assert.equal(await page.locator('.option').count(),0);
 // 3案のうち1案は壊れている → 2案を並べ、読めなかった数を伝える
 const same=JSON.parse(before)[2].activities;
 await reply.fill(wrap({options:[
  {title:'朝寝坊プラン',summary:'午前を空けて“のんびり”します。',days:[day('2030-06-03',['遅めの朝食',...same.slice(0,1)],['10:30','14:00'])],cautions:['日曜は店が閉まることがある']},
  {title:'夜を楽しむ',days:[day('2030-06-03',['昼まで休む','タンゴショー'],['12:00','21:00']),day('2030-06-04',['公園を散歩'],['午後'])]},
  {title:'壊れた案',days:[{date:'2030-06-03',place:'ヨーロッパ',activities:[]}]}]}));
 await page.reload();assert.match(await reply.inputValue(),/朝寝坊/,'再読み込みしても貼った返答が残る');await go();
 assert.equal(await page.locator('.option').count(),2);assert.match(await page.textContent('.options'),/ほかに1案/);
 const first=page.locator('.option').first();assert.match(await first.textContent(),/朝寝坊プラン.*“のんびり”.*3日目（6月3日）.*10:30.*遅めの朝食変更/s,'文中の引用符も壊れない');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'横にはみ出さない');
 if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/rv2.png',fullPage:true});
 assert.equal(await plan(),before,'選ぶまで旅行案は変わらない');
 // 一覧に「修正案の返答待ち」、続きから再開できる
 await page.goto(base);assert.match(await page.textContent('#drafts'),/修正案の返答待ち/);await page.click('#drafts a:text-is("続きから作成")');await page.waitForSelector('.option');
 // 2つ目を選ぶ → その日だけ変わる
 await page.locator('.option').nth(1).locator('button:text-is("この案にする")').click();await page.waitForSelector('#plan:not([hidden]) .routeSummary');
 const a=JSON.parse(before),b=JSON.parse(await plan());assert.deepEqual(b[2].activities,['昼まで休む','タンゴショー']);assert.deepEqual(b[3].times,['午後']);
 for(const i of [0,1,4,5,6])assert.deepEqual(b[i],a[i],(i+1)+'日目はそのまま');
 // 選ぶ前に戻す（選んだ後に手で足しても、元の案は汚れない）
 await page.click('summary:text-is("自分で予定を足す・直す")');await page.fill('textarea[aria-label="旅行案への変更希望"]','1日目の夜は荷物の確認');await page.click('button:text-is("この修正を反映")');
 await page.click('button:text-is("修正案を選ぶ前に戻す")');assert.equal(await plan(),before);assert.equal(await page.locator('.undo').count(),0);
 // 項目別の編集も残っている
 await page.click('summary:text-is("自分で予定を足す・直す")');await page.click('summary:text-is("項目別に編集する")');await page.fill('textarea[name=changes]','温泉');await page.click('button:text-is("項目別の修正を反映")');
 await page.waitForFunction(()=>s.plan[0].activities.includes('温泉'));
 await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule/);
 assert.deepEqual(errors,[]);console.log('PASS: 「〇〇したい」→依頼文→2案から選ぶ→選んだ日だけ変わる→選ぶ前に戻す→保存');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
