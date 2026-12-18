import {CreateMLCEngine} from './vendor/webllm/runtime-0.2.79.mjs';
let engine;
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){
   engine=await CreateMLCEngine('Qwen2.5-3B-Instruct-q4f32_1-MLC',{initProgressCallback:r=>self.postMessage({progress:r.text,ratio:r.progress})});
   self.postMessage({ready:true});return;
  }
  const reply=await engine.chat.completions.create({messages:[{role:'user',content:data.prompt}],response_format:{type:'json_object',schema:JSON.stringify(data.schema)},max_tokens:1600,temperature:0.35});
  self.postMessage({value:reply.choices[0].message.content});
 }catch(e){self.postMessage({error:String(e.message||e).slice(0,200)})}
};
