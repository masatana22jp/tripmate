const caseDatabase = new Promise((resolve,reject)=>{
 const request=indexedDB.open('tripmate-arrangements',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('cases',{keyPath:'id'});
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
});
async function allCases(){
 const db=await caseDatabase;
 return new Promise((resolve,reject)=>{
  const request=db.transaction('cases').objectStore('cases').getAll();
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
}
// Read and change one record in a single transaction, including its attachments.
async function changeCase(id,change){
 const db=await caseDatabase;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('cases','readwrite'),store=tx.objectStore('cases'),request=store.get(id);
  request.onsuccess=()=>{try{store.put(change(request.result))}catch(error){tx.abort();reject(error)}};
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('保存できませんでした'));
 });
 try{localStorage.setItem('tripmate-case-update',crypto.randomUUID())}catch{/* IndexedDB has committed. Other tabs refresh on focus. */}
}
function calendarBookings(records){
 const dates={};
 for(const record of records){
  const b=record.booking;
  if(!b)continue;
  const company=record.vendors.find(v=>v.id===b.vendor);
  (dates[b.date]??=[]).push([b.time,record.title,'先方確認済み',[company?.name,b.meeting,b.contact,b.payment].filter(Boolean).join(' ／ '),record.id]);
 }
 return dates;
}

// 旅行を削除するとき、その旅行の手配案件（添付を含む）もまとめて消す。
async function deleteTripCases(tripId){
 const db=await caseDatabase;
 await new Promise((resolve,reject)=>{
  const tx=db.transaction('cases','readwrite'),store=tx.objectStore('cases'),request=store.getAll();
  request.onsuccess=()=>{for(const c of request.result)if(c.tripId===tripId)store.delete(c.id)};
  tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||new Error('手配案件を削除できませんでした'));
 });
 try{localStorage.setItem('tripmate-case-update',crypto.randomUUID())}catch{}
}
