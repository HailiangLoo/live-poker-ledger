'use strict';
// The Android bridge stores the same ledger schema in app-private files.
const LPL = (() => {
 const installed = !!window.Ledger || !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
 const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 const locale = 'zh-Hant';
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
   if (!('serviceWorker' in navigator) || !isSecureContext) return refresh('online');
   const slow = setTimeout(()=>refresh('online'),18000);
   try {
     await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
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
      : `<p>${T('离桌后选档位，填入实领即可。正在打牌时，可以先开十人桌。')}</p>
       ${btn(T('＋　补记一场'),'new','primary')}
       <div class="two">${btn(T('现场开桌'),'nav:table','outline')+btn(label('导入备份','匯入備份','Import backup'),'import','outline')}</div>
       <small>${intro}</small>`}
   </section>
   ${install&&!apple ? `<section class="mobileLinks"><div><b>${label('手机安装','手機安裝','Get the app')}</b>
    <a href="${url}/download/Live-Poker-Ledger-Android.apk" rel="noreferrer">Android · APK</a>
    <small>${label('iPhone 扫码后，在 Safari 里点分享，选「添加到主屏幕」。','iPhone 掃碼後，在 Safari 點分享，選「加入主畫面」。','Scan with iPhone, open in Safari and choose Share, then Add to Home Screen.')}</small></div>
    <img src="./install.png" alt="QR" width="108" height="108"></section>`:''}`
 }
 function help(){
   return `<div class="lplStatus"><b>Live Poker Ledger · 0.8.9</b>${status()}</div>
     <small>${label('时间按台北当地时间显示。请定期导出备份，尤其在清理数据或换设备前。','時間按臺北當地時間顯示。請定期匯出備份，尤其在清除資料或更換裝置前。','Times are shown in Taipei time. Export regularly, especially before clearing data or changing devices.')}</small>
     ${apple&&!installed?`<details><summary>${label('添加到主屏幕','加入主畫面','Add to Home Screen')}</summary>${instructions()}</details>`:''}`
 }
 async function exportJSON(name,bytes) {
   const file=new File([bytes],name,{type:'application/json'});
   if (navigator.share && navigator.canShare?.({files:[file]})) {
     try { await navigator.share({files:[file]}); return }
     catch(e) {if(e.name==='AbortError')return}
   }
   const a=document.createElement('a'),src=URL.createObjectURL(file);
   a.href=src;a.download=name;
   const container=document.querySelector('dialog[open]')||document.body;
   container.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(src),60000)
 }
 return {start,locale,first,help,exportJSON,openWeb:()=>{tryWeb=true;render();root.scrollTop=0}}
})();
