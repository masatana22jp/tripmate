// カレンダーの画像：予定に合う写真／イラスト、インターネットの名所写真（初期設定オン）を実ブラウザで確認する。
// Playwright が必要: `node tests/photo-flow.cjs`（なければ SKIP）。Wikipedia・Commons への通信は模擬応答に置き換える。
let chromium;try{({chromium}=require('playwright'))}catch{console.log('SKIP: playwright が見つかりません');process.exit(0)}
const {planViaChat}=require('./helpers.cjs'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../docs'),types={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg'};
const server=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/,'/index.html'));if(!f.startsWith(root)||!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');r.end(fs.readFileSync(f))});
// 模擬データ：日本語版・英語版の記事と、Commons の検索結果
const img=n=>'https://upload.wikimedia.org/mock/'+encodeURIComponent(n)+'.jpg';
const JA={'オルセー美術館':{photo:1},'パリ':{photo:1},'セーヌ川':{photo:1},'シテ島':{en:'Île de la Cité'},'グランプラス':{en:'Grand-Place'},'印象派の絵':{disamb:1}};
const EN={'Île de la Cité':{photo:1},'Grand-Place':{}};
const COMMONS={'Grand-Place':[{title:'File:Some other square.jpg'},{title:'File:Grand-Place Brussels 2019.jpg'}]};
async function mock(ctx,requests,{down=false}={}){
 const cors={'access-control-allow-origin':'*'};
 await ctx.route(/https:\/\/(ja|en)\.wikipedia\.org\/w\/api\.php.*/,route=>{
  const u=new URL(route.request().url()),lang=u.hostname.slice(0,2),title=u.searchParams.get('titles');requests.push(lang+':'+title);
  if(down)return route.abort();
  const d=(lang==='ja'?JA:EN)[title];
  const page=!d?{title,missing:true}:{title,fullurl:'https://'+lang+'.wikipedia.org/wiki/'+encodeURIComponent(title),...(d.photo?{thumbnail:{source:img(title)}}:{}),...(d.en?{langlinks:[{lang:'en',title:d.en}]}:{}),...(d.disamb?{pageprops:{disambiguation:''}}:{})};
  route.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify({query:{pages:[page]}})});
 });
 await ctx.route(/https:\/\/commons\.wikimedia\.org\/w\/api\.php.*/,route=>{
  const q=new URL(route.request().url()).searchParams.get('gsrsearch').replace(/ filetype:bitmap$/,'');requests.push('commons:'+q);
  if(down)return route.abort();
  const pages=(COMMONS[q]||[]).map((p,i)=>({...p,index:i+1,imageinfo:[{thumburl:img(p.title),descriptionurl:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(p.title),extmetadata:{Artist:{value:'<a href="#">Photographer</a>'},LicenseShortName:{value:'CC BY-SA 4.0'}}}]}));
  route.fulfill({headers:cors,contentType:'application/json',body:JSON.stringify(pages.length?{query:{pages}}:{})});
 });
 await ctx.route(/https:\/\/upload\.wikimedia\.org\/.*/,route=>down?route.abort():route.fulfill({contentType:'image/jpeg',body:fs.readFileSync(path.join(root,'photos/town.jpg'))}));
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch(),ctx=await browser.newContext(),page=await ctx.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 await mock(ctx,requests);
 const make=async text=>{await page.goto(base+'create.html');await planViaChat(page,text);await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule\.html/);return new URL(page.url()).searchParams.get('trip')};
 const cards=()=>page.$$eval('#agenda .visit',v=>v.map(x=>({title:x.querySelector('h4').textContent,img:x.querySelector('figure img')?.getAttribute('src')||'',art:x.querySelector('figure svg')?.getAttribute('aria-label')||'',cap:x.querySelector('figcaption').textContent,credit:x.querySelector('figcaption a')?.title||'',map:!!x.querySelector('a[href*="google.com/maps"]')})));
 const open=async(id,date)=>{await page.goto(base+'schedule.html?trip='+id+'&date='+date+'&view=guide');await page.waitForSelector('#agenda .visit')};
 const waitCap=re=>page.waitForFunction(s=>[...document.querySelectorAll('#agenda figcaption')].some(c=>new RegExp(s).test(c.textContent)),re.source);

 // 1) 初期設定でオン：何もしなくても名所の写真になる（日本語版の記事）
 const eu=await make('東京からヨーロッパへ。2030年6月1日から11日まで、大人2名、予算100万円。美術館を巡りたい。');
 await open(eu,'2030-06-03');assert.equal(await page.isChecked('#onlinePhotos'),true,'初期設定はオン');
 await waitCap(/写真：Wikipedia「オルセー美術館」/);
 // 2) 日本語版に写真がない → 英語版の記事の写真
 await open(eu,'2030-06-04');await waitCap(/写真：Wikipedia（英語版）「Île de la Cité」/);
 // 3) どちらの記事にも写真がない → Commons。ファイル名が合う写真だけ使う
 await open(eu,'2030-06-05');await waitCap(/写真：Wikimedia Commons「Grand-Place Brussels 2019」/);
 assert.ok(!(await cards()).some(c=>/Some other square/.test(c.cap)),'名前が合わない写真は使わない');
 assert.match((await cards()).find(c=>/Commons/.test(c.cap)).credit,/Photographer · CC BY-SA 4\.0/,'撮影者とライセンスを表示');
 // 曖昧さ回避ページは使わない／移動・宿・食事は名所名がなければ探さない
 assert.ok(!requests.some(r=>/列車|空港|ビストロ$|チェックアウト/.test(r)),requests.join(' / '));
 // 送るのは名所・都市の名前だけ
 assert.ok(requests.every(r=>r.length<=40&&!/[。、]|大人|万円|2030/.test(r)),'名前だけを送る: '+requests.join(' / '));
 // 同じ名前は2回目からキャッシュ
 const n=requests.length;await open(eu,'2030-06-03');await waitCap(/オルセー美術館/);assert.equal(requests.length,n,'キャッシュから表示');

 // 4) オフにすると通信せず、イラストに戻る（再読み込み後もオフのまま）
 await page.uncheck('#onlinePhotos');await page.reload();await page.waitForSelector('#agenda .visit');
 assert.equal(await page.isChecked('#onlinePhotos'),false);await open(eu,'2030-06-06');await page.waitForTimeout(300);
 assert.equal(requests.length,n,'オフでは通信しない');assert.ok((await cards()).every(c=>!c.img&&c.art),'オフはイラスト');
 await page.check('#onlinePhotos');

 // 5) ChatGPT が返した名所名を最優先で使い、地図リンクも出す
 await page.goto(base+'create.html');
 await page.fill('#tripPaste textarea','大阪からフランスへ。2031年4月1日から5日まで、大人2名。');await page.click('#tripPaste .primary:not([disabled])');
 const ask=await page.locator('textarea[aria-label="チャットAIへの依頼文"]').inputValue();assert.match(ask,/spots：activities と同じ順/);
 const reply='```json\n'+JSON.stringify({days:[
  {date:'2031-04-01',country:'日本',place:'関西空港',activities:['夜便でパリへ'],spots:[''],night:false,kind:'outbound'},
  {date:'2031-04-02',country:'フランス',place:'パリ',activities:['印象派の名画をゆっくり見る','川沿いを散歩'],spots:['オルセー美術館','セーヌ川'],night:true,kind:'arrival'},
  {date:'2031-04-03',country:'フランス',place:'パリ',activities:['旧市街を散策'],night:true,kind:'stay'},
  {date:'2031-04-04',country:'フランス',place:'パリ',activities:['空港へ移動し帰国便へ'],spots:[''],night:false,kind:'return'},
  {date:'2031-04-05',country:'日本',place:'大阪',activities:['帰着'],spots:[''],night:false,kind:'home'}]})+'\n```';
 await page.locator('textarea[aria-label="チャットAIの返答"]').fill(reply);await page.click('button:text-is("旅行案に取り込む")');
 await page.waitForSelector('#plan:not([hidden]) .routeSummary');
 await page.click('button:text-is("この旅行案でよい（最終確認へ）")');await page.click('button:text-is("カレンダーに反映する")');await page.waitForURL(/schedule\.html/);
 const fr=new URL(page.url()).searchParams.get('trip');
 assert.equal(JSON.stringify(await page.evaluate(id=>TripStore.read(id).days[1].spots,fr)),JSON.stringify(['オルセー美術館','セーヌ川']));
 await open(fr,'2031-04-02');await waitCap(/Wikipedia「オルセー美術館」/);await waitCap(/Wikipedia「セーヌ川」/);
 const c5=await cards();assert.ok(c5.find(c=>/印象派の名画/.test(c.title)).map,'名所名で地図リンク');

 // 6) 南米：名所に一致する手元の写真（イグアスの滝）はそのまま
 const sa=await make('東京から南米へ。2030年6月1日から11日まで、大人2名、予算100万円。滝とタンゴを楽しみたい。');
 const plan=await page.evaluate(id=>TripStore.read(id).days,sa),fallsDay=plan.find(d=>d.activities.some(a=>/悪魔の喉笛/.test(a)));
 if(fallsDay){await open(sa,fallsDay.date);await page.waitForTimeout(300);assert.ok((await cards()).some(c=>/falls\.jpg/.test(c.img)&&/悪魔の喉笛/.test(c.title)),'イグアスは手元の滝の写真のまま')}
 await open('south-america','2030-05-21');assert.ok((await cards()).some(c=>/tongariki\.jpg/.test(c.img)));
 assert.deepEqual(errors,[],'ページのエラー: '+errors.join(' / '));

 // 7) 写真のサイトに接続できないとき：イラストのまま、案内を出す
 const ctx2=await browser.newContext(),p2=await ctx2.newPage(),req2=[];await mock(ctx2,req2,{down:true});
 await p2.goto(base+'index.html');await p2.evaluate(()=>TripStore.confirm('x',{origin:'東京',route:'フランス',start:'2030-06-03',end:'2030-06-03',booked:[]},[{date:'2030-06-03',country:'フランス',place:'パリ',activities:['オルセー美術館へ'],night:true,kind:'stay'}]));
 await p2.goto(base+'schedule.html?trip=x&date=2030-06-03&view=guide');
 await p2.waitForFunction(()=>/接続できなかった/.test(document.getElementById('photoStatus').textContent));
 assert.ok(await p2.$eval('#agenda .visit figure',f=>!!f.querySelector('svg')),'イラストのまま');
 console.log('PASS: 名所の写真（初期設定オン）日本語版→英語版→Commons、ChatGPTの名所名を優先、オフで通信なし、接続不可でもイラスト');
 await browser.close();server.close();process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
