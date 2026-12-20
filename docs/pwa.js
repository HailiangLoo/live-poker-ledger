'use strict';
// The Android bridge stores the same ledger schema in app-private files.
const LPL = (() => {
 const installed = !!window.Ledger || !!navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
 const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 if(apple && !window.Ledger){
   const html=document.documentElement,view=window.visualViewport;
   html.dataset.ios=installed?'home':'tab';
   // Leave the Home Screen canvas full size. Keep taps and sheets inside the
   // visible WebView even if it is smaller at launch or while typing.
   let frame;
   function fit(){
     frame=0;
     if(view && Math.abs(view.scale-1)>.01)return; // preserve pinch zoom
     const h=window.innerHeight;
     if(!h)return;
     const top=Math.max(0,view?.offsetTop||0);
     const height=Math.min(h,view?.height||h);
     html.style.setProperty('--ios-height',height+'px');
     html.style.setProperty('--ios-top',top+'px');
     html.style.setProperty('--ios-bottom',Math.max(0,h-height-top)+'px')
   }
   function refit(){if(!frame)frame=requestAnimationFrame(fit)}
   fit();
   for(const event of ['resize','pageshow','orientationchange'])window.addEventListener(event,refit);
   document.addEventListener('visibilitychange',refit);
   view?.addEventListener('resize',refit);
   view?.addEventListener('scroll',refit)
 }
 const locale = 'zh-Hant';
 const version='0.9.24';
 const label = (cn,tw,en) => I18n.current==='en' ? en : I18n.current==='zh-Hant' ? tw : cn;
 const url = 'https://github.com/HailiangLoo/live-poker-ledger/releases/latest';
 let state = window.Ledger?'native':'loading', tryWeb = false;
 function status() {
   return `<span class="localStatus ${state}">${({
    native:label('本机保存','本機儲存','On device'),
    loading:label('准备离线资源…','準備離線資源…','Preparing offline mode…'),
    ready:label('可离线使用','可離線使用','Offline ready'),
    online:label('离线未就绪，请联网重开','離線未就緒，請連網重開','Reconnect and reopen for offline use')
   })[state]}</span>`
 }
 function refresh(value) {
    state=value;
    document.querySelectorAll('.localStatus').forEach(node=>node.outerHTML=status())
 }
 async function start(){
   if (window.Ledger) return;
   // Use the original serialized ledger, before any edits or in-memory defaults.
   const hasBook=db.events.length||db.players.length||db.draft||db.setup||db.pokerHands?.length||db.pokerDraft;
   keepCopy(!storageIssue&&hasBook?loadedBook:null);
   if (!('serviceWorker' in navigator) || !isSecureContext) return refresh('online');
   // WebKit decides whether a Home Screen app qualifies. Backups remain essential.
   if(installed && navigator.storage?.persist){
     (async()=>{try{if(!await navigator.storage.persisted())await navigator.storage.persist()}catch{}})()
   }
   const slow = setTimeout(()=>refresh('online'),18000);
   try {
     const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
     function watchWorker(){
       reg.installing?.addEventListener('statechange',()=>{if(reg.waiting)readyNote()});
       if(reg.waiting)readyNote()
     }
     reg.addEventListener('updatefound',watchWorker);
     watchWorker();
     await navigator.serviceWorker.ready;
     refresh('ready')
   } catch {refresh('online')}
   finally {clearTimeout(slow)}
 }
 const shareIcon='<svg width="18" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5 12 1l4 4M12 1v14M6 9H3v13h18V9h-3"/></svg>';
 function instructions() {
   return `<ol class="installSteps">
   <li>${label('用 Safari 打开本页，点','用 Safari 打開本頁，點','Open this page in Safari. Tap ')}<b>${shareIcon}${label('分享','分享','Share')}</b></li>
   <li>${label('向下滑，选「添加到主屏幕」','向下滑，選「加入主畫面」','Scroll to “Add to Home Screen”.')}</li>
   <li>${label('如有「作为网页 App 打开」，保持开启。点「添加」。','若有「打開為網頁 App」，保持開啟，再點「加入」。','Leave “Open as Web App” on if shown, then tap “Add”.')}</li></ol>`
 }
 function first(){
   const install=!installed&&!tryWeb;
   const title=install&&apple?label('添加到主屏幕','加入主畫面','Add to Home Screen'):T('记下第一场牌局');
   const intro=label('账本只存在这台设备上。记完后，请从右上角设置导出备份。','帳本只存在這台裝置上。記完後，請從右上角設定匯出備份。','Saved on this device. Export backups from Settings at the top right.');
   return `<section class="welcome">
     <div class="introMark"><img src="./icon-180.png" width="54" height="54" alt=""><div><b>Live Poker Ledger</b>${status()}</div></div>
     <h1>${title}</h1>
     ${install&&apple ? instructions()+`<p class="iosTip">${label('从主屏幕图标联网打开一次。看到「可离线使用」后再开始记账。Safari 试用的记录不会自动转移。','從主畫面圖示連網開啟一次。看到「可離線使用」後再開始記帳。Safari 試用的記錄不會自動轉移。','Open the Home Screen icon online once. Wait for “Offline ready” before logging. Safari trial data does not automatically transfer.')}</p>`+
       btn(label('先在 Safari 试用','先在 Safari 試用','Try in Safari first'),'tryWeb','outline')
      : `${firstActions()}
       ${btn(label('导入备份','匯入備份','Import backup'),'import','outline')}
       <small>${intro}</small>`}
   </section>
   ${install&&!apple ? `<section class="mobileLinks"><div><b>${label('手机安装','手機安裝','Get the app')}</b>
    <a href="${url}/download/Live-Poker-Ledger-Android.apk" rel="noreferrer">Android · APK</a>
    <small>${label('iPhone 扫码后，在 Safari 里点分享，选「添加到主屏幕」。','iPhone 掃碼後，在 Safari 點分享，選「加入主畫面」。','Scan with iPhone, open in Safari and choose Share, then Add to Home Screen.')}</small></div>
    <img src="./install.png" alt="QR" width="108" height="108"></section>`:''}`
 }
 let updateNote='';
 function showUpdate(msg){
   updateNote=msg;
   const node=document.getElementById('updateNote');
   if(node){node.hidden=!msg;node.textContent=msg}
 }
 function readyNote(){
   showUpdate(label('新版已就绪。保存后关闭所有牌账窗口，再从原图标打开。','新版已就緒。儲存後關閉所有牌帳視窗，再從原圖示開啟。','Update ready. Save, close all ledger windows and reopen the original icon.'))
 }
 async function checkUpdate(){
   const button=document.querySelector('[data-do="updateWeb"]');
   if(button)button.disabled=true;
   showUpdate(label('检查中…','檢查中…','Checking…'));
   try{
     const reg=await navigator.serviceWorker.getRegistration();
     if(!reg)throw Error();
     if(!reg.waiting&&!reg.installing)await reg.update();
     if(reg.waiting)return readyNote();
     const worker=reg.installing;
     if(worker){
       await new Promise((resolve,reject)=>{
         const timer=setTimeout(()=>done(false),30000);
         function done(ok){clearTimeout(timer);worker.removeEventListener('statechange',watch);ok?resolve():reject()}
         function watch(){
           if(worker.state==='redundant')done(false);
           else if(!['installing','parsed'].includes(worker.state))done(true)
         }
         worker.addEventListener('statechange',watch);watch()
       });
       return readyNote()
     }
     showUpdate(label('未发现新版本。','未發現新版本。','No updates found.'))
   }catch{showUpdate(label('无法检查更新，请联网后重试。','無法檢查更新，請連網後再試。','Connect to the internet and try again.'))}
   finally{if(button)button.disabled=false}
 }
 function help(){
   return `<div class="versionPanel"><div class="lplStatus"><b>Live Poker Ledger · ${version}</b>${status()}</div>
     ${window.Ledger?'':`<div class="spread"><small>${label('更新请保留原图标和网站数据。','更新請保留原圖示和網站資料。','Keep the original icon and website data.')}</small>${btn(label('检查更新','檢查更新','Check for updates'),'updateWeb','sub')}</div><small id="updateNote" role="status" ${updateNote?'':'hidden'}>${updateNote}</small>`}
     ${apple&&!installed?`<details><summary>${label('添加到主屏幕','加入主畫面','Add to Home Screen')}</summary>${instructions()}</details>`:''}</div>`
 }
 // Independent undo points for updates and explicit replacements. Neither
 // reading nor deleting one of them can modify the active ledger.
 let copy=null,copyFailed=false,previous=null;
 function recovery(action,raw,slot='upgrade',expected=copy){
   return new Promise((resolve,reject)=>{
     const open=indexedDB.open('live-poker-ledger.recovery',1);
     open.onupgradeneeded=()=>open.result.createObjectStore('copies');
     let blocked=false;
     open.onblocked=()=>{blocked=true;reject(Error())};
     open.onerror=()=>reject(open.error);
     open.onsuccess=()=>{
       const store=open.result;
       if(blocked){store.close();return}
       try{
         const tx=store.transaction('copies','readwrite'),table=tx.objectStore('copies');
         const read=table.get(slot);
         let record;
         read.onsuccess=()=>{
           record=read.result;
           if(action==='read')return;
           if(action==='clear'){
             if(!record||!expected||record.at!==expected.at||record.version!==expected.version||record.raw!==expected.raw)return;
             record={version};
           }else if(slot==='restore'){
             if(localStorage.getItem(key)!==raw){tx.abort();return}
             record={version,raw,at:TS.clock()};
           }else{
             if(record?.version===version)return;
             if(typeof record?.version==='string'&&record.version.localeCompare(version,'en',{numeric:true})>0)return;
             if(raw)record={version,raw,at:TS.clock()};
             else if(record?.raw||storageIssue)return;
             else record={version}
           }
           table.put(record,slot)
         };
         tx.oncomplete=()=>resolve(record?.raw?record:null);
         tx.onabort=()=>reject(tx.error)
       }catch(e){reject(e)}
       finally{store.close()}
     }
   })
 }
 function copyControls(){
   if(copyFailed)return `<small class="gold">${label('本机升级副本不可用，请导出完整备份。','本機升級副本無法使用，請匯出完整備份。','Local upgrade copy unavailable. Export a full backup.')}</small>`;
   if(!copy)return '';
   return `<details><summary>${label('升级前副本','升級前副本','Pre-update copy')} · ${esc(copy.at.replace('T',' '))}</summary>
    <small>${label('只保留一份本机副本，清除网站数据也会删除它。可先下载，再从完整备份恢复。','只保留一份本機副本，清除網站資料也會刪除它。可先下載，再從完整備份還原。','One local copy. Clearing site data removes it. Download it first, then use Restore.')}</small>
    <div class="spread">${btn(label('下载副本','下載副本','Download copy'),'downloadCopy','sub accent')+btn(label('删除副本','刪除副本','Delete copy'),'deleteCopy','sub neg')}</div></details>`
 }
 function refreshPrevious(){
   const node=document.getElementById('restoreCopy');
   if(node)node.innerHTML=previousControls()
 }
 async function savePrevious(raw){
   previous=await recovery('save',raw,'restore');
   if(previous?.raw!==raw)throw Error();
   refreshPrevious()
 }
 async function managePrevious(remove,name){
   if(!previous)return;
   if(!remove)return exportJSON(name,previous.raw,true);
   previous=await recovery('clear',null,'restore',previous);
   refreshPrevious();
   if(previous)throw Error()
 }
 async function keepCopy(raw){
   recovery('read',null,'restore').then(result=>{previous=result;refreshPrevious()}).catch(()=>{});
   try{copy=await recovery('save',raw)}
   catch{copyFailed=true}
   const node=document.getElementById('upgradeCopy');
   if(node)node.innerHTML=copyControls()
 }
 async function manageCopy(remove){
   if(!copy)return;
   if(!remove)return exportJSON('Poker-Ledger-'+copy.at.replace('T','_').replace(':','-')+'.json',copy.raw,true);
   if(!await ask(label('删除升级前副本？','刪除升級前副本？','Delete pre-update copy?'),
       label('当前账本保留，副本删除后无法撤销。','目前帳本保留，副本刪除後無法復原。','Keeps your current ledger. Deleting this copy cannot be undone.'),
       label('删除副本','刪除副本','Delete copy'),true))return;
   try{copy=await recovery('clear');document.getElementById('upgradeCopy').innerHTML=copyControls()}
   catch{toast(label('未能删除副本。','未能刪除副本。','Could not delete copy.'))}
 }
 function backupHelp(){
   if(window.Ledger)return '';
   const recoveryPanel=`<div id="upgradeCopy">${copyControls()}</div>`;
   if(!apple)return recoveryPanel;
   return `<div class="backupHint"><small>${label('在分享菜单选「储存到文件」，建议存入 iCloud 云盘。恢复时从「文件」选取 JSON。','在分享選單點「儲存到檔案」，建議存入 iCloud 雲碟。還原時從「檔案」選取 JSON。','Choose Save to Files in the share sheet. Save in iCloud Drive, then select the JSON in Files to restore.')}</small>${btn(label('直接下载 JSON','直接下載 JSON','Download JSON'),'downloadJSON','sub')}</div>`+recoveryPanel
 }
 async function exportJSON(name,bytes,download=false) {
   const file=new File([bytes],name,{type:'application/json'});
   if (!download && navigator.share) {
     try { if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]}); return} }
     catch(e) {if(e.name==='AbortError')return}
   }
   const a=document.createElement('a'),src=URL.createObjectURL(file);
   a.href=src;a.download=name;
   const container=document.querySelector('dialog[open]')||document.body;
   container.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(src),60000)
 }
 return {start,locale,first,help,backupHelp,manageCopy,checkUpdate,exportJSON,savePrevious,managePrevious,hasPrevious:()=>!!previous,openWeb:()=>{tryWeb=true;render();root.scrollTop=0}}
})();
