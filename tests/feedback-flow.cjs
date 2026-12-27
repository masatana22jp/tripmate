// 感想を送る：どの画面にもリンク、来た画面が入る、必須チェック、コピー、GitHubの下書きURL（旅行の内容は含めない）
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),ctx=await browser.newContext({viewport:{width:400,height:900},userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'});
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:base});await ctx.route(/wiki(pedia|media)\.org/,r=>r.abort());
 const page=await ctx.newPage(),errors=[],opened=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('https://github.com/**',r=>{opened.push(r.request().url());r.fulfill({body:'ok'})});
 // どの画面にも「感想を送る」
 for(const [p,from] of [['index.html','home'],['create.html','create'],['schedule.html?trip=south-america','schedule'],['todo.html?trip=south-america','todo']]){
  await page.goto(base+p);const href=await page.getAttribute('header a.feedbackLink','href');assert.equal(href,'feedback.html?from='+from,p)}
 // カレンダーから来た → 画面が入っている、端末の目安も入る
 await page.goto(base+'feedback.html?from=schedule');
 assert.equal(await page.inputValue('#where'),'カレンダー');assert.equal(await page.inputValue('#device'),'iPhone/iPad・Safari');
 // 必須チェック
 await page.click('#copy');assert.match(await page.textContent('#msg'),/困ったこと/);
 // 書きかけが残る
 await page.fill('#problem','写真が出ない日がある');await page.fill('#wish','せめて街の写真を出してほしい');await page.reload();
 assert.equal(await page.inputValue('#problem'),'写真が出ない日がある');
 // コピー
 await page.click('#copy');const copied=await page.evaluate(()=>navigator.clipboard.readText());
 assert.equal(copied,'【TripMateの感想】\nどの画面で：カレンダー\n困ったこと：写真が出ない日がある\nこうなってほしい：せめて街の写真を出してほしい\n端末：iPhone/iPad・Safari');
 // 旅行を作っておいても、その内容は送らない
 await page.evaluate(()=>localStorage.setItem('tripmate:trip:x',JSON.stringify({id:'x',name:'ひみつのパリ旅行',days:[]})));
 // GitHub：Issueの下書き（ひな形の各欄に入る）
 const [popup]=await Promise.all([ctx.waitForEvent('page'),page.click('#github')]);await popup.waitForLoadState().catch(()=>{});
 const u=new URL(opened.at(-1)||popup.url());
 assert.equal(u.origin+u.pathname,'https://github.com/masatana22jp/tripmate/issues/new');
 assert.equal(u.searchParams.get('template'),'feedback.yml');assert.equal(u.searchParams.get('where'),'カレンダー');assert.equal(u.searchParams.get('problem'),'写真が出ない日がある');
 assert.ok(!decodeURIComponent(u.href).includes('ひみつ'),'旅行の内容は含めない');
 // ひな形の欄の id と URL の名前が合っている
 const yml=fs.readFileSync(path.join(__dirname,'../.github/ISSUE_TEMPLATE/feedback.yml'),'utf8');
 for(const k of ['where','problem','wish','device'])assert.match(yml,new RegExp('id: '+k+'\\b'),'ひな形に '+k);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'スマホ幅で横にはみ出さない');
 assert.deepEqual(errors,[],errors.join(' / '));
 console.log('PASS: 感想を送る（全画面にリンク・来た画面・必須・書きかけ保存・コピー・GitHubの下書き・旅行の内容は送らない）');
 await page.screenshot({path:'/home/claude/verify/feedback.png',fullPage:true});
 await browser.close();server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
