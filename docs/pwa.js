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
 const locale = /^vi(?:-|$)/i.test(navigator.language)?'vi':'zh-Hant';
 const version='1.0.12';
 const label = I18n.word;
 const repo='https://github.com/HailiangLoo/live-poker-ledger';
 const url=repo+'/releases/latest';
 function guideHelp(){
   const link=(path,title)=>`<a href="${repo}${path}" ${window.Ledger?'':'target="_blank"'} rel="noopener noreferrer">${title}</a>`;
   const format=link('/blob/main/format/ledger.md',label('GitHub 格式','GitHub 格式','GitHub format','định dạng trên GitHub'));
   const contact=link('/issues',label('联系开发者','聯絡開發者','Contact the developer','liên hệ nhà phát triển'));
   return `<div class="tourHelp"><div>${label(
     `从其他 App 导出后，可请 AI 按${format}转档。`,
     `從其他 App 匯出後，可請 AI 依${format}轉檔再匯入。`,
     `Export your old records and ask an AI assistant to convert them to the ${format} before importing.`,
     `Xuất dữ liệu từ ứng dụng cũ rồi nhờ AI chuyển sang ${format} trước khi nhập.`
   )}</div><div>${label(`有问题可${contact}，公开留言请勿附账本。`,`有問題可${contact}，公開留言請勿附帳本。`,`Questions? ${contact}. Issues are public. Keep backups private.`,`Nếu cần, hãy ${contact}. Không đính kèm sổ vào bài đăng công khai.`)}</div></div>`
 }
 let state = window.Ledger?'native':'loading', tryWeb = false;
 function status() {
   return `<span class="localStatus ${state}">${({
    native:label('本机保存','本機儲存','On device','Lưu trên máy'),
    loading:label('准备离线资源…','準備離線資源…','Preparing offline mode…','Chuẩn bị ngoại tuyến…'),
    ready:label('可离线使用','可離線使用','Offline ready','Dùng được ngoại tuyến'),
    online:label('离线未就绪，请联网重开','離線未就緒，請連網重開','Reconnect and reopen for offline use','Chưa sẵn sàng. Mở lại khi có mạng')
   })[state]}</span>`
 }
 function refresh(value) {
    state=value;
    document.querySelectorAll('.localStatus').forEach(node=>node.outerHTML=status())
 }
 async function start(){
   if (window.Ledger) return;
   // Use the original serialized ledger, before any edits or in-memory defaults.
   const hasBook=db.events.length||db.players.length||db.venues?.length||db.draft||db.setup||db.pokerHands?.length||db.pokerDraft||db.freeHands?.length||db.freeDraft;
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
   <li>${label('用 Safari 打开本页，点','用 Safari 打開本頁，點','Open this page in Safari. Tap ','Mở bằng Safari, nhấn')}<b>${shareIcon}${label('分享','分享','Share','Chia sẻ')}</b></li>
   <li>${label('向下滑，选「添加到主屏幕」','向下滑，選「加入主畫面」','Scroll to “Add to Home Screen”.','Cuộn xuống, chọn «Thêm vào MH chính»')}</li>
   <li>${label('如有「作为网页 App 打开」，保持开启。点「添加」。','若有「打開為網頁 App」，保持開啟，再點「加入」。','Leave “Open as Web App” on if shown, then tap “Add”.','Bật «Mở dưới dạng ứng dụng web» nếu có. Nhấn «Thêm».')}</li></ol>`
 }
 // Example rows are view inputs only. No ids, drafts or entries in the real book.
 let preview=null,step=0,previewSource,previewGames;
 function exampleGames(){
   if(previewGames)return previewGames;
   const day=shift(clock(),-1440).slice(0,10);
   const results=[1200,-800,3100,-2100,2600,1400,-1300,3200,2300,-1700,3500,1800];
   return previewGames=results.map((net,i)=>{
     const stake=i%3===1?2300:6600,{buy,mins,fee:entry}=rules[stake];
     const n=i===9?1:0,rb=buy*n,fee=entry*(1+n);
     const start=shift(day+(i%2?'T20:00':'T17:00'),-1440*Math.floor((results.length-1-i)/2));
     const cash=buy+rb+fee+net;
     const chips=Math.round((cash+(buy+entry)/100)*rules[stake].chips/buy/100)*100;
     const e={exampleIndex:i,kind:'cash',start,end:shift(start,mins),stake,buy,mins,entry,misc:0,fee,n,rb,net,cash,chips,
       rebuys:n?[{buy,fee:entry}]:[],grade:['B','A','B','C'][i%4]};
     // Exact equities for the dealt cards. Avoid running a simulation during onboarding.
     if(i===3)e.hands=[{hero:'Ac Kc',villain:'Qh Qd',board:'7c Qs 2c',street:'翻牌',pot:60000,cost:30000,got:0,eq:253/990}];
     if(i===10)e.hands=[{hero:'As Ah',villain:'Ks Kh',board:'',street:'翻前',pot:60000,cost:30000,got:60000,eq:(1410336+9308/2)/1712304}];
     return e
   })
 }
 function exampleReplay(){
   const seats=Array.from({length:10},(_,i)=>({type:[1,4,8].includes(i)?'unknown':'out',cards:[],stack:null}));
   seats[0]={type:'me',cards:TS.cards('As Qh'),stack:50000};
   seats[2]={type:'reg',cards:TS.cards('Ks Kd'),stack:45000};
   const lines=[
     [[4,'Fold',null,true],[8,'Fold',null,true],[0,'Raise',1200],[1,'Fold'],[2,'Call',800]],
     [[2,'Check'],[0,'Bet',1500],[2,'Call',1500]],
     [[2,'Check'],[0,'Check']],
     [[2,'Bet',3000],[0,'Call',3000]]
   ].map(street=>street.map(([seat,move,amount=null,auto=false])=>({seat,move,amount,auto})));
   const h={stake:2300,level:3,sb:200,bb:400,ante:400,button:0,seats,board:TS.cards('Qs 7d 2c Th 3s'),pots:[null,null,null,null],lines};
   const {table,caption,count}=HandBook.previewFrame(h,step);
   const end=step+1===count;
   return `<div class="notebook tourReplay">${table}<div class="tourControls">
     ${btn('‹','tour:prev','outline',`aria-label="${label('上一步','上一步','Previous','Trước')}" ${!step?'disabled':''}`)}
     <div aria-live="polite"><b>${esc(caption)}</b><small>${step+1} / ${count}</small></div>
     ${btn(end?'↻':'›','tour:'+(end?'reset':'next'),'outline',`aria-label="${end?T('重播'):label('下一步','下一步','Next','Sau')}"`)}
   </div></div>`
 }
 function tour(action){
   if(page!=='home'||storageIssue||db.events.length)return;
   if(action.startsWith('entry-')){
     if(!preview||!$('tourBody')||previewSource!==loadedBook)return;
     const e=previewGames?.[Number(action.slice(6))];
     if(e)sheet(nameOf(e),`<small class="accent">${label('虚构示例 · 仅供预览','虛構範例 · 僅供預覽','Fictional example · read only','Dữ liệu mẫu · Chỉ xem')}</small>
       ${sessionHeader(e,true)}${handSummary(e)}${handRows(e)}`);
     return
   }
   if(action==='finish'){
     // Only create a fresh blank book. The regular stale-write check protects other tabs.
     if(!loadedBook)persist();
     preview=null;step=0;previewGames=null
   }else if(['home','list','hand'].includes(action)){
     preview=action;step=0;previewSource=loadedBook
   }else if(preview==='hand'){
     step=action==='reset'?0:Math.max(0,step+(action==='next'?1:-1));
     const panel=$('tourBody');
     if(panel)panel.innerHTML=exampleReplay();
     return
   }
   render();root.scrollTop=0
 }
 function transcriptionGuide(){
   if(!HandText.online())return '';
   return `<div class="tourText">
     <b>${label('手牌转写','手牌轉寫','Hand transcription','Ghi bài bằng lời')}</b>
     <span>${T('手牌')} → ${label('记一手','記一手','Record hand','Ghi ván bài')} → ${T('文字对话')}</span>
     <p>${HandText.dictationTip()}</p><small>${HandText.retentionNote()}</small>
   </div>`
 }
 function guide(){
   const a=exampleGames();
   const tips={
     home:label('离桌后点下方「＋」→「结算一场」，填入实领，就能看到净利和时薪。','離桌後點下方「＋」→「結算一場」，填入實領，就能看到淨利和時薪。','After playing, tap + and settle a session. Enter your payout to see profit and hourly rate.','Khi rời bàn, nhấn «＋» → «Ghi kết quả». Nhập số thực nhận để xem lãi ròng và lãi theo giờ.'),
     list:label('点开任一场看结算明细。有跑马的场次，还能展开底池明细，对比这手的实际输赢和 EV。','點開任一場看結算明細。有跑馬的場次，還能展開底池明細，比較這手的實際輸贏和 EV。','Tap any session for the payout breakdown. For all-ins, expand the pot details to compare the actual result with EV.','Chạm một buổi để xem chi tiết. Nếu có all-in, mở chi tiết pot để so sánh kết quả thực và EV.'),
     hand:label('用左右键逐步回放。点下方「手牌」→「记一手」，可用图形或文字记录。','用左右鍵逐步回放。點下方「手牌」→「記一手」，可用圖形或文字記錄。','Step through the hand using the arrows. In Hands, record your own by tapping seats or describing the action.','Dùng mũi tên để xem từng bước. Chọn «Ván bài» → «Ghi ván bài» để ghi trên bàn hoặc bằng chữ.')
   };
   let body;
   if(preview==='home'){
     body=`<div class="dashboard">${headline(a,stats(a),TS.evSummary(a),'cash')}
       <section class="trends"><h2>${T('盈利走势')}</h2><div id="plotArea" data-example></div></section></div>`
   }else if(preview==='list'){
     const newest=a.slice().reverse(),by=daysInOrder(newest);
     for(const e of newest)by.get(dayOf(e)).push(e);
     body=[...by].map(pair=>dayMarkup(pair,true,'all')).join('')
   }else body=exampleReplay();
   return `<section class="tourIntro">
      <div class="spread"><div><h2>${label('新手引导','新手導覽','Quick tour','Hướng dẫn')}</h2>
      <small>${label('虚构示例，不会存入账本','虛構範例，不會存入帳本','Fictional data · never saved','Dữ liệu mẫu không lưu vào sổ')}</small></div>
      ${btn(label('开始记账','開始記帳','Start logging','Bắt đầu ghi'),'tour:finish','primary')}</div>
      ${seg('tour',preview,[['home',T('总览')],['list',T('明细')],['hand',T('手牌回放')]])}
      <p>${tips[preview]}</p>${preview==='home'?transcriptionGuide()+guideHelp():''}
    </section><div id="tourBody">${body}</div>
    ${preview==='hand'&&HandText.online()?`<section class="tourNote">${transcriptionGuide()}</section>`:''}
    <div class="tourFooter">${status()}${btn(T('导入数据'),'import','sub accent')}</div>`
 }
 function first(){
   const install=!installed&&!tryWeb;
   const links=install&&!apple?mobileLinks():'';
   if(previewSource!==loadedBook){preview=null;step=0;previewGames=null}
   const empty=!db.players.length&&!db.draft&&!db.setup&&!db.pokerHands?.length&&!db.pokerDraft&&!db.freeHands?.length&&!db.freeDraft;
   if(empty&&!(install&&apple)&&(preview||!loadedBook)){
     preview=preview||'home';previewSource=loadedBook;
     return links+guide()
   }
   const title=install&&apple?label('添加到主屏幕','加入主畫面','Add to Home Screen','Thêm vào màn hình chính'):T('记下第一场牌局');
   const intro=label('账本只存在这台设备上。记完后，请从右上角设置导出备份。','帳本只存在這台裝置上。記完後，請從右上角設定匯出備份。','Saved on this device. Export backups from Settings at the top right.','Sổ chỉ lưu trên thiết bị này. Ghi xong, mở cài đặt ở góc trên bên phải để sao lưu.');
   return links+`<section class="welcome">
     <div class="introMark"><img src="./icon-180.png" width="54" height="54" alt=""><div><b>Live Poker Ledger</b>${status()}</div></div>
     <h1>${title}</h1>
     ${install&&apple ? instructions()+`<p class="iosTip">${label('从主屏幕图标联网打开一次。看到「可离线使用」后再开始记账。Safari 试用的记录不会自动转移。','從主畫面圖示連網開啟一次。看到「可離線使用」後再開始記帳。Safari 試用的記錄不會自動轉移。','Open the Home Screen icon online once. Wait for “Offline ready” before logging. Safari trial data does not automatically transfer.','Mở từ biểu tượng màn hình chính khi có mạng. Đợi «Dùng được ngoại tuyến» rồi ghi. Dữ liệu thử trong Safari không tự chuyển.')}</p>`+
       btn(label('先在 Safari 试用','先在 Safari 試用','Try in Safari first','Thử trong Safari'),'tryWeb','outline')
      : `${firstActions()}
       ${btn(T('导入数据'),'import','outline')}
       ${empty?btn(label('查看虚构示例','查看虛構範例','View examples','Xem dữ liệu mẫu'),'tour:home','sub accent'):''}
       <small>${intro}</small>${guideHelp()}`}
   </section>`
 }
 function mobileLinks(){
   return `<section class="mobileLinks"><div><b>${label('手机安装','手機安裝','Get the app','Cài trên điện thoại')}</b>
    <a href="${url}/download/Live-Poker-Ledger-Android.apk" rel="noreferrer">Android · APK</a>
    <small>${label('iPhone 扫码后，在 Safari 里点分享，选「添加到主屏幕」。','iPhone 掃碼後，在 Safari 點分享，選「加入主畫面」。','Scan with iPhone, open in Safari and choose Share, then Add to Home Screen.','Quét mã bằng iPhone, mở Safari, nhấn Chia sẻ rồi chọn «Thêm vào MH chính».')}</small></div>
    <img src="./install.png" alt="QR" width="108" height="108"></section>`
 }
 let updateNote='';
 function showUpdate(msg){
   updateNote=msg;
   const node=document.getElementById('updateNote');
   if(node){node.hidden=!msg;node.textContent=msg}
 }
 function readyNote(){
   showUpdate(label('新版已就绪。保存后关闭所有牌账窗口，再从原图标打开。','新版已就緒。儲存後關閉所有牌帳視窗，再從原圖示開啟。','Update ready. Save, close all ledger windows and reopen the original icon.','Có bản mới. Lưu, đóng mọi cửa sổ Poker Ledger rồi mở lại từ biểu tượng cũ.'))
 }
 async function checkUpdate(){
   const button=document.querySelector('[data-do="updateWeb"]');
   if(button)button.disabled=true;
   showUpdate(label('检查中…','檢查中…','Checking…','Đang kiểm tra…'));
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
     showUpdate(label('未发现新版本。','未發現新版本。','No updates found.','Đã dùng bản mới nhất.'))
   }catch{showUpdate(label('无法检查更新，请联网后重试。','無法檢查更新，請連網後再試。','Connect to the internet and try again.','Không kiểm tra được. Thử lại khi có mạng.'))}
   finally{if(button)button.disabled=false}
 }
 function help(){
   return `<div class="versionPanel"><div class="lplStatus"><b>Live Poker Ledger · ${version}</b>${status()}</div>
     ${window.Ledger?'':`<div class="spread"><small>${label('更新请保留原图标和网站数据。','更新請保留原圖示和網站資料。','Keep the original icon and website data.','Giữ biểu tượng cũ và dữ liệu trang web khi cập nhật.')}</small>${btn(label('检查更新','檢查更新','Check for updates','Kiểm tra cập nhật'),'updateWeb','sub')}</div><small id="updateNote" role="status" ${updateNote?'':'hidden'}>${updateNote}</small>`}
     ${guideHelp()}${apple&&!installed?`<details><summary>${label('添加到主屏幕','加入主畫面','Add to Home Screen','Thêm vào màn hình chính')}</summary>${instructions()}</details>`:''}</div>`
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
   if(copyFailed)return `<small class="gold">${label('本机升级副本不可用，请导出完整备份。','本機升級副本無法使用，請匯出完整備份。','Local upgrade copy unavailable. Export a full backup.','Không có bản sao trước cập nhật. Hãy xuất bản đầy đủ.')}</small>`;
   if(!copy)return '';
   return `<details><summary>${label('升级前副本','升級前副本','Pre-update copy','Bản trước cập nhật')} · ${esc(copy.at.replace('T',' '))}</summary>
    <small>${label('只保留一份本机副本，清除网站数据也会删除它。可先下载，再从完整备份恢复。','只保留一份本機副本，清除網站資料也會刪除它。可先下載，再從完整備份還原。','One local copy. Clearing site data removes it. Download it first, then use Restore.','Chỉ giữ một bản trên máy. Xóa dữ liệu trang web cũng xóa bản này. Có thể tải về rồi khôi phục từ bản đầy đủ.')}</small>
    <div class="spread">${btn(label('下载副本','下載副本','Download copy','Tải bản sao'),'downloadCopy','sub accent')+btn(label('删除副本','刪除副本','Delete copy','Xóa bản sao'),'deleteCopy','sub neg')}</div></details>`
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
   if(!await ask(label('删除升级前副本？','刪除升級前副本？','Delete pre-update copy?','Xóa bản trước cập nhật?'),
       label('当前账本保留，副本删除后无法撤销。','目前帳本保留，副本刪除後無法復原。','Keeps your current ledger. Deleting this copy cannot be undone.','Giữ sổ hiện tại. Xóa bản sao không thể hoàn tác.'),
       label('删除副本','刪除副本','Delete copy','Xóa bản sao'),true))return;
   try{copy=await recovery('clear');document.getElementById('upgradeCopy').innerHTML=copyControls()}
   catch{toast(label('未能删除副本。','未能刪除副本。','Could not delete copy.','Không xóa được bản sao.'))}
 }
 function backupHelp(){
   if(window.Ledger)return '';
   const recoveryPanel=`<div id="upgradeCopy">${copyControls()}</div>`;
   if(!apple)return recoveryPanel;
   return `<div class="backupHint"><small>${label('在分享菜单选「储存到文件」，建议存入 iCloud 云盘。恢复时从「文件」选取 JSON。','在分享選單點「儲存到檔案」，建議存入 iCloud 雲碟。還原時從「檔案」選取 JSON。','Choose Save to Files in the share sheet. Save in iCloud Drive, then select the JSON in Files to restore.','Chọn «Lưu vào Tệp» trong mục chia sẻ. Nên lưu vào iCloud Drive. Để khôi phục, chọn JSON trong Tệp.')}</small>${btn(label('直接下载 JSON','直接下載 JSON','Download JSON','Tải JSON trực tiếp'),'downloadJSON','sub')}</div>`+recoveryPanel
 }
 async function exportJSON(name,bytes,download=false) {
   const file=new File([bytes],name,{type:'application/json'});
   if (!download && navigator.share) {
     try { if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]}); return} }
     catch(e) {if(e.name==='AbortError')return false}
   }
   const a=document.createElement('a'),src=URL.createObjectURL(file);
   a.href=src;a.download=name;
   const container=document.querySelector('dialog[open]')||document.body;
   container.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(src),60000)
 }
 return {version,start,locale,first,tour,exampleGames,help,backupHelp,manageCopy,checkUpdate,exportJSON,savePrevious,managePrevious,hasPrevious:()=>!!previous,openWeb:()=>{tryWeb=true;render();root.scrollTop=0}}
})();
