'use strict';
// Plain-text hands. No seats, streets or chip counts, only optional links to
// players and a session. Kept apart from pokerHands so older readers still open the book.
const FreeNotes=(()=>{
 const maxBody=20000;
 const list=()=>db.freeHands||[];
 const byId=id=>list().find(n=>n.id===id);
 const idOK=id=>typeof id==='string'&&/^[a-z0-9-]+$/.test(id);
 const live=()=>{
   const d=draft();
   return d&&(page==='table'||Venues.venue(d)===Venues.active())?d:null
 };
 const sessionBy=id=>id?games().find(e=>e.id===id)||(draft()?.id===id?draft():null):null;
 const nameIn=p=>personById(p.id)?.name||p.name;
 function validNote(n){
   return !!n&&idOK(n.id)&&typeof n.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(n.at)&&Number.isFinite(ms(n.at))&&
     typeof n.body==='string'&&n.body.length<=maxBody&&(n.sessionId==null||idOK(n.sessionId))&&(n.venueId==null||typeof n.venueId==='string')&&
     Array.isArray(n.players)&&n.players.length<=30&&n.players.every(p=>p&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=32&&(p.id==null||idOK(p.id)))
 }
 // Links are optional extras. An older version can delete a player or venue without
 // knowing about these notes, so repair a dangling link instead of rejecting the book.
 function validate(book){
   const items=book.freeHands??[],venues=new Set((book.venues||[]).map(v=>v.id)),people=new Map(book.players.map(p=>[p.id,p]));
   if(!Array.isArray(items)||!items.every(n=>validNote(n)&&n.body.trim())||new Set(items.map(n=>n.id)).size!==items.length||
      book.freeDraft!=null&&!validNote(book.freeDraft))throw Error(T('请核对自由记录'));
   for(const n of [...items,book.freeDraft].filter(Boolean)){
     if(n.venueId&&!venues.has(n.venueId))delete n.venueId;
     const seen=new Set();
     n.players=n.players.filter(p=>{
       if(!p.id)return true;
       const known=people.get(p.id);
       if(!known){delete p.id;return true}
       p.name=known.name;
       return !seen.has(p.id)&&seen.add(p.id)
     })
   }
 }
 function incoming(book){
   const ids=new Set(list().map(n=>n.id));
   return (book.freeHands||[]).filter(n=>!ids.has(n.id))
 }
 function merge(book,map){
   const relink=n=>{for(const p of n.players)if(map.has(p.id))p.id=map.get(p.id);return n};
   const fresh=incoming(book).map(relink);
   if(fresh.length)(db.freeHands??=[]).push(...fresh);
   if(!db.freeDraft&&book.freeDraft&&!byId(book.freeDraft.id))db.freeDraft=relink(book.freeDraft);
   validate(db)
 }
 const counts=book=>book.freeHands?.length?' · '+T('自由记录 {0} 条',book.freeHands.length):'';
 const all=()=>[...list(),db.freeDraft].filter(Boolean);
 function follow(ev){for(const n of all())if(n.sessionId===ev.id&&Venues.venue(n)!==Venues.venue(ev))Venues.assign(n,Venues.venue(ev))}
 function forgetSession(id){for(const n of all())if(n.sessionId===id)delete n.sessionId}
 function forgetPlayer(id){for(const n of all())for(const p of n.players)if(p.id===id){p.name=nameIn(p);delete p.id}}
 // Only the filters a plain note can answer. Position, street and action need a structured hand.
 function matches(n,f){
   if(!Venues.inFilter(n)||f.position||f.level||f.street!=null||f.move)return false;
   return !f.player||n.players.some(p=>f.player===(p.id?'id-'+p.id:'nick-'+playerNameKey(p.name)))
 }
 const searchText=n=>{
   const ev=sessionBy(n.sessionId);
   return [n.at,n.body,...n.players.map(nameIn),ev?HandBook.sessionCaption(ev):''].join(' ')
 };
 const dot=p=>{
   const q=personById(p.id);
   return `<i class="hbDot" style="background:${q?tones[q.tone]:'#8ea1b2'}" aria-hidden="true"></i>`
 };
 const pill=p=>`<span class="hbWhoPill">${dot(p)}<em>${esc(nameIn(p))}</em></span>`;
 const pills=n=>n.players.length?`<div class="fnPills">${n.players.slice(0,4).map(pill).join('')}${n.players.length>4?`<small>+${n.players.length-4}</small>`:''}</div>`:'';
 const tag=()=>`<span class="fnTag">${T('自由记录')}</span>`;
 function item(n,day){
   return btn(`<div class="hbGrid"><span class="hbLeftCell"><span class="hbTime">${n.at.slice(0,10)!==day?`<small>${T('次日')}</small>`:''}${n.at.slice(11,16)}</span></span>
     <div class="hbRightCell fnHead">${tag()}${pills(n)}</div>
     <div class="hbFoot"><span class="fnExcerpt">${esc(n.body.trim())}</span></div></div><span class="hbArrow">›</span>`,'note:read:'+n.id,'hbRecord')
 }
 // Compact card inside a player profile or a session.
 function card(n){
   return btn(`<div class="fnHead">${tag()}${pills(n)}</div><span class="fnExcerpt">${esc(n.body.trim())}</span><small>${esc(n.at.replace('T',' '))} ›</small>`,'note:read:'+n.id,'hbSessionCard')
 }

 // One open sheet at a time. home says where closing it returns to.
 let form=null,home=null,timer;
 function remember(){
   const id=modal.querySelector('[data-do^="delete:"]')?.dataset.do.slice(7),profile=modal.querySelector('[data-do^="personDelete:"]')?.dataset.do.slice(13);
   const top=modal.scrollTop;
   if(!modal.open)return null;
   if(profile&&$('playerEditor'))return {profile,top};
   return id?{session:id,top,parent:modal.querySelector('.sheetHead')?.plotParent}:null
 }
 function leave(notice=''){
   const back=home;home=null;form=null;
   if(notice&&page!=='form'){const top=root.scrollTop;render();root.scrollTop=top}
   if(back?.session){
     const ev=db.events.find(e=>e.id===back.session);
     if(ev){detail(ev,notice);setPlotParent(back.parent);modal.scrollTop=back.top;return}
   }
   if(back?.profile){
     const p=personById(back.profile);
     if(p){editPerson(p);modal.scrollTop=back.top;return}
   }
   modal.close();
   if(notice)toast(notice)
 }
 const cleanDraft=()=>({id:form.id,at:form.at,body:form.body,players:form.players.map(({id,name})=>({...(id?{id}:{}),name})),
   ...(form.sessionId?{sessionId:form.sessionId}:{}),...(form.venueId?{venueId:form.venueId}:{})});
 const snapshot=()=>JSON.stringify(cleanDraft());
 const dirty=()=>!!form&&snapshot()!==form.initial;
 // Dictated text can be long. Keep it through an app restart until it is saved or dropped.
 function keepDraft(){
   clearTimeout(timer);
   if(!form||!dirty()||storageIssue)return;
   const next=cleanDraft();
   if(JSON.stringify(db.freeDraft)===JSON.stringify(next))return;
   change(()=>{db.freeDraft=next})
 }
 function tryKeep(){try{keepDraft()}catch(e){toast(T(e.message))}}
 window.addEventListener('pagehide',tryKeep);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)tryKeep()});
 const touch=()=>{clearTimeout(timer);timer=setTimeout(tryKeep,600)};

 function linkTime(ev){
   if(!ev||ev===draft()||form.timed||!ev.start)return;
   const t=ms(form.at),a=ms(ev.start),b=ev.end?ms(ev.end):a;
   if(!(t>=a&&t<=b))form.at=HandBook.sessionMid(ev)
 }
 function setSession(id){
   const ev=sessionBy(id);
   if(ev){form.sessionId=ev.id;form.venueId=ev.venueId;linkTime(ev)}
   else{delete form.sessionId;form.venueId=Venues.stamp().venueId}
 }
 async function create({text='',at=null,sessionId=null,venueId=null,playerId=null,people=[],from=null}={}){
   if(db.freeDraft&&!await resolveDraft())return;
   home=from;
   const ev=sessionBy(sessionId)||(sessionId==null?live():null);
   form={id:uid(),at:at||(ev&&ev!==draft()?HandBook.sessionMid(ev):clock()),timed:!!at,body:text.slice(0,maxBody),players:[],dropped:new Set()};
   if(ev){form.sessionId=ev.id;form.venueId=ev.venueId}else form.venueId=venueId||Venues.stamp().venueId;
   for(const p of [personById(playerId),...people.map(personByName)])if(p)add(p);
   form.initial=JSON.stringify({...cleanDraft(),body:''});
   detect();draw()
 }
 // An unfinished note opens first. Never replace it without asking.
 async function resolveDraft(){
   const old=db.freeDraft;
   const choice=await askChoice(T('自由记录'),T('上次有一条没保存。')+'\n'+old.body.trim().slice(0,80),[
     {id:'resume',label:T('继续上次'),cls:'primary full'},
     {id:'drop',label:T('放弃上次'),cls:'outline full neg'},
     {id:'cancel',label:T('取消')}]);
   if(choice==='drop'){change(()=>{delete db.freeDraft});return true}
   if(choice==='resume')resume();
   return false
 }
 function resume(){
   const old=clone(db.freeDraft),saved=byId(old.id);
   home=null;
   for(const p of old.players)p.fresh=!p.id&&!saved?.players.some(x=>!x.id&&x.name===p.name);
   form={...old,timed:true,dropped:new Set(),initial:saved?JSON.stringify(normal(saved)):''};
   draw();
 }
 const normal=n=>({id:n.id,at:n.at,body:n.body,players:n.players.map(({id,name})=>({...(id?{id}:{}),name})),...(n.sessionId?{sessionId:n.sessionId}:{}),...(n.venueId?{venueId:n.venueId}:{})});
 async function edit(n){
   if(db.freeDraft&&db.freeDraft.id!==n.id&&!await resolveDraft())return;
   if(db.freeDraft?.id===n.id){const back=home;resume();home=back;return}
   form={...clone(normal(n)),timed:true,dropped:new Set()};
   form.initial=snapshot();
   draw()
 }
 function add(p){
   if(form.players.length>=30)throw Error(T('最多关联 30 位玩家'));
   if(!form.players.some(x=>x.id===p.id))form.players.push({id:p.id,name:p.name})
 }
 // Names already on file are linked as they appear in the text. A removed one stays removed.
 function detect(){
   let changed=false;
   for(const raw of HandText.mentions([form.body])){
     const p=personByName(raw);
     if(!p||form.dropped.has(p.id)||form.players.length>=30||form.players.some(x=>x.id===p.id))continue;
     add(p);changed=true
   }
   return changed
 }
 function people(){
   return form.players.map((p,i)=>btn(`${dot(p)}<span>${esc(nameIn(p))}</span><i aria-hidden="true">×</i>`,'note:unlink:'+i,'fnPerson on',`aria-label="${esc(T('取消关联')+' '+nameIn(p))}"`)).join('')
 }
 function choices(){
   const raw=$('fnFind')?.value.trim()||'',key=nicknameKey(raw),linked=new Set(form.players.map(p=>p.id));
   const ev=sessionBy(form.sessionId);
   const table=ev?(ev===draft()&&!isQuick(ev)?seated():sessionBaseSeats(ev)).map(s=>s.playerId).filter(Boolean):[];
   const pool=raw?db.players.filter(p=>nicknameKey(p.name).includes(key)):table.map(personById).filter(Boolean);
   const rows=pool.filter(p=>!linked.has(p.id)).slice(0,8).map(p=>btn(`${dot(p)}<span>${esc(p.name)}</span>`,'note:link:'+p.id,'fnPerson')).join('');
   const isNew=raw&&!isSeatLabel(raw)&&!db.players.some(p=>nicknameKey(p.name)===key)&&!form.players.some(p=>nicknameKey(p.name)===key);
   return rows+(isNew?btn('＋ '+T('新增玩家')+' '+esc(raw.slice(0,32)),'note:fresh','fnPerson accent'):'')
 }
 function drawPeople(){
   if(!$('fnPeople'))return;
   $('fnPeople').innerHTML=people();$('fnChoices').innerHTML=choices()
 }
 function draw(){
   const events=games().slice().sort((a,b)=>b.start.localeCompare(a.start)||b.id.localeCompare(a.id)),d=draft();
   const known=sessionBy(form.sessionId);
   const option=(id,text)=>`<option value="${esc(id)}" ${id===(known?form.sessionId:'')?'selected':''}>${esc(text)}</option>`;
   sheet(T(byId(form.id)?'编辑自由记录':'自由记录'),`<div id="freeNote" class="stack">
    <label>${T('这手牌')}<textarea id="fnBody" rows="8" maxlength="${maxBody}" required placeholder="${T('想怎么写就怎么写，不用补位置和码量…')}">${esc(form.body)}</textarea></label>
    <div class="fnField"><span class="fnLabel">${T('关联玩家')} ${optionalTag()}</span>
     <div id="fnPeople" class="fnChips"></div>
     <input id="fnFind" type="search" maxlength="32" autocomplete="off" aria-label="${T('关联玩家')}" placeholder="${T('搜索或输入新昵称')}">
     <div id="fnChoices" class="fnChips"></div></div>
    <label><span class="fnLabel">${T('关联牌局')} ${optionalTag()}</span><select id="fnSession">${option('',T('不关联'))}
     ${d?option(d.id,T('进行中的牌桌')+' · '+nameOf(d)):''}${events.map(e=>option(e.id,HandBook.sessionCaption(e))).join('')}</select></label>
    <div id="fnWhen"></div>
    ${btn(T('保存'),'note:save','primary full')}</div>`);
   drawPeople();drawTime()
 }
 function drawTime(){$('fnWhen').innerHTML=dateField('fnAt',T('发生时间'),form.at)}
 function inputEvent(el){
   if(!form||!$('freeNote'))return;
   if(el.id==='fnBody'){
     form.body=el.value;touch();
     if(form.body.trim())$('err').textContent='';
     clearTimeout(form.scan);
     form.scan=setTimeout(()=>{if(form&&$('fnBody')&&detect()){drawPeople();touch()}},350)
   }
   if(el.id==='fnFind')$('fnChoices').innerHTML=choices();
   if(el.id==='fnSession'){setSession(el.value);drawTime();drawPeople();touch()}
   if(el.id==='fnAt'){form.at=el.value;form.timed=true;touch()}
 }
 function save(){
   if($('fnAt')&&$('fnAt').value!==form.at){form.at=$('fnAt').value;form.timed=true}
   if(!form.body.trim()){$('fnBody').focus();throw Error(T('先写点内容再保存'))}
   if(!Number.isFinite(ms(form.at)))throw Error(T('请填正确的金额和时间'));
   clearTimeout(timer);clearTimeout(form.scan);detect();
   const saved=cleanDraft();
   change(()=>{
     for(const [i,p] of saved.players.entries())if(!p.id&&form.players[i].fresh){
       const known=personByName(p.name),q=known||{...newProfile(p.name,'unknown'),handNotes:[]};
       if(!known)db.players.push(q);
       Object.assign(p,{id:q.id,name:q.name})
     }
     const rows=db.freeHands??=[],i=rows.findIndex(n=>n.id===saved.id);
     if(i<0)rows.push(saved);else rows[i]=saved;
     delete db.freeDraft
   });
   leave(T('已保存'))
 }
 // Android back, the close button and a backdrop tap all come through here.
 async function close(){
   if(form&&$('freeNote')){
     if($('fnAt')?.value&&$('fnAt').value!==form.at)form.at=$('fnAt').value;
     if(dirty()){
       const choice=await askChoice(T('还没保存'),T('这条自由记录还没保存，要保存还是放弃？'),[
         {id:'save',label:T('保存'),cls:'primary full'},
         {id:'drop',label:T('放弃修改'),cls:'outline full neg'},
         {id:'stay',label:T('继续编辑')}]);
       if(choice==='save'){try{save()}catch(e){toast(T(e.message))}return}
       if(choice!=='drop')return
     }
     clearTimeout(timer);clearTimeout(form.scan);
     if(db.freeDraft?.id===form.id)change(()=>{delete db.freeDraft})
   }
   leave()
 }
 function read(n){
   form=null;
   const ev=sessionBy(n.sessionId);
   sheet(T('自由记录'),`<div id="freeView" class="stack">
     <small>${esc(n.at.replace('T',' '))}</small>
     <p class="fnBody">${esc(n.body.trim())}</p>
     ${n.players.length?`<div class="fnField"><small>${T('关联玩家')}</small><div class="fnChips">${n.players.map(p=>personById(p.id)?btn(`${dot(p)}<span>${esc(nameIn(p))}</span><i aria-hidden="true">›</i>`,'note:person:'+p.id,'fnPerson'):`<span class="fnPerson">${dot(p)}${esc(p.name)}</span>`).join('')}</div></div>`:''}
     ${ev?ev===draft()?`<small>${T('关联牌局')} · ${T('进行中的牌桌')}</small>`:btn(`<small>${T('关联牌局')}</small><b>${esc(HandBook.sessionCaption(ev))} ›</b>`,'note:session:'+ev.id,'spread outline hbRunLink'):''}
     <div class="two">${btn(T('编辑'),'note:edit:'+n.id,'primary')}${btn(T('复制'),'note:copy:'+n.id,'outline')}</div>
     ${btn(T('整理成可回放手牌'),'note:parse:'+n.id,'outline accent full')}
     ${btn(T('删除这条记录'),'note:drop:'+n.id,'sub neg full')}</div>`)
 }
 async function copy(n){
   try{await navigator.clipboard.writeText(n.body)}
   catch{
     const s=getSelection(),r=document.createRange();
     r.selectNodeContents(modal.querySelector('.fnBody'));s.removeAllRanges();s.addRange(r);
     if(!document.execCommand('copy'))return toast(T('已选中文字，可长按复制'));
     s.removeAllRanges()
   }
   toast(T('已复制'))
 }
 async function handle(k,v,w){
   const n=()=>{const x=byId(v);if(!x)throw Error(T('未找到这条记录'));return x};
   switch(k){
     // new, new:session:<id> or new:player:<id>
     case 'new':{
       const from=remember();
       if(from?.profile&&editorDirty){await closeSheet();if(modal.open)return}
       return create({sessionId:v==='session'?w:null,playerId:v==='player'?w:null,from:from||(v==='session'&&db.events.some(e=>e.id===w)?{session:w,top:0}:null)})
     }
     case 'resume':return resume();
     case 'read':{
       const from=remember();
       if(from?.profile&&editorDirty){await closeSheet();if(modal.open)return}
       home=from;return read(n())
     }
     case 'edit':return edit(n());
     case 'copy':return copy(n());
     case 'save':return save();
     case 'link':add(personById(v));form.dropped.delete(v);$('fnFind').value='';drawPeople();return touch();
     case 'unlink':{
       const [p]=form.players.splice(+v,1);
       if(p?.id)form.dropped.add(p.id);
       drawPeople();return touch()
     }
     case 'fresh':{
       const name=$('fnFind').value.trim().slice(0,32);
       if(!name||isSeatLabel(name))return;
       if(form.players.length>=30)throw Error(T('最多关联 30 位玩家'));
       form.players.push({name,fresh:true});$('fnFind').value='';drawPeople();return touch()
     }
     case 'person':home=null;modal.close();return editPerson(personById(v));
     case 'session':{const ev=sessionBy(v);home=null;if(ev)detail(ev);return}
     case 'parse':return HandBook.fromNote(n());
     case 'drop':
       if(!await ask(T('删除这条记录？'),T('删除后无法撤销。关联的玩家和牌局不受影响。'),T('删除'),true))return;
       change(()=>{db.freeHands=list().filter(x=>x.id!==v)});
       return leave(T('已删除'))
   }
 }
 // Shown in the hand library while something is unsaved.
 const draftRow=()=>db.freeDraft?`<div class="hbDraft spread"><small>${T('自由记录草稿')} · ${esc(db.freeDraft.body.trim().slice(0,16))}</small>${btn(T('继续')+' ›','note:resume','sub accent small')}</div>`:'';
 return {list,validate,incoming,merge,counts,follow,forgetSession,forgetPlayer,matches,searchText,nameIn,item,card,dot,inputEvent,create,close,handle,draftRow,isNote:h=>typeof h?.body==='string'}
})();
