// 友人テスト版の一本道：作成 → ChatGPT → 貼り付け → 修正 → 反映 → 状況 → TODO（返信待ち・決定）→ カレンダーが埋まる
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
const REPLY=`パリ5日間の旅程をご提案します！
\`\`\`json
${JSON.stringify({days:[
 {date:'2031-04-01',country:'日本',place:'羽田空港',activities:['羽田からパリへ出発'],times:['10:30'],night:false,kind:'outbound'},
 {date:'2031-04-02',country:'フランス',place:'パリ',activities:['シャルル・ド・ゴール空港に到着し宿へ','セーヌ川沿いを散歩','ビストロで夕食'],times:['07:30','午後','19:00'],spots:['','セーヌ川',''],night:true,kind:'arrival'},
 {date:'2031-04-03',country:'フランス',place:'パリ',activities:['オルセー美術館','セーヌ川ディナークルーズのツアー'],times:['09:30','19:30'],spots:['オルセー美術館',''],night:true,kind:'stay'},
 {date:'2031-04-04',country:'フランス',place:'パリ',activities:['空港へ移動し帰国便へ'],times:['16:00'],night:false,kind:'return'},
 {date:'2031-04-05',country:'日本',place:'東京',activities:['羽田に帰着'],night:false,kind:'home'}],cautions:['オルセー美術館は日時指定予約がおすすめ']})}
\`\`\`
よい旅を！`;
const MAIL=`ご予約内容\n2031年4月1日（火） JL045\n東京（羽田） 10:30発 → パリ（シャルル・ド・ゴール） 16:45着\n2031年4月4日（金） JL046\nパリ（シャルル・ド・ゴール） 19:00発 → 東京（羽田） 翌14:55着`;
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),ctx=await browser.newContext({viewport:{width:420,height:900}});
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});await ctx.route(/wiki(pedia|media)\.org/,r=>r.abort());
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 // トップ：選択肢は「旅行を作成する」だけ
 await page.goto(base);
 assert.equal(await page.locator('main a.action').count(),1);assert.equal(await page.locator('a[href*="notes.html"],a[href*="cases.html"]').count(),0,'手配ノート・手配案件は出さない');
 assert.equal(await page.locator('.tripCard.sample').count(),0,'サンプルは出さない');
 await page.click('a.action:text-is("旅行を作成する")');
 // 希望 → すぐに依頼文
 await page.fill('#tripPaste textarea','東京からパリへ。2031年4月1日から5日まで、大人2名、予算60万円。美術館とおいしいビストロ。');
 await page.click('#tripPaste .primary:not([disabled])');
 const ask=page.locator('textarea[aria-label="チャットAIへの依頼文"]');await ask.waitFor();
 assert.match(await ask.inputValue(),/行き先：パリ/);
 await page.click('button:text-is("依頼文をコピー")');assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),await ask.inputValue());
 // 返答をそのまま貼り付け
 await page.locator('textarea[aria-label="チャットAIの返答"]').fill(REPLY);await page.click('button:text-is("旅行案に取り込む")');
 await page.waitForSelector('#plan:not([hidden]) .routeSummary');
 assert.equal(await page.locator('button:text-is("端末内AIで別案を作る")').count(),0,'端末内AIは出さない');
 // 修正
 await (await page.click('summary:text-is("自分で予定を足す・直す")'),page.locator('textarea[aria-label="旅行案への変更希望"]')).fill('3日目の午後はマレ地区で買い物');await page.click('button:text-is("この修正を反映")');
 await page.waitForFunction(()=>s.plan[2].activities.includes('午後はマレ地区で買い物'));
 await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule\.html/);
 const id=new URL(page.url()).searchParams.get('trip');
 // カレンダー：時刻の目安、状況、次にやること
 await page.goto(base+'schedule.html?trip='+id+'&date=2031-04-02');await page.waitForSelector('#agenda .visit');
 assert.deepEqual(await page.$$eval('#agenda .visitMeta b',b=>b.map(x=>x.textContent)),['7:30ごろ','午後','19:00ごろ']);
 assert.match(await page.textContent('#tripStatus'),/決定 0 \/ \d+.*未着手 \d+/s);assert.match(await page.textContent('#tripStatus .next'),/次にやること：往路の航空券を予約/);
 assert.equal(await page.isHidden('#switchLabel'),true,'旅行が1件なら切り替えは出さない');
 // 次にやること → TODO画面の該当行
 await page.click('#tripStatus .next a');await page.waitForURL(/todo\.html/);
 const tasks=await page.evaluate(id=>TodoUI.items(id).map(t=>t.kind+':'+t.title),id);
 assert.ok(tasks.includes('航空券:往路の航空券を予約')&&tasks.includes('航空券:復路の航空券を予約')&&tasks.some(t=>/^ホテル:パリの宿泊/.test(t))&&tasks.some(t=>/^ツアー:/.test(t)),tasks.join(' / '));
 const row=t=>page.locator('.todo',{has:page.locator('.todoHead b',{hasText:t})});
 // ホテル：返信待ち（3日前に問い合わせ）→ 催促が「次にやること」に
 await row('パリの宿泊').locator('.seg button:text-is("返信待ち")').click();
 await row('パリの宿泊').locator('input[name=who]').fill('ホテル・ル・マレ');
 await row('パリの宿泊').locator('input[name=since]').fill(await page.evaluate(()=>TodoState.addDays(TodoState.today(),-4)));
 await row('パリの宿泊').locator('button:text-is("返信待ちにする")').click();
 assert.match(await row('パリの宿泊').locator('.todoInfo').textContent(),/返信待ち：ホテル・ル・マレ（.*4日）/);
 assert.match(await page.textContent('#tripStatus'),/返信待ち 1（うち1件は3日以上返事なし）/);assert.match(await page.textContent('#tripStatus .next'),/ホテル・ル・マレに催促/);
 await row('パリの宿泊').locator('button',{hasText:'催促文'}).click();assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/ホテル・ル・マレに.*まだ返信がありません/);
 // 往路：予約確認メールから読み取り → 決定
 await row('往路の航空券').locator('.seg button:text-is("決定")').click();
 await row('往路の航空券').locator('textarea').fill(MAIL);await row('往路の航空券').locator('button:text-is("メールから読み取る")').click();
 assert.equal(await row('往路の航空券').locator('input[name=number]').inputValue(),'JL045');
 await row('往路の航空券').locator('button:text-is("この便で決定")').click();
 assert.match(await row('往路の航空券').locator('.todoInfo').textContent(),/決定：JL045 4\/1 10:30発/);
 // 復路：同じメール → 4/4 の便を選ぶ
 await row('復路の航空券').locator('.seg button:text-is("決定")').click();
 await row('復路の航空券').locator('textarea').fill(MAIL);await row('復路の航空券').locator('button:text-is("メールから読み取る")').click();
 assert.equal(await row('復路の航空券').locator('input[name=number]').inputValue(),'JL046');await row('復路の航空券').locator('button:text-is("この便で決定")').click();
 // ホテル：返事が来て決定
 await row('パリの宿泊').locator('.seg button:text-is("決定")').click();await row('パリの宿泊').locator('input[name=name]').fill('ホテル・ル・マレ');
 await row('パリの宿泊').locator('input[name=outDate]').fill('2031-04-04');await row('パリの宿泊').locator('button',{hasText:'決定して'}).click();
 // ツアー：必須項目なしでは決定できない → 入れて決定
 const tour=page.locator('.todo',{has:page.locator('.todoHead b',{hasText:'ツアー'})}).first();
 await tour.locator('.seg button:text-is("決定")').click();await tour.locator('button',{hasText:'決定して'}).click();assert.match(await tour.locator('.formMsg').textContent(),/決まった内容/);
 await tour.locator('input[name=text]').fill('セーヌ川ディナークルーズ（乗り場：エッフェル塔前）');await tour.locator('input[name=time]').fill('19:30');await tour.locator('button',{hasText:'決定して'}).click();
 assert.match(await page.textContent('#tripStatus'),/決定 4 \/ 4/);
 // カレンダーが埋まる
 const day=async d=>{await page.goto(base+'schedule.html?trip='+id+'&date='+d);await page.waitForSelector('#agenda .visit');return page.$$eval('#agenda .visit',v=>v.map(x=>[x.querySelector('.visitMeta b')?.textContent||'',x.querySelector('h4').textContent,x.dataset.tier]))};
 let d1=await day('2031-04-01');assert.ok(d1.some(([t,h,tier])=>t==='10:30'&&/JL045/.test(h)&&tier==='confirmed'),JSON.stringify(d1));
 let d2=await day('2031-04-02');assert.ok(d2.some(([t,h,tier])=>t==='15:00'&&/チェックイン ホテル・ル・マレ/.test(h)&&tier==='confirmed'),JSON.stringify(d2));
 let d3=await day('2031-04-03');assert.ok(d3.some(([t,h])=>t==='19:30'&&/ディナークルーズ/.test(h)),JSON.stringify(d3));
 let d4=await day('2031-04-04');assert.deepEqual(d4.filter(x=>x[2]==='confirmed').map(x=>x[0]),['11:00','19:00'],'チェックアウトと帰国便');
 let d5=await day('2031-04-05');assert.ok(d5.some(([t,h])=>t==='14:55'&&/JL046/.test(h)));
 // カレンダーの日ごとのTODO：その日のTODOが状態つきで出る
 await page.goto(base+'schedule.html?trip='+id+'&date=2031-04-01');assert.match(await page.textContent('#dayTasks'),/往路の航空券を予約.*決定：JL045/s);
 // 決定を取り消すと便も外れる
 await page.goto(base+'todo.html?trip='+id);await row('往路の航空券').locator('.seg button:text-is("未着手")').click();await row('往路の航空券').locator('button',{hasText:'未着手に戻す'}).click();
 d1=await day('2031-04-01');assert.ok(!d1.some(([,h])=>/JL045/.test(h)),'取り消すと便も外れる');
 // 一覧のカードにも状況
 await page.goto(base);assert.match(await page.textContent(`[data-trip="${id}"] .tripStatus`),/決定 3 \/ \d+/);
 assert.deepEqual(errors,[],errors.join(' / '));
 console.log('PASS: 友人テスト版 作成→ChatGPT→貼り付け→修正→反映→状況→返信待ち（催促）→決定（メール・宿・ツアー）→カレンダーが確定で埋まる→取り消し');
 await page.goto(base+'todo.html?trip='+id);await page.screenshot({path:'/home/claude/verify/friend-todo.png',fullPage:true});
 await page.goto(base);await page.screenshot({path:'/home/claude/verify/friend-home.png',fullPage:true});
 await browser.close();server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
