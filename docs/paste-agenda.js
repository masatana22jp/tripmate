function mountAgenda(task,reference,refresh){
 const id=TripStore.scope();return Paste.pane(document.getElementById('agendaPaste'),{title:task?'やることをまとめて貼り付ける':'予定をまとめて貼り付ける',hint:'日付・時刻・内容を行ごとに整理します。同じ日の予定は日付を省けます。',example:task?'12/19 空港送迎の料金を確認\n12/20 公園の入場券を購入':'12/19 14:30 空港からホテルへ\n18:00 港で夕食',button:task?'TODOに追加':'カレンダーに追加',parse:text=>Paste.notes(text,reference()||new Date().toLocaleDateString('sv-SE')),
 draw(rows,out){for(const r of rows)out.append(Paste.el('p',[r.date,r.time,r.title].filter(Boolean).join('　')));return !!rows.length},
 save(rows){const key=task?'tripmate:manual:'+id:'tripmate-calendar-events'+(id===TripStore.legacy?'':':'+id);
 const data=JSON.parse(localStorage.getItem(key)||(task?'[]':'{}'));let count=0;
 for(const r of rows){if(task){const title=[r.time,r.title].filter(Boolean).join(' ');if(data.some(t=>t.date===r.date&&t.title===title))continue;data.push({id:crypto.randomUUID(),date:r.date,title,kind:'その他'})}
 else{const entries=data[r.date]??=[];if(entries.some(e=>e[0]===r.time&&e[1]===r.title))continue;entries.push([r.time,r.title,'予定','貼り付けた予定'])}count++}
 localStorage.setItem(key,JSON.stringify(data));refresh(rows[0].date,data);return count?count+'件を追加しました。':'同じ内容は登録済みです。'}});
}
