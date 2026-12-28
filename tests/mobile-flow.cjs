// スマホ幅（360px・390px）：ボタンが指で押せる大きさか、文字が縦につぶれないか、横にはみ出さないか
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const {planViaChat}=require('./helpers.cjs'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/',browser=await chromium.launch();
 for(const width of [360,390]){
  const ctx=await browser.newContext({viewport:{width,height:800},isMobile:true,hasTouch:true});await ctx.route(/wiki(pedia|media)\.org/,r=>r.abort());
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const check=async name=>{
   const r=await page.evaluate(()=>({over:document.documentElement.scrollWidth-innerWidth,bad:[...document.querySelectorAll('button,a.action,select,summary,header a')].filter(e=>e.offsetParent&&!e.closest('.calendar')&&!e.matches('.brand')).map(e=>{const b=e.getBoundingClientRect();return {t:e.textContent.trim().slice(0,20),w:b.width,h:b.height}}).filter(b=>b.h<43.5||b.h>90)}));
   assert.deepEqual(r.bad,[],name+'（'+width+'px）：小さすぎる、または文字が縦につぶれたボタン');assert.ok(r.over<=0,name+'（'+width+'px）：横にはみ出している');
  };
  await page.goto(base+'create.html');await check('旅行の作成');
  await page.fill('#tripPaste textarea','東京から南米へ。2030年6月1日から7日まで、大人2名、予算100万円。');await page.click('#tripPaste .primary:not([disabled])');await page.locator('textarea[aria-label="チャットAIの返答"]').waitFor();await check('ChatGPTへの依頼文');
  await page.goto(base+'create.html');await planViaChat(page,'東京から南米へ。2030年6月1日から7日まで、大人2名、予算100万円。');await check('旅行案の修正');
  await page.locator('#actions button',{hasText:'最終確認へ'}).click();await check('最終確認');
  await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule/);await page.waitForSelector('#agenda .visit');await check('カレンダー');
  const id=new URL(page.url()).searchParams.get('trip');await page.goto(base+'todo.html?trip='+id);await check('予約TODO');await page.goto(base);await check('旅行一覧');await page.goto(base+'feedback.html');await check('感想');
  assert.deepEqual(errors,[]);await ctx.close();
 }
 console.log('PASS: スマホ幅で全画面のボタンが押しやすい大きさ（縦つぶれ・はみ出しなし）');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
