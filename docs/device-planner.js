const DevicePlanner=(()=>{
 const options={expectedInputs:[{type:'text',languages:['ja']}],expectedOutputs:[{type:'text',languages:['ja']}]};
 async function nativeStatus(){try{return await globalThis.LanguageModel?.availability(options)||'unavailable'}catch{return 'unavailable'}}
 async function hasGPU(){try{return !!(await navigator.gpu?.requestAdapter())}catch{return false}}
 const text={type:'string'};
 function record(properties){return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}}
 const day=record({date:text,country:text,place:text,activities:{type:'array',items:text},night:{type:'boolean'},kind:{type:'string',enum:['outbound','arrival','stay','transfer','return','home']}});
 const schema=record({days:{type:'array',items:day}});
 async function native(signal,status){
  const session=await LanguageModel.create({...options,signal,monitor:m=>m.addEventListener('downloadprogress',e=>status('モデルをダウンロード中',e.loaded))});
  return {async ask(prompt,schema){const fork=await session.clone({signal});try{return await fork.prompt(prompt,{responseConstraint:schema,signal})}finally{fork.destroy()}},close:()=>session.destroy()};
 }
 async function gpu(signal,status){
  const worker=new Worker('device-worker.mjs',{type:'module'});
  function run(data){return new Promise((resolve,reject)=>{
   signal.throwIfAborted();
   const abort=()=>finish(reject,signal.reason);
   function finish(fn,value){signal.removeEventListener('abort',abort);worker.onmessage=worker.onerror=null;fn(value)}
   signal.addEventListener('abort',abort,{once:true});
   worker.onerror=()=>finish(reject,Error('端末用モデルを起動できませんでした。'));
   worker.onmessage=({data:r})=>{if(r.progress!==undefined)status(r.progress,r.ratio);else if(r.error)finish(reject,Error(r.error));else finish(resolve,r.value)};
   worker.postMessage(data)
  })}
  try{await run({type:'init'});return {ask:(prompt,schema)=>run({prompt,schema}),close:()=>worker.terminate()}}catch(e){worker.terminate();throw e}
 }
 async function build(a,dates,ask,progress,signal){
  const input=Object.fromEntries(['origin','route','companions','budget','transport','interests','pace','other','booked'].map(k=>[k,Array.isArray(a[k])?a[k]:String(a[k]||'').slice(0,650)]));
  if(input.interests===input.other)delete input.other;
  const brief='旅行編集者として、日本語で実現可能な旅を提案する。出発地からの往復、滞在日数、移動時間、興味・予算を考慮し、移動日を詰め込まない。実在する地名・名所を使い、便名・価格・空席は断定しない。旅行条件 '+JSON.stringify(input)+'。旅行期間 '+dates[0]+' 〜 '+dates.at(-1)+'。';
  let outline='';if(dates.length>4){progress('周遊順と滞在日数を考えています…');outline=JSON.parse(await ask(brief+'全期間の訪問順、各都市の宿泊数、移動日を400字以内で設計。JSON {route:"..."}。',record({route:text}))).route}
  const plan=[];
  for(let i=0;i<dates.length;i+=4){
   signal.throwIfAborted();const batch=dates.slice(i,i+4);
   progress(batch[0]+' 〜 '+batch.at(-1)+' の旅程を作成中…');
   const prompt=brief+'全体の周遊案 '+outline+'。直前の日 '+JSON.stringify(plan.at(-1)||'出発前')+'。次の日付だけを順番通り1日1件で出力：'+batch.join('、')+'。各日には国、具体的な滞在都市、名所とそこでの体験・移動手段を含む予定2〜3件、宿泊の有無を記入。旅行最終日は帰着。JSON形式は {"days":[{"date":"YYYY-MM-DD","country":"国名","place":"都市","activities":["体験"],"night":true,"kind":"stay"}]}。';
   for(let attempt=0;attempt<2;attempt++){signal.throwIfAborted();const raw=await ask(prompt+(attempt?' 日付の一致、件数、具体的な都市と予定を再確認。':''),schema);
    try{plan.push(...validateRoute(JSON.parse(raw).days,batch));break}catch{if(attempt)throw Error('日程の形式を整えられませんでした。もう一度作成できます。')}
   }
  }
  return validateRoute(plan,dates)
 }
 return {nativeStatus,hasGPU,native,gpu,build};
})();
