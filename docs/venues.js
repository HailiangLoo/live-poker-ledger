'use strict';
// A venue is an optional extension. Missing venueId is the built-in TS venue.
// Never index a custom game by its price: two venues can sell different stacks at the same price.
const Venues=(()=>{
 const builtin='ts',word=I18n.word;
 const title=()=>word('场地与级别','場地與級別','Venues & stakes','Địa điểm và mức');
 const label=()=>word('场地','場地','Venue','Địa điểm');
 const home=()=>word('TS 淡水','TS 淡水','TS Tamsui','TS Tamsui');
 const catalog=()=>db.venues||[];
 const list=()=>catalog().filter(v=>v.id!==builtin);
 const multi=()=>list().length>0;
 const active=()=>db.activeVenue&&!place(db.activeVenue)?.archived?db.activeVenue:builtin;
 const all=()=>db.allVenues===true;
 const view=()=>all()?'all':active();
 const place=id=>catalog().find(v=>v.id===id);
 const venue=e=>e?.venueId||builtin;
 const name=id=>id==='all'?word('全部场地','全部場地','All venues','Tất cả địa điểm'):id===builtin?home():place(id)?.name||home();
 const stamp=(id=active())=>id===builtin?{}:{venueId:id};
 const key=e=>e.structure?.id||e.stake;
 const token=k=>String(k).startsWith('t-')?k:Number(k);
 const price=r=>r.buy+r.fee;
 const levelName=r=>[fmt(price(r)),r.label].filter(Boolean).join(' · ');
 // Numeric keys always mean the original TS terms. Editing a preset only replaces its slot for new games.
 const rule=k=>typeof k==='object'?k?.structure||TS.rules[k?.stake]:TS.rules[k]||catalog().flatMap(v=>v.tiers).find(t=>t.id===k);
 const initial=k=>({...TS.rules[k],label:'',cut:1,round:100,hph:TS.defaultHph,...(+k===6600?{lateMins:50}:{})});
 const slot=k=>'t-ts'+k;
 const isSlot=k=>stakes.some(([n])=>slot(n)===k);
 // An edited TS preset and its original numeric key share one place in the list.
 const tierId=k=>typeof k==='number'?slot(k):k;
 const hidden=(v,k)=>!!v?.archivedTiers?.includes(tierId(k));
 function allTiers(id){
   const tiers=place(id)?.tiers||[],options=tiers.filter(t=>!isSlot(t.id)).map(t=>[t.id,levelName(t)]);
   if(id!==builtin)return options;
   return stakes.map(([n,l])=>{
     const t=tiers.find(t=>t.id===slot(n));
     return t?[t.id,levelName(t)]:[n,l]
   }).concat(options)
 }
 function choices(id=active()){
   const v=place(id);
   return v?.archived?[]:allTiers(id).filter(([k])=>!hidden(v,k))
 }
 function current(k,id=active()){
   const options=choices(id);
   return options.find(([n])=>n===k||n===slot(k))?.[0]??options[0]?.[0]??null
 }
 function compact(id=active()){
   const options=choices(id);
   return options.length<=4&&options.every(([,l])=>l.length<=6)
 }
 const stakeClass=id=>compact(id)?'seg':'seg venueStakes';
 function terms(k){
   const r=rule(k);
   if(!r)throw Error(T('级别'));
   if(!r.id)return {stake:Number(k)};
   const owner=catalog().find(v=>v.tiers.includes(r));
   return {stake:price(r),venueId:owner.id,structure:clone(r)}
 }
 const describe=e=>e.structure?levelName(e.structure):fmt(e.stake);
 const context=e=>all()&&multi()?`<span class="venueBadge">${esc(name(venue(e)))}</span>`:'';
 const flag=()=>context(stamp());
 const summary=e=>[multi()?name(venue(e)):'',describe(e)].filter(Boolean).join(' · ');
 const rate=(e,left)=>e.structure?(e.structure.lateMins&&left>=0&&left<=e.structure.lateMins?e.structure.level3Fee:e.structure.fee):TS.fee(e.stake,left);
 let source='header';
 const inFilter=e=>all()||active()===venue(e);
 // Keep old buy-ins reachable after a default price changes.
 function filterKey(e){
   const k=key(e);
   if(isSlot(k)&&slot(e.stake)===k&&!e.structure.label)return String(e.stake);
   return e.structure?k+'-'+e.stake:String(k)
 }
 function filterStakes(){
   // Archived records remain available for historical filters, even when no longer offered for new games.
   const groups=all()?[builtin,...list().filter(v=>!v.archived).map(v=>v.id)]:[active()];
   const rows=new Map();
   function add(e){
     const k=filterKey(e);
     if(!rows.has(k))rows.set(k,(multi()&&all()?name(venue(e))+' · ':'')+describe(e))
   }
   for(const id of groups)for(const [k] of choices(id))add(terms(k));
   for(const e of db.events)if(e.kind==='cash'&&inFilter(e))add(e);
   return [...rows]
 }
 function select(id){
   if(id==='all'){db.allVenues=true;return}
   if(id!==builtin&&(!place(id)||place(id).archived))throw Error(T('场地已不可用'));
   if(source!=='menu')delete db.allVenues;
   if(id===builtin)delete db.activeVenue;else db.activeVenue=id
 }
 function refresh(){
   if((/^\d+$/.test(scope)||scope.startsWith('t-'))&&!filterStakes().some(([k])=>k===scope))scope=defaultScope();
   filterExpanded=false;
   ledgerState={top:0,shown:LEDGER_BATCH};
   root.scrollTop=0;
   render()
 }
 const numeric=(v,lo=0,hi=999999999)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
 const text=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length<=max;
 const idOK=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'-[a-z0-9]{1,42}$').test(id);
 function validTier(t){
   return !!t&&idOK(t.id,'t')&&text(t.label,16)&&numeric(t.buy,1)&&numeric(t.fee)&&numeric(t.chips,1)&&numeric(t.mins,1,1440)&&
     Number.isFinite(t.cut)&&t.cut>=0&&t.cut<=100&&numeric(t.round,1)&&(t.hph==null||TS.validHph(t.hph))&&
     (t.levelMins==null||numeric(t.levelMins,1,t.mins))&&
     (t.halfFee==null||numeric(t.halfFee,0,t.fee))&&(t.level3Fee==null||numeric(t.level3Fee,0,t.fee))&&
     (t.lateMins==null||t.level3Fee!=null&&numeric(t.lateMins,1,t.mins))&&
     Array.isArray(t.levels)&&t.levels.length<=20&&t.levels.every(r=>Array.isArray(r)&&r.length===3&&r.every(n=>numeric(n))&&r[1]>0&&r[1]>=r[0])
 }
 function validate(book){
   const vs=book.venues??[],ids=new Set(),owners=new Map(),names=new Set(['TS 淡水','TS Tamsui'].map(n=>nicknameKey(n)));
   const fail=()=>{throw Error(word('请核对场地与级别','請核對場地與級別','Check venues and stakes','Kiểm tra địa điểm và mức'))};
   if(!Array.isArray(vs)||(book.version===3)!==(vs.length>0))fail();
   for(const v of vs){
     if(!v||ids.has(v.id)||!text(v.name,24)||!v.name||!Array.isArray(v.tiers))fail();
     if(v.id===builtin?v.name!=='TS 淡水':!idOK(v.id,'v')||names.has(nicknameKey(v.name)))fail();
     if(v.archived!==undefined&&(typeof v.archived!=='boolean'||v.id===builtin&&v.archived))fail();
     names.add(nicknameKey(v.name));ids.add(v.id);
     for(const t of v.tiers){
       if(!validTier(t)||owners.has(t.id)||isSlot(t.id)&&v.id!==builtin)fail();
       owners.set(t.id,v.id)
     }
     if(v.archivedTiers!==undefined){
       const keys=v.archivedTiers;
       if(!Array.isArray(keys)||new Set(keys).size!==keys.length||
          keys.some(k=>owners.get(k)!==v.id&&!(v.id===builtin&&isSlot(k))))fail()
     }
   }
   if(book.activeVenue!=null&&(!ids.has(book.activeVenue)||book.activeVenue===builtin))fail();
   if(book.allVenues!=null&&typeof book.allVenues!=='boolean')fail();
   for(const e of [...book.events,book.draft,...(book.pokerHands||[]),book.pokerDraft]){
     if(!e)continue;
     if(e.venueId!=null&&!ids.has(e.venueId))fail();
     if(e.structure!=null){
       if(!validTier(e.structure)||owners.get(e.structure.id)!==e.venueId||price(e.structure)!==e.stake||
          e.kind!=null&&(e.kind!=='cash'||e.buy!==e.structure.buy))fail()
     }else if(e.kind==='cash'&&e.venueId)fail()
   }
 }
 function merge(incoming){
   for(const v of incoming.venues||[]){
     const old=place(v.id);
     if(!old){
       const row=clone(v);
       let seq=2;
       while(list().some(x=>nicknameKey(x.name)===nicknameKey(row.name)))row.name=v.name.slice(0,17)+' ('+(seq++)+')';
       (db.venues??=[]).push(row)
     }else{
       // Local choices win for known tiers. Preserve the state of each newly imported tier.
       for(const t of v.tiers)if(!old.tiers.some(x=>x.id===t.id)){
         old.tiers.push(clone(t));
         if(!isSlot(t.id)&&hidden(v,t.id))(old.archivedTiers??=[]).push(t.id)
       }
     }
   }
 }
 function header(locked){
   const caption=name(locked?venue(locked):view());
   const body=`<b>♠</b><span>${esc(caption)}</span>`;
   return locked?`<div class="brand row venueBrand" title="${esc(caption)}">${body}</div>`:
     btn(body+'<i aria-hidden="true"></i>','venues:header','brand row venueBrand',`aria-haspopup="dialog" aria-label="${label()} · ${esc(caption)}"`)
 }
 function ensureVenue(id){
   if(id===builtin&&!place(id))(db.venues??=[]).push({id,name:'TS 淡水',tiers:[]});
   return place(id)
 }
 // A record can move to another venue. What was paid is a fact, so only a stake of the same price is
 // picked for it. Without one, the session keeps its own terms, listed at the new venue on save.
 const offered=home=>[builtin,...list().filter(v=>!v.archived||v.id===home).map(v=>v.id)];
 function picker(id,e,home=venue(e),title=`<small>${label()}</small>`){
   const own=esc(venue(e)),caption=esc(name(venue(e)));
   return offered(home).length<2?'':`<div class="spread venueField">${title}<input type="hidden" id="${id}" value="${own}" data-initial="${own}" data-home="${esc(home)}">
     ${btn(`<span>${caption}</span>`,'pickVenue:'+id,'pill durationKey',`aria-haspopup="dialog" aria-label="${label()} · ${caption}"`)}</div>`
 }
 // The phone's own list ignores the app's colours, so the choices open in the app's second sheet.
 function pick(id){
   const field=$(id);
   aux.innerHTML=`<div class="stack vBody venueChoice"><div class="spread"><h2 id="auxTitle">${label()}</h2>${btn(T('取消'),'auxClose','sub')}</div>
     <div class="venueRows">${offered(field.dataset.home).map(v=>{
       const on=v===field.value;
       return `<div class="venueRow">${btn(`<span>${esc(name(v))}</span>`,'pickedVenue:'+id+':'+v,'venueSelect'+(on?' on':''),`aria-pressed="${on}"`)}</div>`
     }).join('')}</div></div>`;
   const box=aux.firstElementChild;
   aux.addEventListener('close',()=>box.remove(),{once:true});
   aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
 }
 function picked(id,to){
   const field=$(id);
   aux.close();
   if(!field||field.value===to)return;
   const key=field.parentElement.querySelector('button');
   field.value=to;
   key.firstElementChild.textContent=name(to);
   key.setAttribute('aria-label',label()+' · '+name(to));
   field.dispatchEvent(new Event('change',{bubbles:true}))
 }
 function assign(e,id,home){
   if(id!==builtin&&id!==home&&(!place(id)||place(id).archived))throw Error(T('场地已不可用'));
   delete e.venueId;Object.assign(e,stamp(id))
 }
 function carry(e,id){
   const r=rule(e);
   if(!r||r.buy!==e.buy||price(r)!==e.stake)return null;
   const t={...(r.id?clone(r):initial(e.stake)),id:'t-'+uid()},names=allTiers(id).map(([,n])=>n),base=(t.label||fmt(t.chips)).slice(0,11).trim();
   for(let n=1;names.includes(levelName(t));n++)t.label=base+(n>1?' ('+n+')':'');
   return validTier(t)?{stake:price(t),venueId:id,structure:t}:null
 }
 function move(e,id,fresh=false){
   const v=place(id),stack=rule(e)?.chips;
   if(id!==builtin&&(!v||v.archived))throw Error(T('场地已不可用'));
   const rank=k=>(hidden(v,k)?2:0)+(rule(k).chips===stack?0:1);
   const same=allTiers(id).map(([k])=>k).filter(k=>rule(k).buy===e.buy&&price(rule(k))===e.stake).sort((a,b)=>rank(a)-rank(b))[0];
   const k=same??(fresh?current(2300,id):null);
   if(k!=null)return terms(k);
   const own=carry(e,id);
   if(!own)throw Error(word('「{0}」没有这个价位的级别，请先在「场地与级别」添加。','「{0}」沒有這個價位的級別，請先在「場地與級別」新增。','{0} has no stake at this price. Add it under Venues & stakes first.','{0} chưa có mức giá này. Hãy thêm trong «Địa điểm và mức» trước.').replace('{0}',()=>name(id)));
   return own
 }
 const unlisted=e=>!!e.structure&&!rule(e.structure.id);
 function adopt(e){
   if(!unlisted(e))return;
   const v=ensureVenue(e.venueId);
   if(!v)throw Error(T('场地已不可用'));
   v.tiers.push(clone(e.structure))
 }
 const unlistedNote=e=>unlisted(e)?word('「{0}」还没有这个级别，保存时会一并加上。','「{0}」還沒有這個級別，儲存時會一併加上。','{0} does not list this stake yet. Saving adds it.','{0} chưa có mức này. Khi lưu sẽ thêm vào.').replace('{0}',()=>name(venue(e))):'';
 // Say where a record went when the current view does not show that venue.
 const elsewhere=e=>inFilter(e)?'':' · '+word('已记到「{0}」','已記到「{0}」','now under {0}','đã ghi ở {0}').replace('{0}',()=>name(venue(e)));
 // Only links at this venue count. A saved structure keeps its identity even after repricing.
 function referenced(id,k){
   const records=[...db.events,db.draft,...(db.pokerHands||[]),db.pokerDraft,...(db.freeHands||[]),db.freeDraft,HandText.pending()?.seed];
   return records.some(e=>{
     if(!e||venue(e)!==id)return false;
     if(k==null)return true;
     if(e.structure)return e.structure.id===tierId(k);
     if(e.stake==null)return false;
     // Older standalone hands can have a price but no template ID.
     return !e.kind&&e.stake===price(rule(k))
   })
 }
 function removal(id,x){
   const v=place(id);
   if(v?.archived||id!==builtin&&!v||x==null&&id===builtin)return null;
   const row=x==null?null:choices(id).find(([k])=>String(k)===x);
   if(x!=null&&!row)return null;
   const k=row?.[0],preset=k!=null&&isSlot(tierId(k));
   const archive=preset||referenced(id,k);
   const verb=archive?T(row?'归档级别':'归档场地'):T(row?'删除级别':'删除场地');
   return {v,k,archive,verb,caption:row?name(id)+' · '+row[1]:name(id)}
 }
 function removalButton(id,x){
   const info=removal(id,x);
   return info?btn(info.verb,'catalogRemove:'+id+(x==null?'':':'+x),'sub vRemove'+(info.archive?'':' neg')):''
 }
 function archiveList(id){
   const rows=id?allTiers(id).filter(([k])=>hidden(place(id),k)).map(([k,n])=>[id+':'+k,n]):
     list().filter(v=>v.archived).map(v=>[v.id,v.name]);
   if(!rows.length)return '';
   return `<details class="vArchive"><summary>${T(id?'已归档级别':'已归档场地')} · ${rows.length}</summary>
     ${rows.map(([key,n])=>`<div><span>${esc(n)}</span>${btn(T('恢复'),'catalogRestore:'+key,'sub accent',`aria-label="${esc(T('恢复')+' '+n)}"`)}</div>`).join('')}
     </details>`
 }
 async function removeItem(id,x){
   const info=removal(id,x);
   if(!info)return;
   const {k,archive,caption,verb,v}=info;
   const note=archive?T('归档后不再出现在新建选项里。历史记录和草稿保留，可随时恢复。'):
     k==null?T('没有关联记录。将一并删除此场地的 {0} 个级别，无法撤销。',v.tiers.length):T('没有关联记录。删除后无法撤销。');
   const hint=archive&&k==null?T('旧账可在「全部场地」查看。'):'';
   const dirty=$('vForm')?.dataset.dirty?T('未保存的更改会丢失。'):'';
   if(!await ask(verb+' · '+caption,note+hint+dirty,verb,!archive))return;
   change(()=>{
     const now=removal(id,x);
     if(!now||now.archive!==archive||now.caption!==caption)throw Error(staleMessage());
     if(k!=null){
       if(archive)(ensureVenue(id).archivedTiers??=[]).push(tierId(k));
       else now.v.tiers=now.v.tiers.filter(t=>t.id!==k)
     }else{
       if(db.activeVenue===id){delete db.activeVenue;db.allVenues=true}
       if(archive)now.v.archived=true;
       else db.venues=db.venues.filter(item=>item.id!==id)
     }
     if(!db.venues.length){delete db.venues;db.version=2}
   });
   refresh();
   if(k==null)manage();else detail(id)
 }
 function restoreItem(id,x){
   const v=place(id);
   if(!v)return;
   if(x==null){
     if(!v.archived)return;
     change(()=>delete v.archived)
   }else{
     const row=allTiers(id).find(([k])=>String(k)===x);
     if(v.archived||!row||!hidden(v,row[0]))return;
     change(()=>{
       v.archivedTiers=v.archivedTiers.filter(k=>k!==tierId(row[0]));
       if(!v.archivedTiers.length)delete v.archivedTiers
     })
   }
   refresh();
   if(x==null)manage();else detail(id)
 }
 function settingsRow(){
   return btn(`<b>${title()}</b><span>${esc(name(view()))}　›</span>`,'venues:settings','outline venueSetup')
 }
 function menu(){
   return all()?btn(esc(name(active()))+' ▾','venues:menu','venuePicker'):''
 }
 function addStake(){
   return btn('＋ '+word('添加限时级别','新增限時級別','Add timed stake','Thêm mức tính giờ'),'tierEdit:'+active(),'outline full')
 }
 function manage(origin=source){
   source=origin;
   const target=origin==='menu',selected=target?active():view();
   const row=id=>{
     const group=id==='all',on=selected===id;
     const count=group?'':`<small>${choices(id).length}${word(' 个级别',' 個級別',' stakes',' mức')}</small>`;
     const edit=group?'':btn(T('管理')+' ›','venue:'+id,'sub smallbtn');
     return `<div class="venueRow">${btn(`<span>${esc(name(id))}</span>${count}`,'chooseVenue:'+id,'venueSelect'+(on?' on':''),`aria-pressed="${on}"`)}${edit}</div>`
   };
   sheet(target?word('记到哪个场地','記到哪個場地','Record at','Ghi ở đâu?'):title(),`<div class="vBody stack">
     <div class="venueRows">${target?'':row('all')}${row(builtin)}${list().filter(v=>!v.archived).map(v=>row(v.id)).join('')}</div>
     ${btn('＋ '+word('添加场地','新增場地','New venue','Thêm địa điểm'),'venueNew','primary')}
     ${target?'':archiveList()}
     <small>${target?word('仍然查看全部场地。','仍然查看全部場地。','The view stays on all venues.','Vẫn xem mọi địa điểm.'):word('下次打开沿用本次选择。玩家库共用。','下次開啟沿用本次選擇。玩家庫共用。','Your selection is remembered. Player profiles are shared.','Ghi nhớ lựa chọn. Dùng chung danh sách người chơi.')}</small>
     ${origin==='header'?'':btn('‹ '+T('返回'),target?'new':'settings','sub')}</div>`)
 }
 function detail(id){
   const options=choices(id);
   sheet(name(id),`<div class="vBody stack">
    ${id===builtin?'':`<div class="vRename">${input('venueRename',label(),name(id),'text','maxlength="24"')}${btn(word('改名','改名','Rename','Đổi tên'),'venueRename:'+id,'outline')}</div>`}
    <small>${options.length?word('点级别修改默认值。已开场和历史记录不变。','點級別修改預設值。已開場和歷史紀錄不變。','Tap a stake to edit defaults for new sessions.','Chạm mức để sửa mặc định. Giữ nguyên buổi cũ và đang chơi.'):word('已可记录锦标赛、奥马哈和收支。限时桌请先添加级别。','已可記錄錦標賽、奧馬哈和收支。限時桌請先新增級別。','Ready for tournaments, Omaha and transactions. Add a stake to track timed games.','Có thể ghi giải đấu, Omaha và thu chi. Thêm mức trước khi ghi bàn tính giờ.')}</small>
    <div class="venueRows">${options.map(([k,title])=>{
      const t=rule(k);
      const body=`<span><b>${esc(title)}</b><small>${fmt(t.buy)} + ${fmt(t.fee)} · ${I18n.chips(t.chips)} · ${dur(t.mins)}</small></span>`;
      return btn(body+'<span>›</span>','tierEdit:'+id+':'+k,'venueTier')
    }).join('')}</div>
    ${btn('＋ '+word('添加级别','新增級別','Add stake','Thêm mức'),'tierEdit:'+id,'primary')}
    ${archiveList(id)}
    <div class="vManageFoot">${btn('‹ '+title(),'venues:'+source,'sub')}${id===builtin?'':removalButton(id)}</div></div>`)
 }
 function newVenue(){
   sheet(word('添加场地','新增場地','New venue','Thêm địa điểm'),`<div class="vBody stack" id="vForm">
    ${input('vName',label(),'','text',`maxlength="24" placeholder="${word('俱乐部或分店名称','俱樂部或分店名稱','Club or branch name','Tên CLB hoặc chi nhánh')}"`)}
    <small>${word('只填名称即可，级别可以稍后添加。','只填名稱即可，級別可以稍後新增。','You can add stakes later.','Chỉ cần tên. Thêm mức sau cũng được.')}</small>
    <div class="vFoot">${btn('‹ '+T('返回'),'venues:'+source,'sub')}${btn(word('保存并选用','儲存並選用','Save & use','Lưu và chọn'),'venueSave','primary')}</div></div>`);
   $('vForm').oninput=()=>{$('vForm').dataset.dirty='1';$('err').textContent=''}
 }
 const optional=(id,l,v,max=999999999)=>input(id,l,v??'','number',`max="${max}" placeholder="—"`);
 function levelRow([sb='',bb='',ante=0]=[]){
   const field=(label,v)=>`<input type="number" min="0" inputmode="numeric" aria-label="${label}" value="${esc(v)}">`;
   return `<div class="vBlinds">${field('SB',sb)}${field('BB',bb)}${field('BBA',ante)}${btn('×','removeBlind','sub','aria-label="'+T('移除')+'"')}</div>`
 }
 function form(id,tierId){
   const existing=tierId?(TS.rules[tierId]?initial(tierId):rule(tierId)):null;
   const intro=name(id)+' · '+(existing?word('编辑级别','編輯級別','Edit stake','Sửa mức'):word('添加级别','新增級別','Add stake','Thêm mức'));
   sheet(intro,`<div class="vBody stack" id="vForm">
    ${existing||!choices(builtin).length?'':`<div><small>${word('套用 TS 默认值（选填）','套用 TS 預設值（選填）','Start with TS defaults (optional)','Dùng mẫu TS (tùy chọn)')}</small><div class="vCopies four">${choices(builtin).map(([value,caption])=>btn(esc(caption),'copyTier:'+value,'outline')).join('')}</div></div>`}
    <div id="vFields" class="stack"></div>
    <small id="vPreview" aria-live="polite"></small>
    ${existing?`<small>${word('只用于新牌局，已开场和历史记录不变。','只用於新牌局，已開場和歷史紀錄不變。','Applies to new sessions only.','Chỉ dùng cho buổi mới. Giữ nguyên buổi cũ và đang chơi.')}</small>${removalButton(id,tierId)}`:''}
    <div class="vFoot">${btn('‹ '+T('返回'),'venue:'+id,'sub')}${btn(T('保存'),'tierSave:'+id+':'+(tierId||''),'primary')}</div></div>`);
   $('vForm').oninput=()=>{
     $('vForm').dataset.dirty='1';
     $('err').textContent='';
     preview()
   };
   fill(existing||(id===builtin?{cut:1,round:100}:{}))
 }
 function fill(t){
   $('vFields').innerHTML=`<div class="two">
     ${input('vBuy',T('本金'),t.buy,'number','required')}${input('vFee',T('行政费'),t.fee??0,'number','required')}
     ${input('vChips',T('起始码量'),t.chips,'number','required')}${input('vMins',word('时长（分钟）','時長（分鐘）','Duration (min)','Thời lượng (phút)'),t.mins,'number','required')}
   </div>
   <div class="two">${input('vLabel',word('级别简称（选填）','級別簡稱（選填）','Label (optional)','Tên ngắn (tùy chọn)'),t.label||'','text',`maxlength="16" placeholder="${word('例如 晚场','例如 晚場','e.g. Evening','VD Buổi tối')}"`)}
    <label>${T('手数/h')}<input type="number" inputmode="decimal" step="any" required id="vHph" value="${t.hph??TS.defaultHph}"></label></div>
   <details class="vExtras"><summary>${word('奖池与取整','獎池與取整','Payout rules','Quỹ và làm tròn')}<small id="vPayoutInfo"></small></summary>
    <div class="two">
     <label>${word('扣买入比例（%）','扣買入比例（%）','Buy-in deduction (%)','Trừ theo mua vào (%)')}<input type="number" id="vCut" inputmode="decimal" min="0" max="100" value="${t.cut??0}"></label>
     ${input('vRound',word('取整单位（元）','取整單位（元）','Round to (NT$)','Làm tròn (NT$)'),t.round??1)}
    </div>
   </details>
   <details class="vExtras"><summary>${word('盲注结构','盲注結構','Blind schedule','Cấu trúc blind')} · <span id="vLevelCount"></span></summary>
    <small>${word('每行一级。无前注填 0，也可以整段留空。','每列一級。無前注填 0，也可以整段留空。','One level per row. Use 0 for no ante. Levels are optional.','Mỗi dòng một cấp. Không ante nhập 0. Có thể bỏ trống cả phần.')}</small>
    <div class="vBlinds"><small>SB</small><small>BB</small><small>BBA</small></div>
    <div id="vLevels">${(t.levels||[]).map(levelRow).join('')}</div>
    ${btn('＋ '+word('增加一级','增加一級','Add level','Thêm cấp'),'addBlind','outline full')}
    ${optional('vLevelMins',word('每级分钟数（选填）','每級分鐘數（選填）','Minutes per level (optional)','Phút mỗi cấp (tùy chọn)'),t.levelMins,1440)}
   </details>
   <details class="vExtras"><summary>${word('重购与优惠','重購與優惠','Rebuys & discounts','Mua thêm và ưu đãi')}<small id="vFeeInfo"></small></summary>
    <small>${word('重购沿用同组本金和码量。优惠留空时收原价，实付可手改。','重購沿用同組本金和碼量。優惠留空時收原價，實付可手改。','Rebuys use the same principal and stack. Leave discounts blank for standard fees.','Mua thêm cùng vốn và chip. Để trống ưu đãi để giữ giá gốc. Có thể sửa phí thực trả.')}</small>
    ${optional('vHalf',word('半服金额','半服金額','Reduced fee','Nửa phí'),t.halfFee)}
    <div class="two">${optional('vLate',word('后段行政费','後段行政費','Late fee','Phí cuối buổi'),t.level3Fee)}${optional('vWindow',word('最后几分钟起','最後幾分鐘起','Last N minutes','Số phút cuối'),t.lateMins,1440)}</div>
    <small>${word('只填后段行政费时，重购手选。','只填後段行政費時，重購手選。','Without a time, select the late fee manually.','Nếu chỉ đặt phí cuối buổi, tự chọn khi mua thêm.')}</small>
   </details>`;
   preview()
 }
 function readTier(id){
   const value=k=>$('v'+k).valueAsNumber;
   const t={id,label:$('vLabel').value.trim(),buy:value('Buy'),fee:value('Fee'),chips:value('Chips'),mins:value('Mins'),
     cut:value('Cut'),round:value('Round'),hph:value('Hph'),levels:[...$('vLevels').children].map(row=>[...row.querySelectorAll('input')].map(el=>el.valueAsNumber))};
   for(const [k,field] of [['levelMins','LevelMins'],['halfFee','Half'],['level3Fee','Late'],['lateMins','Window']]){
     const el=$('v'+field);
     if(el.value!==''||el.validity.badInput)t[k]=value(field)
   }
   return t
 }
 function preview(){
   const t=readTier('t-demo');
   $('vLevelCount').textContent=t.levels.length+(t.levelMins?' · '+T('每级 {0} 分钟',t.levelMins):'');
   $('vPayoutInfo').textContent=Number.isFinite(t.cut)&&t.round>0?' · '+t.cut+'% / '+t.round:'';
   $('vFeeInfo').textContent=t.halfFee!=null?' · '+T('半服')+' '+t.halfFee:'';
   $('vPreview').textContent=validTier(t)?`${word('买入','買入','Buy-in','Mua vào')} ${fmt(price(t))} · ${word('扣奖池','扣獎池','Deduct','Trừ quỹ')} ${+(price(t)*t.cut/100).toFixed(2)} · ${word('取整','取整','Round','Làm tròn')} ${t.round}`:
     word('填入本金、行政费、起始码量和时长。','填入本金、行政費、起始碼量和時長。','Enter principal, fee, stack and duration.','Nhập vốn, phí, chip ban đầu và thời lượng.')
 }
 function unique(raw,id){
   const n=raw.trim();
   if(!n||n.length>24||[...list(),{name:'TS 淡水'},{name:'TS Tamsui'}].some(v=>v.id!==id&&nicknameKey(v.name)===nicknameKey(n)))
     throw Error(word('请输入不重复的场地名','請輸入不重複的場地名','Choose a unique venue name','Chọn tên địa điểm khác'));
   return n
 }
 async function handle(k,id,x,el){
   if((k==='venue'||k==='venues')&&$('vForm')?.dataset.dirty&&!await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))return;
   switch(k){
   case 'venues':manage(id);break;
   case 'chooseVenue':
     change(()=>select(id));
     modal.close();refresh();if(source==='menu')addMenu();break;
   case 'venue':detail(id);break;
   case 'catalogRemove':return removeItem(id,x);
   case 'catalogRestore':return restoreItem(id,x);
   case 'pickVenue':pick(id);break;
   case 'pickedVenue':picked(id,x);break;
   case 'venueNew':newVenue();break;
   case 'venueSave':{
     const n=unique($('vName').value,''),target='v-'+uid();
     change(()=>{(db.venues??=[]).push({id:target,name:n,tiers:[]});select(target)});
     refresh();detail(target);break
   }
   case 'venueRename':{
     const n=unique($('venueRename').value,id);
     change(()=>place(id).name=n);render();detail(id);break
   }
   case 'tierEdit':form(id,x);break;
   case 'copyTier':{
     $('vForm').dataset.dirty='1';
     fill(TS.rules[id]?initial(id):rule(id));
     for(const b of modal.querySelectorAll('.vCopies button'))b.classList.toggle('on',b.dataset.do==='copyTier:'+id);
     break
   }
   case 'addBlind':
     if($('vLevels').children.length>=20)throw Error(word('最多 20 级','最多 20 級','Up to 20 levels','Tối đa 20 cấp'));
     $('vLevels').insertAdjacentHTML('beforeend',levelRow());$('vForm').dataset.dirty='1';preview();break;
   case 'removeBlind':el.closest('.vBlinds').remove();$('vForm').dataset.dirty='1';preview();break;
   case 'tierSave':{
     const t=readTier(x?(TS.rules[x]?slot(x):x):'t-'+uid());
     if(!TS.validHph(t.hph))throw Error(T('请填写大于 0 的每小时手数'));
     if(!numeric(t.round,1)||!(t.cut>=0&&t.cut<=100)){
       $('vRound').closest('details').open=true;
       throw Error(word('取整单位须为正整数，扣买入比例为 0 至 100%。','取整單位須為正整數，扣買入比例為 0 至 100%。','Round to a positive integer and use a deduction of 0 to 100%.','Đơn vị làm tròn là số nguyên dương. Tỷ lệ trừ từ 0 đến 100%.'))
     }
     if(t.levelMins>t.mins||t.levelMins<1||t.levels.some(r=>r.some(n=>!numeric(n))||!r[1]||r[1]<r[0])){
       $('vLevels').closest('details').open=true;
       throw Error(T('请核对级别和盲注'))
     }
     if(t.level3Fee>t.fee||t.halfFee>t.fee||t.lateMins>t.mins||t.lateMins!=null&&t.level3Fee==null){
       $('vLate').closest('details').open=true;
       throw Error(word('请检查后段时长和优惠，优惠金额不能超过行政费。','請檢查後段時長和優惠，優惠金額不能超過行政費。','Check the late period and reductions against the full fee.','Kiểm tra thời lượng cuối và ưu đãi. Mức giảm không được vượt phí bàn.'))
     }
     if(!validTier(t))throw Error(word('请核对金额、码量、时长、手数、盲注与取整单位。','請核對金額、碼量、時長、手數、盲注與取整單位。','Check amounts, duration, blinds and fees.','Kiểm tra tiền, chip, thời lượng, số ván, blind và làm tròn.'));
     if(allTiers(id).some(([k,n])=>String(k)!==x&&n===levelName(t)))throw Error(word('同价级别请用不同简称','同價級別請用不同簡稱','Use a different label for this price.','Mức cùng giá cần tên ngắn khác nhau'));
     change(()=>{
       const rows=ensureVenue(id).tiers,i=rows.findIndex(r=>r.id===t.id);
       if(i<0)rows.push(t);else rows[i]=t
     });
     refresh();detail(id);break
   }
   }
 }
 return {builtin,title,label,home,venue,name,active,multi,all,stamp,context,flag,summary,describe,filterStakes,filterKey,inFilter,
   key,token,rule,rate,choices,terms,current,compact,stakeClass,validate,merge,header,settingsRow,menu,addStake,handle,word,
   picker,assign,move,adopt,unlisted,unlistedNote,elsewhere}
})();
