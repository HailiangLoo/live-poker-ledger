'use strict';
// Automatic restore points. They live outside the ledger in their own store and only hold
// bytes the ledger has already loaded and checked. Nothing in this file writes the ledger.
const Vault=(()=>{
 const word=I18n.word;
 const form=/^(\d{8})T(\d{6})-([\d.]{1,12})-([uabc])-(\d{1,7})-(\d{1,7})-(\d{1,9})-([0-9a-f]{8})$/;
 const least=3,most=24,room=40e6,day=86400000;
 let names=[],failed=false,memo,queue=Promise.resolve(),away=[],outside=null;
 const release=()=>typeof LPL==='undefined'?'0':LPL.version;
 function parse(name){
   const m=form.exec(name);
   return m&&{name,day:m[1].replace(/(....)(..)(..)/,'$1-$2-$3'),time:m[2].slice(0,2)+':'+m[2].slice(2,4),version:m[3],slot:m[4],events:+m[5],hands:+m[6],size:+m[7],mark:m[8]}
 }
 function mark(s){
   let h=0x811c9dc5;
   for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),0x01000193);
   return (h>>>0).toString(16).padStart(8,'0')
 }
 function base(mode,fn){
   return new Promise((resolve,reject)=>{
     const open=indexedDB.open(key+'.points',1);
     setTimeout(()=>reject(Error()),8000);
     open.onupgradeneeded=()=>open.result.createObjectStore('points');
     open.onerror=()=>reject(open.error);
     open.onblocked=()=>reject(Error());
     open.onsuccess=()=>{
       const data=open.result;
       try{
         const tx=data.transaction('points',mode,{durability:'strict'}),out=fn(tx.objectStore('points'));
         tx.oncomplete=()=>resolve(out.result);
         tx.onabort=()=>reject(tx.error||Error())
       }catch(e){reject(e)}
       finally{data.close()}
     }
   })
 }
 const device=()=>native?.savePoint?{
   list:async()=>native.listPoints().split('\n').filter(Boolean),
   // Java copies the stored file itself. Only ask while it still holds these bytes.
   save:async(name,raw)=>{if(loadedBook!==raw||!native.savePoint(name))throw Error()},
   read:async name=>native.readPoint(name),
   drop:async name=>{native.deletePoint(name)}
 }:native?null:{
   list:()=>base('readonly',t=>t.getAllKeys()),
   save:async(name,raw)=>{
     await base('readwrite',t=>t.put(raw,name));
     if(await base('readonly',t=>t.get(name))!==raw)throw Error()
   },
   read:name=>base('readonly',t=>t.get(name)),
   drop:name=>base('readwrite',t=>{t.delete(name);return {}})
 };
 async function list(){
   return (await device().list()).filter(n=>form.test(n)).sort()
 }
 // Every day of the last week, then one a week, then one a month. The three newest, the two
 // latest updates and the point with the most records always stay. Within a day, week or month a
 // copy with more records than the newer ones stays too, so a deletion cannot push it out.
 function surplus(items,today){
   const all=items.map(parse).sort((a,b)=>a.name<b.name?1:-1),safe=new Set(all.slice(0,least).map(p=>p.name)),seen=new Map(),drop=[];
   for(const p of all.filter(p=>p.slot==='u').slice(0,2))safe.add(p.name);
   if(all.length)safe.add(all.reduce((a,b)=>b.events+b.hands>a.events+a.hands?b:a).name);
   let count=safe.size,size=all.reduce((n,p)=>n+(safe.has(p.name)?p.size:0),0);
   for(const p of all){
     const at=Date.parse(p.day),age=(Date.parse(today)-at)/day;
     const bucket=age<8?p.day+p.slot:age<57?'w'+Math.floor(at/day/7):'m'+p.day.slice(0,7);
     const rows=p.events+p.hands,top=seen.get(bucket)??-1,fits=rows>top&&count<most&&size+p.size<=room;
     if(!safe.has(p.name)){
       if(!fits){drop.push(p.name);continue}
       count++;size+=p.size
     }
     seen.set(bucket,Math.max(top,rows))
   }
   return drop
 }
 async function keep(slot,raw,events,hands){
   names=await list();
   const last=names.length?parse(names.at(-1)):null,now=Date.now()+8*3600000,prior=last?Date.parse(last.day+'T'+last.time+':'+last.name.slice(13,15)+'Z'):0;
   // Names sort by time, so two copies made in the same second still need an order.
   const at=new Date(prior>=now-1000&&prior<now+60000?prior+1000:now).toISOString(),today=at.slice(0,10);
   const code=mark(raw),same=!!last&&last.mark===code&&last.size===raw.length,updated=!last||last.version!==release();
   if(same&&!updated&&!(slot==='c'&&last.slot==='b')){
     // Before an import or a club record, the point on file must really be readable, not only carry the right name.
     if(slot!=='c')return;
     const kept=await Promise.resolve(device().read(last.name)).catch(()=>'');
     if(kept&&kept.length===raw.length&&mark(kept)===code)return
   }
   if(slot==='a'){
     if(updated)slot='u';
     else if(names.map(parse).some(p=>p.day===today&&'ua'.includes(p.slot)))return
   }
   const name=[at.slice(0,19).replace(/[-:]/g,''),release(),slot,events,hands,raw.length,code].join('-');
   await device().save(name,raw);
   // The new point is safely stored before anything older goes.
   const old=names.filter(n=>{const p=parse(n);return n!==name&&(slot==='b'&&p.slot==='b'&&p.day===today&&p.events<=events&&p.hands<=hands||same&&'uc'.includes(slot)&&p.slot==='b'&&n===last.name)});
   names=[...new Set([...names,name])].sort();
   for(const n of new Set([...old,...surplus(names.filter(n=>!old.includes(n)),today)])){
     if(n===name||names.length<=least)continue;
     names=names.filter(x=>x!==n);
     await device().drop(n).catch(()=>{})
   }
 }
 // a: first open of the day, or of a new version. b: after changes and on leaving. c: when an import asks to
 // go ahead, so the copy is done before the answer and nothing waits for it.
 function capture(slot){
   const raw=loadedBook,hands=(db.pokerHands?.length||0)+(db.freeHands?.length||0);
   let held;
   try{held=native||readStored()===raw}catch{held=false}
   // A stale window must not replace the points of a newer one. Java makes the same check itself.
   if(!held||!device()||storageIssue||!raw||raw==='!'||!(db.events.length||db.players.length||hands||db.draft||db.pokerDraft||db.freeDraft))return queue;
   const events=db.events.length;
   return queue=queue.then(()=>keep(slot,raw,events,hands)).then(()=>{failed=false},()=>{failed=true}).then(outward).then(refresh)
 }
 // Android also keeps the newest point in Download/Live Poker Ledger, so an uninstall cannot reach it.
 // Nobody has to choose a folder. outside: null until the first check, then whether the copy is there.
 function reach(){
   const all=native.listOutside();
   if(all==='!')throw Error();
   return all.split('\n').filter(n=>form.test(n)).sort()
 }
 // Copies are only added, never replaced or removed. To keep their number reasonable, a change waits
 // for a new record or hand, another day or version, an import, or three hours since the last copy.
 function outward(){
   if(!native?.copyOut)return;
   try{
     away=reach();
     const a=names.length&&parse(names.at(-1)),before=a&&away.filter(n=>n<=a.name).at(-1),b=before&&parse(before);
     // Measured from now, so the last small edit of a day is copied when the app is next opened.
     const now=Date.now()+8*3600000,today=new Date(now).toISOString().slice(0,10);
     const due=a&&(!b||b.day!==today||a.version!==b.version||a.slot==='c'||a.events!==b.events||a.hands!==b.hands||now-Date.parse(b.day+'T'+b.time+'Z')>=3*3600000);
     if(!due||b&&a.mark===b.mark&&a.size===b.size)outside=true;
     else{
       // A damaged point must not travel. Write it again if the open ledger is what it held.
       const whole=s=>!!s&&s.length===a.size&&mark(s)===a.mark,sound=()=>whole(native.readPoint(a.name));
       if(!(sound()||whole(loadedBook)&&native.savePoint(a.name)&&sound())||!native.copyOut(a.name))outside=false
     }
   }catch{outside=false}
 }
 // Java answers once the bytes were read back.
 window.copiedOut=ok=>{
   outside=ok;
   try{away=reach()}catch{outside=false}
   refresh()
 };
 function refresh(){
   for(const node of document.querySelectorAll('.vaultPoints'))node.innerHTML=rows();
   // Update the reminder where it stands. Redrawing the page would lose the scroll position.
   const main=document.querySelector('.shell.home main'),old=main?.querySelector(':scope>.vaultCard:not(.clubCard)');
   if(old)old.outerHTML=card();
   else if(main&&native){
     const live=main.querySelector(':scope>.liveBanner');
     if(live)live.insertAdjacentHTML('afterend',card());else main.insertAdjacentHTML('afterbegin',card())
   }
 }
 // The first screen is drawn before start(), so read this when it is first needed.
 function recall(){
   if(!memo){
     try{memo=JSON.parse((native?native.loadVault?.():localStorage.getItem(key+'.vault'))||'{}')||{}}catch{memo={}}
     // Android may close the app behind its file picker, and the message about that export gets lost.
     const at=+native?.exportedAt?.();
     if(memo.wait&&at>=memo.wait)remember({at,n:db.events.length,later:0,wait:0})
   }
   return memo
 }
 function remember(change){
   memo={...recall(),...change};
   try{const s=JSON.stringify(memo);if(native)native.saveVault?.(s);else localStorage.setItem(key+'.vault',s)}catch{}
 }
 // The period last chosen on a page stays on this device. Looking around never writes the ledger.
 const RANGES=['all','today','week','month','7','30','90','180'];
 const ranges=()=>Object.fromEntries(['home','stats'].map(p=>[p,recall().ranges?.[p]]).filter(([,r])=>RANGES.includes(r)));
 const keepRange=(p,r)=>{if((p==='home'||p==='stats')&&RANGES.includes(r)&&ranges()[p]!==r)remember({ranges:{...ranges(),[p]:r}})};
 // Marks of the club notices already shown on this phone. null: never looked yet.
 const notices=()=>Array.isArray(recall().notices)?recall().notices.filter(x=>/^[a-z0-9]{1,16}$/.test(x)):null;
 const keepNotices=list=>remember({notices:[...new Set(list)].slice(-60)});
 // Small things other screens keep on this phone, outside the ledger and its backups.
 const memoOf=k=>recall()[k],keepMemo=(k,v)=>remember({[k]:v});
 function start(){
   if(!device())return;
   if(!storageIssue&&loadedBook)capture('a');
   else queue=queue.then(list).then(x=>{names=x;if(x.length&&(page==='home'||storageIssue)&&!modal.open)render()}).catch(()=>{});
   const leave=()=>{capture('b')};
   document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
   window.addEventListener('pagehide',leave);
   const flush=window.flushLedgerDraft;
   window.flushLedgerDraft=()=>{flush?.();leave()};
   // Saving stays untouched. Look twice a minute whether the stored ledger moved on, then copy it.
   let last=loadedBook;
   setInterval(()=>{if(loadedBook!==last){last=loadedBook;leave()}},30000)
 }
 const when=p=>p.day.slice(5).replace('-','/')+' '+p.time;
 const amount=p=>word('{0} 笔 · {1} 手','{0} 筆 · {1} 手','{0} records · {1} hands','{0} mục · {1} ván').replace('{0}',fmt(p.events)).replace('{1}',fmt(p.hands));
 const reason=p=>({
   u:word('更新到 {0} 时','更新到 {0} 時','Opened after updating to {0}','Khi cập nhật lên {0}').replace('{0}',p.version),
   a:word('当天第一次打开','當天第一次開啟','First opened that day','Lần mở đầu trong ngày'),
   b:word('当天最后一次改动','當天最後一次改動','Last change that day','Thay đổi cuối trong ngày'),
   c:word('导入数据前','匯入資料前','Before an import','Trước khi nhập dữ liệu')
 })[p.slot];
 function rows(){
   if(!device())return '';
   const warn=failed?`<small class="gold">${word('自动恢复点没有存成功，请现在导出一份备份。','自動恢復點沒有存成功，請現在匯出一份備份。','The automatic restore point was not saved. Export a backup now.','Chưa lưu được điểm khôi phục. Hãy xuất bản sao lưu ngay.')}</small>`:'';
   const spot=away.length&&outside?`<small class="vaultAway">${word('自动备份：{0}，共 {1} 份。存在手机的 Download / Live Poker Ledger 文件夹，卸载 App 后还在。旧备份不会被替换或删除。要恢复时点「导入数据」，自己选一份。','自動備份：{0}，共 {1} 份。存在手機的 Download / Live Poker Ledger 資料夾，解除安裝 App 後還在。舊備份不會被取代或刪除。要恢復時點「匯入資料」，自己選一份。','Automatic backup: {0}, {1} files. Kept in Download / Live Poker Ledger on this phone, even after an uninstall. Older backups are never replaced or deleted. To restore, tap Import data and pick a file.','Sao lưu tự động: {0}, {1} tệp. Lưu trong thư mục Download / Live Poker Ledger, vẫn còn sau khi gỡ ứng dụng. Bản cũ không bị thay hay xóa. Để khôi phục, chọn Nhập dữ liệu rồi chọn một tệp.').replace('{0}',when(parse(away.at(-1)))).replace('{1}',away.length)}</small>`:
     native?.copyOut&&outside===false?`<small class="gold">${missed()}</small>`:'';
   if(!names.length)return warn+spot;
   const points=names.map(parse).reverse();
   return warn+spot+`<details class="vault" ${storageIssue?'open':''}><summary>${word('自动恢复点','自動恢復點','Restore points','Điểm khôi phục')} · ${points.length} · ${when(points[0])}</summary>
     <small>${word('更新版本后、每天第一次打开时、有改动后和导入数据前都会自动留一份，存在本机的独立空间。近 7 天每天保留，更早的按周和按月保留。','更新版本後、每天第一次開啟時、有改動後和匯入資料前都會自動留一份，存在本機的獨立空間。近 7 天每天保留，更早的按週和按月保留。','A copy is kept on this device after an update, when you first open the app each day, after changes and before an import. Daily for a week, then weekly and monthly.','Ứng dụng tự giữ một bản trên máy sau khi cập nhật, khi mở lần đầu trong ngày, sau khi có thay đổi và trước khi nhập dữ liệu. Giữ từng ngày trong một tuần, sau đó theo tuần và tháng.')} ${native?
       word('卸载 App 会一起删掉。','解除安裝 App 會一起刪掉。','Uninstalling removes them.','Gỡ ứng dụng sẽ xóa các bản này.'):word('移除 App 或清除网站数据会一起删掉。','移除 App 或清除網站資料會一起刪掉。','Removing the app or clearing site data deletes them.','Gỡ ứng dụng hoặc xóa dữ liệu trang web sẽ xóa các bản này.')}</small>
     ${points.map(p=>`<div class="spread vaultPoint"><span><b>${when(p)}</b><small>${esc(reason(p))} · ${amount(p)}</small></span>${btn(word('恢复','恢復','Restore','Khôi phục'),'vault:restore:'+p.name,'sub accent',`aria-label="${word('恢复','恢復','Restore','Khôi phục')} ${when(p)}"`)}</div>`).join('')}</details>`
 }
 const missed=()=>word('自动备份没有存成功，请手动备份一份。','自動備份沒有存成功，請手動備份一份。','The automatic backup was not saved. Save one yourself.','Chưa sao lưu tự động được. Hãy tự lưu một bản.');
 const panel=()=>`<div class="vaultPoints">${rows()}</div>`;
 // Android 10 and later copy by themselves and only speak up when that fails. An iPhone web app cannot
 // write files alone, so ask there, quietly: once a month at most, for one day, never because of an update.
 const alone=()=>!!native?.copyOut&&!/Android 9\b/.test(navigator.userAgent);
 function quiet(n){
   const now=Date.now();
   let m=recall();
   if(m.v!==release()){
     remember({v:release(),since:m.since||now,later:Math.max(m.later||0,now+3*day)});
     return true
   }
   if(now<(m.later||0)||m.at&&m.n===n)return true;
   if(m.asked&&now>=m.asked&&now-m.asked<day)return false;
   if(now-Math.max(m.at||0,m.asked||0,m.since||now)<30*day)return true;
   remember({asked:now});
   return false
 }
 function card(){
   if(!db.events.length&&!loadedBook&&names.length){
     const p=parse(names.at(-1));
     return `<div class="vaultCard"><b>${word('找到这台设备的自动恢复点','找到這台裝置的自動恢復點','Restore point found on this device','Có điểm khôi phục trên máy này')}</b>
       <small>${when(p)} · ${amount(p)}</small>${btn(word('查看并恢复','查看並恢復','Review and restore','Xem và khôi phục'),'vault:restore:'+p.name,'primary smallbtn')}</div>`
   }
   if(alone()&&outside!==false&&!failed)return '';
   const now=Date.now(),n=db.events.length;
   if(n<5||!alone()&&quiet(n))return '';
   const memo=recall();
   if(alone()&&(now<(memo.later||0)||memo.at&&(now-memo.at<14*day||memo.n===n)))return '';
   const age=alone()?missed():memo.at?word('上次备份到别处是 {0} 天前。','上次備份到別處是 {0} 天前。','Last backup outside this device: {0} days ago.','Lần sao lưu ra ngoài gần nhất: {0} ngày trước.').replace('{0}',Math.floor((now-memo.at)/day)):
     word('这台设备还没有备份记录。','這台裝置還沒有備份記錄。','No backup recorded on this device yet.','Máy này chưa ghi nhận bản sao lưu nào.');
   const go=/iPhone|iPad|iPod/.test(navigator.userAgent)&&!native?word('存到 iCloud 云盘','存到 iCloud 雲碟','Save to iCloud Drive','Lưu vào iCloud Drive'):word('备份一份','備份一份','Back up now','Sao lưu ngay');
   return `<div class="vaultCard"><small>${age}</small><div class="row">${btn(go,'vault:offsite','outline smallbtn accent')}${btn(word('以后','以後','Later','Để sau'),'vault:later','sub small')}</div></div>`
 }
 async function handle(k,name){
   if(k==='later'){remember({later:Date.now()+(alone()?7:30)*day});return render()}
   if(k==='offsite'){if(!native)settings();return act('export')}
   if(k!=='restore'||!form.test(name))return;
   const p=parse(name),raw=await device().read(name).catch(()=>null);
   if(!raw||raw.length!==p.size||mark(raw)!==p.mark)
     throw Error(word('这个恢复点读不出来，请换一个时间。','這個恢復點讀不出來，請換一個時間。','This restore point cannot be read. Pick another one.','Không đọc được điểm khôi phục này. Hãy chọn điểm khác.'));
   return window.receiveLedger(raw)
 }
 // Android reports a finished export later, through a message.
 const exporting=(book=true)=>remember({wait:book?Date.now():0});
 function exported(){remember({at:Date.now(),n:db.events.length,later:0,wait:0});refresh()}
 return {start,capture,ranges,keepRange,notices,keepNotices,memo:memoOf,keepMemo,safe:()=>!failed,panel,card,handle,exporting,exported,waiting:()=>!!recall().wait,surplus,parse}
})();
