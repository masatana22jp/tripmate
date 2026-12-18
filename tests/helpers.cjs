// テスト用：作成画面で希望を貼り付け、ChatGPT の返答の代わりに登録済みコースから作った返答を貼り付けて、旅行案まで進める。
async function planViaChat(page,text){
 await page.fill('#tripPaste textarea',text);await page.click('#tripPaste .primary:not([disabled])');
 await page.locator('textarea[aria-label="チャットAIの返答"]').waitFor();
 const reply=await page.evaluate(()=>{const dates=TripStore.dates(s.a.start,s.a.end),plan=RouteGuide.build(s.a,dates)||dates.map((date,i)=>({date,country:'',place:s.a.route,activities:['街を散策'],night:i<dates.length-1,kind:i?i===dates.length-1?'home':'stay':'outbound'}));
  return '旅程です。\n```json\n'+JSON.stringify({days:plan.map(d=>({date:d.date,country:d.country||'国',place:d.place,activities:d.activities,night:!!d.night,kind:d.kind||'stay'}))})+'\n```'});
 await page.locator('textarea[aria-label="チャットAIの返答"]').fill(reply);await page.click('button:text-is("旅行案に取り込む")');
 await page.waitForSelector('#plan:not([hidden]) .routeSummary');
}
module.exports={planViaChat};
