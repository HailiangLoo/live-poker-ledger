'use strict';
// A hand is a review note, separate from timed sessions, bankroll movements and EV.
const HandBook=(()=>{
 const presets=Object.fromEntries(Object.entries(TS.rules).map(([stake,r])=>[stake,r.levels]));
 let setupStep='',selectedStake=null,priorTerms=null;
 const presetMap=h=>h?.venueId?(h.structure?{[h.stake]:h.structure.levels}:{}):presets;
 const termsOf=e=>e?.venueId?{venueId:e.venueId,...(e.structure?{structure:clone(e.structure)}:{})}:{};
 const nextSetup=h=>h.pendingCount?'count':h.pendingSeats?'seats':'';
 const setupPrompt=()=>T(setupStep==='count'?'在桌人数':setupStep==='seats'?(hand?.pendingSeats?.mode==='fill'?'请点选在座位置':'请点选空位'):setupStep==='stake'?'选择本手级别':'盲注级别');
 const streets=['Preflop','Flop','Turn','River'];
 const moves=['Fold','Check','Call','Bet','Raise','All-in','Limp'];
 const stages=[0,3,4,5];
 const books=()=>db.pokerHands||[];
 const handBy=id=>books().find(h=>h.id===id);
 const isSeat=i=>Number.isInteger(i)&&i>=0&&i<10;
 const isChips=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<1e10;
 const picked=(cards,lens)=>Array.isArray(cards)&&lens.includes(cards.length)&&cards.every(c=>Number.isInteger(c)&&c>=0&&c<52);
 const idOK=id=>typeof id==='string'&&/^[a-z0-9-]+$/.test(id);
 const empty=()=>({type:'out',cards:[],stack:null});
 const unnamed=()=>({...anonymous(),cards:[],stack:null});
 function validRecord(h,draftOK=false){
   if(!h||!idOK(h.id)||typeof h.at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(h.at)||!Number.isFinite(ms(h.at))||
      typeof h.note!=='string'||!Array.isArray(h.seats)||h.seats.length!==10||
      !h.seats.every(s=>s&&['me','out','unknown','reg','fun'].includes(s.type)&&isChips(s.stack)&&picked(s.cards,[0,2])&&
        (s.name==null||typeof s.name==='string')&&(s.playerId==null||idOK(s.playerId))&&
        (s.type!=='out'||(!s.cards.length&&s.stack===null&&!s.playerId)))||
      !(isSeat(h.button)||h.button===null)||!picked(h.board,stages)||
      (h.pendingCount!=null&&h.pendingCount!==true)||
      (h.pendingSeats!=null&&(!draftOK||typeof h.pendingSeats!=='object'||!numbers.includes(h.pendingSeats.target)||!['empty','fill'].includes(h.pendingSeats.mode)))||
      (h.pendingHero!=null&&(h.pendingHero!==true||(!draftOK&&h.button===null)))||
      !(h.level===null||Number.isInteger(h.level)&&h.level>0&&h.level<1000)||
      (h.sessionId!=null&&!idOK(h.sessionId))||
      (h.anteMode!=null&&!['bba','each'].includes(h.anteMode))||
      (h.anteEach!=null&&!isChips(h.anteEach))||
      ![h.sb,h.bb,h.ante,h.stake].every(isChips)||!Array.isArray(h.pots)||h.pots.length!==4||!h.pots.every(isChips)||
      !Array.isArray(h.lines)||h.lines.length!==4||!h.lines.every(rows=>Array.isArray(rows)&&rows.every(a=>a&&isSeat(a.seat)&&TS.inPlay(h.seats[a.seat])&&moves.includes(a.move)&&isChips(a.amount)&&(a.auto==null||a.auto===true&&a.move==='Fold'))))return false;
   const settingUp=draftOK&&(h.pendingCount||h.pendingSeats!=null||h.pendingHero);
   const meN=h.seats.filter(s=>s.type==='me').length;
   if(settingUp?meN>1:(meN!==1||activeCount(h.seats)<2))return false;
   const all=[...h.board,...h.seats.flatMap(s=>s.cards)],ids=h.seats.map(s=>s.playerId).filter(Boolean);
   return new Set(all).size===all.length&&new Set(ids).size===ids.length
 }
 function validate(book){
   const items=book.pokerHands??[];
   if(!Array.isArray(items)||!items.every(x=>validRecord(x,false))||new Set(items.map(x=>x.id)).size!==items.length||
      (book.pokerDraft!=null&&!validRecord(book.pokerDraft,true)))throw Error(T('请核对独立手牌记录'))
 }
 function incoming(book){
   const ids=new Set(books().map(x=>x.id));
   return (book.pokerHands||[]).filter(h=>!ids.has(h.id)&&db.pokerDraft?.id!==h.id)
 }
 function merge(book,map){
   const fresh=incoming(book);
   const remap=h=>{
     for(const s of h.seats){
       if(map.has(s.playerId))s.playerId=map.get(s.playerId);
       if(s.playerId&&s.type!=='me'&&s.type!=='out'){
         const p=personById(s.playerId);
         if(p)Object.assign(s,{name:p.name,type:p.type})
       }
     }
   };
   if(!db.pokerDraft&&book.pokerDraft&&!handBy(book.pokerDraft.id)){
     db.pokerDraft=book.pokerDraft;remap(db.pokerDraft)
   }
   if(fresh.length){
     fresh.forEach(remap);
     (db.pokerHands??=[]).push(...fresh)
   }
   validate(db)
 }
 function counts(book){
   const n=book.pokerHands?.length||0;
   return (n?' · '+T('独立手牌 {0} 手',n):'')+(book.pokerDraft?' · '+T('手牌草稿'):'')
 }
 const sessionBy=id=>id?games().find(e=>e.id===id&&e.kind!=='plo')||null:null;
 const sessionMid=ev=>{
   if(!ev?.start)return clock();
   const a=ms(ev.start),b=ev.end?ms(ev.end):a;
   if(!Number.isFinite(a))return clock();
   if(!Number.isFinite(b)||b<=a)return ev.start;
   return clock(Math.round((a+b)/2))
 };
 const sessionCaption=ev=>{
   if(!ev)return '';
   const d=ev.start?ev.start.slice(5,10).replace('-','/')+' '+ev.start.slice(11,16):'';
   return [d,nameOf(ev)].filter(Boolean).join(' · ')
 };
 function openSessionPicker(){
   const list=games().filter(e=>e.kind!=='plo').sort((a,b)=>(b.start||'').localeCompare(a.start||'')||b.id.localeCompare(a.id));
   const live=draft();
   const rows=list.map(ev=>{
     const day=ev.start?ev.start.slice(5,10).replace('-','/'):'';
     const span=ev.start?ev.start.slice(11,16)+(ev.end&&ev.end.slice(11,16)!==ev.start.slice(11,16)?'–'+ev.end.slice(11,16):''):'';
     const sub=ev.note?' · '+ev.note:'';
     return btn(`<span class="hbSessMain"><b>${esc(day+' '+span)}</b><small>${esc(nameOf(ev)+sub)}</small></span><strong class="${color(ev.net)}">${signed(ev.net)}</strong>`,
       'hb:setSession:'+ev.id,'hbSessOption',`aria-pressed="${hand.sessionId===ev.id}"`)
   }).join('');
   const liveRow=live?btn(`<span class="hbSessMain"><b>${T('进行中的牌桌')}</b><small>${esc((live.start&&live.quick!=='later'?live.start.slice(5,10).replace('-','/')+' '+live.start.slice(11,16)+' · ':'')+nameOf(live))}</small></span>`,
     'hb:setSession:'+live.id,'hbSessOption',`aria-pressed="${hand.sessionId===live.id}"`):'';
   sheet(T('选择要关联的牌局'),`
     ${screen==='detail'?'<small class="accent">'+T('关联变更会直接保存')+'</small>':''}
     ${list.length>6?`<input id="hbSessionSearch" type="search" placeholder="${T('搜索日期、级别或备注')}">`:''}
     ${btn(T('取消关联（独立手牌）'),'hb:setSession:','outline full',`aria-pressed="${!hand.sessionId}"`)}
     ${liveRow||rows?`<div class="poolList hbSessionList">${liveRow}${rows}</div>`:`<small class="dim">${T('还没有已记录的牌局。')}</small>`}
     <small>${T('关联后若时间不在该场区间内，将自动设为场次中段，之后仍可手动微调。')}</small>`)
 }
 // Direct edits in detail apply just the link, never replace another draft.
 function changeLink(fn){
   if(screen!=='detail')return update(fn);
   const saved=handBy(hand.id);
   if(!saved)throw Error(T('请核对独立手牌记录'));
   change(()=>{
     fn(saved);
     if(db.pokerDraft?.id===saved.id)fn(db.pokerDraft)
   });
   hand=saved;render()
 }
 function setSession(id){
   if((hand.sessionId||'')===(id||'')){modal.close();return}
   if(!id){
     changeLink(h=>{delete h.sessionId});
     modal.close();toast(T('已取消关联牌局'));return
   }
   const live=draft()?.id===id?draft():null;
   const ev=sessionBy(id)||live;
   if(!ev)return;
   let synced=false;
   changeLink(h=>{
     h.sessionId=ev.id;
     if(!live&&ev.start){
       const t=ms(h.at),s0=ms(ev.start),s1=ev.end?ms(ev.end):s0;
       const inWin=Number.isFinite(t)&&Number.isFinite(s0)&&t>=s0&&t<=(Number.isFinite(s1)&&s1>=s0?s1:s0);
       if(!inWin){h.at=sessionMid(ev);synced=true}
     }
     // A stake only means something at its own venue. Keep the hand's stake within one venue.
     const moved=Venues.venue(h)!==Venues.venue(ev);
     if(moved||h.stake==null||h.stake===ev.stake&&!h.structure){
       if(moved||ev.stake)h.stake=ev.stake??null;
       delete h.structure;delete h.venueId;Object.assign(h,termsOf(ev))
     }
   });
   modal.close();
   toast(synced?T('已关联牌局，时间同步为 {0}',hand.at.slice(5).replace('T',' ')):T('已关联牌局'))
 }
 // Hands recorded in a session go with it to another venue. Blinds, cards and actions stay as written.
 function retarget(h,ev){
   if(ev.stake!=null)h.stake=ev.stake;
   delete h.structure;delete h.venueId;Object.assign(h,termsOf(ev))
 }
 function follow(ev){
   for(const h of [...books(),db.pokerDraft])if(h?.sessionId===ev.id&&Venues.venue(h)!==Venues.venue(ev))retarget(h,ev)
 }
 // A different venue's table is only implied when recording directly from that table.
 function handTable(){
   const d=draft();
   return d&&(page==='table'||Venues.venue(d)===Venues.active())?d:null
 }
 function fresh(source,session=null){
   const live=handTable();
   if(!session&&!source&&isQuick(live))session=live;
   if(session){
     const stake=presetMap(session)[session.stake]?session.stake:null;
     const roster=sessionBaseSeats(session);
     if(sessionSnapshots(session).length&&activeCount(roster)>=2&&meIndex(roster)>=0){
       const h=fresh({seats:roster,stake,...termsOf(session)});
       h.sessionId=session.id;h.at=session===live?clock():sessionMid(session);
       if(session===live)h.button=dealMarker(session.log)?.button??null;
       return h
     }
     return {id:uid(),at:session===live?clock():sessionMid(session),sessionId:session.id,...termsOf(session),level:null,stake,sb:null,bb:null,ante:null,button:null,
       seats:Array.from({length:10},empty),board:[],pots:[null,null,null,null],lines:[[],[],[],[]],note:'',
       pendingCount:true,pendingHero:true}
   }
   if(source||live){
     const base=source?.seats||seated();
     const seats=base.map(s=>{
       if(!TS.inPlay(s))return empty();
       const p=personAt(s);
       return {type:p?.type||s.type,playerId:s.playerId,name:p?.name||s.name,anonymous:s.anonymous,cards:[],stack:null}
     });
     const lineup=activeCount(seats)>=2&&meIndex(seats)>=0?seats:fillPlan(8).seats.map(s=>({...s,cards:[],stack:null}));
     const button=source?null:dealMarker(live.log)?.button??null;
     const anteFields=source?.anteMode==='each'?{anteMode:'each',...(source.anteEach!=null?{anteEach:source.anteEach}:{})}:{};
     return {id:uid(),at:clock(),...(!source&&live?{sessionId:live.id}:{}),...termsOf(source||live),level:source?.level??null,stake:source?source.stake:live?.stake??null,
       sb:source?.sb??null,bb:source?.bb??null,ante:source?.ante??null,...anteFields,button,seats:lineup,
       board:[],pots:[null,null,null,null],lines:[[],[],[],[]],note:''}
   }
   return {id:uid(),at:clock(),level:null,stake:null,...Venues.stamp(),sb:null,bb:null,ante:null,button:null,
     seats:Array.from({length:10},empty),board:[],pots:[null,null,null,null],lines:[[],[],[],[]],note:'',
     pendingCount:true,pendingHero:true}
 }
 let hand,screen='editor',tool='action',street=0,actor=null,seatEdit,actionEdit;
 // The v2 format reserves auto:true for folds. Keep check batches only
 // during editing so Undo reverses one tap without merging manual checks.
 let checkBatches=[];
 function enter(next){
   screen=next;
   go('notebook')
 }
 // Only a newly placed button needs a seat choice. Existing hands and live
 // lineups already know Hero. Keep an interrupted choice with the draft.
 function placeButton(h,i){
   h.button=i;h.pendingHero=true
 }
 function tableTool(){
   return setupStep==='seats'?'seats':hand.button==null?'btn':(hand.pendingHero||meIndex(hand.seats)<0)?'me':'action'
 }
 const hints={people:'点座位选人、填总码量',btn:'点座位放 BTN，可选空位',me:'点你坐的位置',fill:'点座位切换空位和有人',seats:'点座位调整空位'};
 function start(h,review=false){
   Usage.begin('editor');
   checkBatches=[];priorTerms=null;
   hand=clone(h||db.pokerDraft||fresh());
   selectedStake=hand.stake;
   const known=[hand.sb,hand.bb,hand.level,hand.ante].some(n=>n!=null);
   const existing=handBy(hand.id)||hand.lines.some(row=>row.length);
   setupStep=existing?'':!known?(presetMap(hand)[selectedStake]?'blinds':'stake'):nextSetup(hand);
   street=Math.max(0,stages.indexOf(hand.board.length),...hand.lines.map((a,i)=>a.length?i:0));
   actor=null;tool=tableTool();
   if(review){initReplay(hand);enter('review')}
   else{stop();replay=null;enter('editor')}
 }
 function show(h){hand=h;initReplay(h,true);enter('detail')}
 function hasUnsavedEdit(){
   if(screen!=='editor'||!hand)return false;
   const saved=handBy(hand.id);
   if(!saved)return false;
   const cur=clone(hand);delete cur.pendingCount;delete cur.pendingSeats;delete cur.pendingHero;
   return JSON.stringify(cur)!==JSON.stringify(saved)
 }
 function syncPlayer(p){
   if(!hand||!p)return;
   for(const s of hand.seats)if(s.playerId===p.id)Object.assign(s,{name:p.name,type:p.type})
 }
 async function back(){
   if(screen==='replay')return exitReplay();
   stop();
   if(screen==='editor'&&handBy(hand.id)){
     if(hasUnsavedEdit()){
       const choice=await askChoice(T('修改尚未保存'),T('这手牌的修改还未写入详情，要保存还是放弃？'),[
         {id:'save',label:T('保存并返回详情'),cls:'primary full'},
         {id:'discard',label:T('放弃修改'),cls:'danger full'},
         {id:'stay',label:T('继续编辑'),cls:'outline full'}
       ]);
       if(choice==='save'){try{save()}catch(e){toast(e.message)}return}
       if(choice!=='discard')return;
       change(()=>delete db.pokerDraft);
       Usage.finish('editor','left');
       show(handBy(hand.id));toast(T('已放弃修改'));return
     }
     if(db.pokerDraft?.id===hand.id)change(()=>delete db.pokerDraft);
     Usage.finish('editor','left');
     show(handBy(hand.id));return
   }
   if(screen==='editor'||screen==='review')Usage.finish('editor',db.pokerDraft?'drafted':'left');
   if(origin.startsWith('session:'))return returnToSession();
   if(screen==='detail')library();
   else if((screen==='editor'||screen==='review')&&origin==='library')library();
   else go('table')
 }
 function syncAnte(h){
   if(h.anteMode==='each'&&h.anteEach!=null){
     const n=h.pendingCount?0:activeCount(h.seats);
     h.ante=h.anteEach*Math.max(1,n)
   }
 }
 function update(fn,repaint=true,add=null){
   const copy=clone(hand);
   fn(copy);
   syncAnte(copy);
   const table=h=>JSON.stringify([h.sb,h.bb,h.ante,h.anteMode,h.button,h.seats.map(s=>[s.type==='out',s.type==='me',s.stack])]);
   if(table(copy)!==table(hand))resync(copy,hand);
   if(!validRecord(copy,true))throw Error(T('请核对独立手牌记录'));
   change(()=>{if(add)db.players.push(add);db.pokerDraft=copy});
   hand=copy;
   if(repaint)render();
   else if($('hbState'))$('hbState').textContent=T('已存草稿')
 }
 const title=i=>I18n.seat(i+1);
 const player=s=>personAt(s)?.name||s.name;
 function name(h,i){
   const s=h.seats[i];
   return s.type==='me'?T('我'):player(s)||title(i)
 }
 const bbOnly=h=>h.sb===0&&h.bb>0;
 const dealFor=h=>TS.dealAt(h.seats,h.button,bbOnly(h));
 function position(h,i){
   if(!TS.inPlay(h.seats[i])||h.button==null)return '';
   return TS.seatPosition(h.seats,h.button,bbOnly(h),i)||''
 }
 const label=(h,i)=>[position(h,i),name(h,i)].filter(Boolean).join(' · ');
 const cleanLabel=(h,i)=>{
   const s=h.seats[i],pos=position(h,i),who=s.type==='me'?T('我'):player(s);
   if(pos)return who?pos+' · '+who:pos;
   return who||title(i)
 };
 const amount=n=>n==null?'—':fmt(n);
 const totalAnte=h=>h.ante!=null?h.ante:h.anteMode==='each'&&h.anteEach!=null?h.anteEach*Math.max(1,activeCount(h.seats)):null;
 function anteText(h){
   if(h.anteMode==='each'){
     const n=Math.max(1,activeCount(h.seats));
     const each=h.anteEach??(h.ante!=null&&h.ante%n===0?h.ante/n:null);
     if(each!=null)return T('每人 Ante')+' '+fmt(each);
     if(h.ante!=null)return 'Ante '+fmt(h.ante);
     return ''
   }
   return h.ante===0?T('无前注'):h.ante!=null?'BBA '+fmt(h.ante):''
 }
 function levelText(h){
   return [h.venueId?Venues.name(h.venueId):'',h.stake?Venues.describe(h):'',h.level?'Lv.'+h.level:'',bbOnly(h)?T('独立 BB')+' '+amount(h.bb):h.sb!=null||h.bb!=null?amount(h.sb)+' / '+amount(h.bb):'',anteText(h)].filter(Boolean).join(' · ')
 }
 const countsRow=h=>seg('hb:resize',h.pendingCount?null:activeCount(h.seats),numbers.map(n=>[n,n]),'seatNumbers');
 function setupGuide(h){
   if(setupStep==='count')return `<div class="hbLevels hbInitialCount">
     <div class="spread"><h3>${T('在桌人数')}</h3>${btn(T('盲注级别')+' ›','hb:stakes','sub small accent')}</div>
     ${countsRow(h)}</div>`;
   if(setupStep==='seats'&&h.pendingSeats){
     const {target,mode}=h.pendingSeats,active=activeCount(h.seats);
     const fill=mode==='fill',need=fill?target:10-target,left=Math.max(0,fill?target-active:active-target);
     return `<div class="seatGuide" role="status"><b aria-hidden="true">${left}</b>
       <div><strong>${T(fill?'点选 {0} 个在座位置':'点选 {0} 个空位',need)}</strong>
         <small>${T('还剩 {0} 个 · 可再点已选座位取消',left)}</small></div>
       ${btn(T('重选人数')+' ›','hb:recount','sub small')}</div>`
   }
   if(setupStep){
     const stakes=setupStep==='stake',choices=presetMap(h)[selectedStake];
     const title=(h.venueId?Venues.name(h.venueId)+' · ':'')+(stakes?T('选择本手级别'):fmt(selectedStake)+' · '+T('盲注级别'));
     return `<div class="hbLevels">
       <div class="spread"><h3>${esc(title)}</h3><div class="row">
       ${stakes?'':btn(T('切换级别'),'hb:stakes','sub small')}
       ${btn(T('自定义')+' ›','hb:levelEdit','sub accent small')}</div></div>
       ${stakes?`<div class="${Venues.compact(Venues.venue(h))?'four':'two'}">${Venues.choices(Venues.venue(h)).map(([n,l])=>btn(esc(l),'hb:stake:'+n,'hbStakeKey',`aria-pressed="${n===Venues.key(h)}"`)).join('')}</div>`:
       !choices.length?btn(T('自定义')+' SB / BB ›','hb:levelEdit','outline full'):
       `<div class="${choices.length===2?'two':'three'}">${choices.map(([sb,bb,ante],k)=>
        btn(`<b>${fmt(sb)} / ${fmt(bb)}</b><span>${ante?'BBA '+fmt(ante):T('无前注')}</span>`,'hb:level:'+k,'',
          `aria-pressed="${h.stake===selectedStake&&h.sb===sb&&h.bb===bb&&h.ante===ante&&h.anteMode!=='each'}"`)).join('')}</div>`}
       <div class="spread"><small>${!stakes&&Venues.rule(h.venueId?h:selectedStake)?.levelMins?T('每级 {0} 分钟',Venues.rule(h.venueId?h:selectedStake).levelMins):''}</small>
       ${btn(T(h.bb!=null||handBy(h.id)?'取消':'暂不填'),'hb:skipLevel','sub small')}</div>
     </div>`
   }
   if(tool!=='btn'&&tool!=='me')return '';
   const placing=tool==='btn';
   return `<div class="seatGuide" role="status"><b aria-hidden="true">${placing?'D':icon('players')}</b>
     <div><strong>${T(placing?'点座位放 BTN':'点你坐的位置')}</strong>
       <small>${T(placing?'BTN 可以在空位':'如果你在 BTN，再点一次同一座位')}</small></div>
     ${btn((h.stake?fmt(h.stake):T('盲注级别'))+' ›','hb:stakes','sub small')}</div>`
 }
 function openLevel(){
   const stake=setupStep?selectedStake:hand.stake;
   const data=hand.stake===stake?hand:{};
   const each=data.anteMode==='each';
   const n=Math.max(1,activeCount(hand.seats));
   const anteVal=each?(data.anteEach??(data.ante!=null?Math.floor(data.ante/n):null)):data.ante;
   sheet(T('盲注级别'),`
     <div class="two">${input('hbStake',T('级别'),stake)}${input('hbLevel',T('盲注等级'),data.level)}</div>
     <div class="seg hbAnteMode">${[['bba','BBA'],['each',T('每人 Ante')]].map(([m,lbl])=>
       `<button type="button" data-ante-mode="${m}" class="${(each?'each':'bba')===m?'on':''}" aria-pressed="${(each?'each':'bba')===m}">${lbl}</button>`).join('')}</div>
     <div class="three">${input('hbSB','SB',data.sb)}${input('hbBB','BB',data.bb)}${input('hbAnte',`<span id="hbAnteLabel">${each?T('每人 Ante'):'BBA'}</span>`,anteVal)}</div>
     <small>${T('独立大盲时，SB 填 0，BTN 后第一位在座玩家付 BB。')}</small>
     ${btn(T('完成'),'hb:levelDone','primary')}`);
   for(const el of modal.querySelectorAll('[data-ante-mode]'))el.onclick=()=>{
     for(const other of modal.querySelectorAll('[data-ante-mode]')){
       const on=other===el;
       other.classList.toggle('on',on);
       other.setAttribute('aria-pressed',String(on))
     }
     $('hbAnteLabel').textContent=el.dataset.anteMode==='each'?T('每人 Ante'):'BBA'
   }
 }
 function commitLevel(stake,level,sb,bb,ante,anteMode='bba'){
   update(h=>{
     if(stake!==h.stake)delete h.structure;
     Object.assign(h,{stake,level,sb,bb});
     if(anteMode==='each'&&ante!=null){
       h.anteMode='each';h.anteEach=ante;
       h.ante=ante*Math.max(1,h.pendingCount?0:activeCount(h.seats))
     }else{
       h.ante=ante;delete h.anteMode;delete h.anteEach
     }
   },false);
   priorTerms=null;selectedStake=stake;setupStep=nextSetup(hand);actor=null;tool=tableTool();
   if(modal.open)modal.close();
   render();root.scrollTo(0,0)
 }
 function num(id){
   const el=$(id),n=el.value===''?null:el.valueAsNumber;
   if(el.validity.badInput||!isChips(n))throw Error(T('请填写非负整数'));
   return n
 }
 function applyLevel(){
   const [stake,level,sb,bb,ante]=['hbStake','hbLevel','hbSB','hbBB','hbAnte'].map(num);
   if(level!==null&&(level<1||level>999)||bb!=null&&sb!=null&&bb<sb)throw Error(T('请核对级别和盲注'));
   const mode=modal.querySelector('[data-ante-mode][aria-pressed=true]')?.dataset.anteMode==='each'?'each':'bba';
   commitLevel(stake,level,sb,bb,ante,mode)
 }
 // The number is exact. A short stack represents repeated chips of a denomination.
 const denominations=[5000,1000,500,100],pileDenominations=[5000,1000,500,100,25,5,1];
 const wagerSpots=[[68.3,31.6],[74.5,38.3],[76,57],[62,68],[55.4,75],[44.6,75],[38,68],[24,57],[25.5,38.3],[31.7,31.6]];
 function chip(n,count=1){
   const depth=Math.min(count-1,3)*3;
   const layers=['0 1px var(--edge)'];
   for(let i=3;i<=depth;i+=3)layers.push(`0 ${i-1}px var(--chip),0 ${i}px var(--rim),0 ${i+1}px var(--edge)`);
   return `<i class="hbChip" data-value="${n}" data-count="${count}" style="--depth:${depth}px;--stack:${layers.join(',')}" aria-hidden="true"></i>`
 }
 function chipGroups(n){
   const groups=[];
   for(const v of pileDenominations){
     const count=Math.floor(n/v);
     if(count)groups.push([v,count]);
     n%=v
   }
   return groups
 }
 function pile(n){
   return chipGroups(n).map(([v,count])=>chip(v,count)).join('')
 }
 function wagers(paid){
   return paid.map((n,i)=>{
       if(!(n>0))return '';
       const [x,y]=wagerSpots[i];
       return `<div class="hbWager" data-seat="${i}" data-total="${n}" style="left:${x}%;top:${y}%" aria-label="${title(i)} · ${fmt(n)}">${pile(n)}</div>`
     }).join('')
 }
 function seatCards(h,s,i,folded,editing,frame){
   if(!TS.inPlay(s)||folded)return '';
   if(editing&&(setupStep==='count'||setupStep==='seats'||h.pendingCount||h.pendingSeats))return '';
   const show=s.cards.length===2&&(!frame||s.type==='me'||replay?.reveal||frame.end);
   if(show)return `<div class="hbSeatCards hasFaces" aria-hidden="true">${s.cards.map(c=>`<span class="cardText ${Odds.suitClass(c)}">${Odds.miniFace(c)}</span>`).join('')}</div>`;
   return '<div class="hbSeatCards hasBacks" aria-hidden="true"><i class="hbBackCard"></i><i class="hbBackCard"></i></div>'
 }
 const eqCache=new Map(),eqPending=new Set();
 function eqKey(board,pairs){
   return board.slice().sort((a,b)=>a-b).join(',')+'|'+pairs.map(([,c])=>c.slice().sort((a,b)=>a-b).join(',')).join(';')
 }
 function computeEquity(key,handId,board,pairs){
   if(eqCache.has(key)||eqPending.has(key))return;
   eqPending.add(key);
   H.calculate(pairs.map(([,c])=>({cards:c})),board,10000).then(r=>{
     eqPending.delete(key);
     eqCache.set(key,r.results.map(x=>x.eq));
     if(page==='notebook'&&['detail','replay','review'].includes(screen)&&hand?.id===handId&&!modal.open&&!decision.open&&!aux.open){
       const top=root.scrollTop;render();root.scrollTo(0,top)
     }
   }).catch(()=>{eqPending.delete(key)})
 }
 function equityFor(h,st,aliveSet,requireVisible=null){
   const need=stages[st];
   if(h.board.length<need)return null;
   const board=h.board.slice(0,need);
   const pairs=[];
   for(const i of aliveSet){
     const s=h.seats[i];
     if(s?.cards?.length===2&&(!requireVisible||requireVisible(i)))pairs.push([i,s.cards])
   }
   if(pairs.length<2)return null;
   pairs.sort((a,b)=>a[0]-b[0]);
   const unknownCount=aliveSet.size-pairs.length;
   const key=eqKey(board,pairs);
   if(eqCache.has(key)){
     const eqs=eqCache.get(key);
     return {map:new Map(pairs.map(([i],idx)=>[i,eqs[idx]])),unknownCount,pending:false}
   }
   if(board.length===5){
     const scores=pairs.map(([i,c])=>[i,TS.rank([...c,...board])]);
     const best=Math.max(...scores.map(([,sc])=>sc));
     const winners=scores.filter(([,sc])=>sc===best).length;
     const eqs=scores.map(([,sc])=>sc===best?1/winners:0);
     eqCache.set(key,eqs);
     return {map:new Map(pairs.map(([i],idx)=>[i,eqs[idx]])),unknownCount,pending:false}
   }
   computeEquity(key,h.id,board,pairs);
   return {map:null,unknownCount,pending:true}
 }
 const fmtEq=v=>(v*100).toFixed(1)+'%';
 function tableView(h,editing,frame=null){
   const deal=dealFor(h);
   const sub=frame?streets[frame.st]:editing?setupStep?setupPrompt():tool==='action'?(actor==null?T('点座位记行动'):label(h,actor)):T(hints[tool]):T('公共牌');
   const board=faces(h.board,5);
   const st=frame?.st??(editing?street:Math.max(stages.indexOf(h.board.length),...h.lines.map((rows,k)=>rows.length?k:0)));
   const {paid,total,opening,posted,remaining}=potState(h,st);
   const center=opening==null?0:Math.max(0,opening-posted);
   const hasWagers=paid.some(n=>n>0);
   const potLabel=`<span>${T(hasWagers?'总底池':'底池')}</span> <b>${amount(total)}</b>`;
   const rsNow=!editing?roundState(h,st):null;
   const preview=editing?skipped(h,st,actor):[];
   const showCards=i=>h.seats[i].type==='me'||replay?.reveal||frame?.end;
   const eqInfo=!editing?equityFor(h,st,rsNow.live,frame?showCards:null):null;
   return `<div class="felt hbTable">
    <div class="oval"><div>
     <small${editing&&(!setupStep&&['me','btn'].includes(tool)||setupStep==='seats')?' class="hbSeatPrompt"':''}>${esc(sub)}</small>
     ${editing?btn(board,'hb:board','hbBoard',`aria-label="${T('公共牌')}"`):`<div class="hbBoard">${board}</div>`}
     <div class="hbCollected" data-center="${center}">${center>0?`${pile(center)}<span class="hbCenterAmt">${fmt(center)}</span>`:''}</div>
    </div></div>
    <div class="dealerMark">${T('荷官')}</div>
    <div class="hbMiddle" data-total="${total??''}">${editing?btn(potLabel,'hb:pot','hbPot'):`<div class="hbPot">${potLabel}</div>`}</div>
    ${wagers(paid)}
    ${h.seats.map((s,i)=>{
      const p=personAt(s),active=TS.inPlay(s),pos=position(h,i);
      const tag=deal?.sb===i&&i===h.button?'BTN/SB':pos;
      const choosing=editing&&h.pendingHero&&tool==='me'&&s.type==='me';
      const txt=active?s.type==='me'&&!choosing?T('本人'):player(s)||T('有人'):T('空位');
      const last=preview.find(a=>a.seat===i)||seatMove(h,st,i)||
        (paid[i]>0?{move:deal?.sb===i?'SB':'BB',amount:paid[i]}:null);
      const folded=last?.move==='Fold';
      const cards=seatCards(h,s,i,folded,editing,frame);
      const eqVal=eqInfo?.map?.has(i)?eqInfo.map.get(i):null;
      const eqTag=eqVal!=null?`<b class="hbSeatEq${eqVal>=.5?' isLead':''}">${fmtEq(eqVal)}</b>`:'';
      const body=`${cards}<small>${i+1}${tag?' '+tag:''}</small><span>${esc(txt)}</span>${s.stack!=null?`<em>${amount(remaining[i])}</em>`:''}${eqTag}${i===h.button?buttonChip(i,true):''}`;
      const cls='seat '+(choosing?'unknown':s.type)+(p?' linked':'')+((editing&&actor===i||frame?.seat===i)?' selected':'')+(folded?' folded':'');
      const moveLabel=last?.amount>=1000000?({'All-in':'AI',Raise:'R',Bet:'B',Call:'C',Limp:'L'}[last.move]||last.move):last?.move;
      const tagMove=last?`<strong class="hbMove" data-move="${last.move}">${moveLabel}${last.amount!=null?' '+fmt(last.amount):''}</strong>`:'';
      const style=`data-slot="${i}" style="${p?'--player:'+tones[p.tone]+';':''}left:${seatsPos[i][0]}%;top:${seatsPos[i][1]}%"`;
      return editing?btn(body+tagMove,'hb:seat:'+i,cls,`${style} aria-label="${esc([title(i),txt,tag,remaining[i]!=null?T('剩余码量')+' '+amount(remaining[i]):''].filter(x=>x!=null).join(' '))}"`):`<div class="${cls}" ${style}>${body}${tagMove}</div>`
    }).join('')}
   </div>`
 }
 const hasAction=(h,i)=>h.lines.some(rows=>rows.some(a=>a.seat===i));
 const protectedSeat=(h,i)=>{
   const s=h.seats[i];
   return s.type==='me'||s.playerId||s.name||s.stack!=null||s.cards.length||hasAction(h,i)
 };
 function startCountSetup(n){
   update(h=>{
     delete h.pendingCount;
     if(n===10){
       delete h.pendingSeats;
       h.seats=Array.from({length:10},unnamed)
     }else if(n>=6){
       h.seats=Array.from({length:10},unnamed);
       h.pendingSeats={target:n,mode:'empty'}
     }else{
       h.seats=Array.from({length:10},empty);
       h.pendingSeats={target:n,mode:'fill'}
     }
   },false);
   setupStep=hand.pendingSeats?'seats':'';
   actor=null;tool=tableTool()
 }
 function pickSetupSeat(i){
   const ps=hand.pendingSeats;
   if(!ps)return;
   const active=activeCount(hand.seats),inPlay=TS.inPlay(hand.seats[i]);
   if(ps.mode==='empty'&&inPlay&&active<=ps.target)return;
   if(ps.mode==='fill'&&!inPlay&&active>=ps.target)return;
   update(h=>{
     h.seats[i]=TS.inPlay(h.seats[i])?empty():unnamed();
     if(activeCount(h.seats)===ps.target)delete h.pendingSeats
   },false);
   setupStep=hand.pendingSeats?'seats':'';
   actor=null;tool=tableTool();render()
 }
 function resize(n){
   if(!numbers.includes(n))return;
   if(setupStep==='count'||hand.pendingCount)return startCountSetup(n);
   if(n===activeCount(hand.seats))return;
   const keep=hand.seats.map((s,i)=>!!protectedSeat(hand,i));
   if(keep.filter(Boolean).length>n)throw Error(T('请先移走多出的玩家或调整 BTN'));
   const free=hand.seats.map((_,i)=>i).filter(i=>!keep[i]);
   // Fill existing seats first and keep a dead button empty when possible.
   const priority=i=>TS.inPlay(hand.seats[i])?i===hand.button?0:1:i===hand.button?3:2;
   free.sort((a,b)=>priority(a)-priority(b));
   update(h=>{
     delete h.pendingCount;delete h.pendingSeats;
     if(n===activeCount(h.seats))return;
     for(const i of free)h.seats[i]=empty();
     while(activeCount(h.seats)<n)h.seats[free.shift()]=unnamed()
   },false)
 }
 async function toggleSeat(i){
   if(i===meIndex(hand.seats))throw Error(T('请先点「我坐哪」调整本人位置'));
   if(hasAction(hand,i))throw Error(T('这个座位有行动，请先修改对应行动'));
   if(protectedSeat(hand,i)&&!await ask(T('清空座位？'),T('清除这手牌中该座的玩家、总码量和底牌。'),T('清空'),true))return;
   if(actor===i)actor=null;
   update(h=>{
     if(TS.inPlay(h.seats[i])&&activeCount(h.seats)===2)throw Error(T('至少保留两人'));
     h.seats[i]=TS.inPlay(h.seats[i])?empty():unnamed()
   })
 }
 function changeSeat(i){
   if(setupStep==='seats')return pickSetupSeat(i);
   if(tool==='action')return selectActor(i);
   if(tool==='fill')return toggleSeat(i);
   if(tool==='people')return openSeat(i);
   if(tool==='me'&&!TS.inPlay(hand.seats[i]))throw Error(T('空位不能设为本人，请点在座位置'));
   const ordered=inOrder(hand);
   update(h=>{
     if(tool==='btn')return placeButton(h,i);
     delete h.pendingHero;
     const me=meIndex(h.seats);
     if(me<0){
       const s=h.seats[i];
       h.seats[i]={type:'me',cards:s.cards,stack:s.stack};
       return
     }
     if(i===me)return;
     [h.seats[me],h.seats[i]]=[h.seats[i],h.seats[me]];
     for(const rows of h.lines)for(const a of rows){
       if(a.seat===me)a.seat=i;else if(a.seat===i)a.seat=me
     }
   },false);
   actor=null;tool=tableTool();render();warnOrder(ordered)
 }
 function pickPlayer(i,returnToMove){
   if(setupStep)return toast(setupPrompt());
   const s=hand.seats[i];
   if(s.type==='me'){
     if(hand.pendingHero)return toast(T('请先选择自己的座位'));
     return openSeat(i)
   }
   openSeatPool(i,hand.seats,p=>{
     // A late identification must not replace the seat's chips, cards or actions.
     const who=p?{type:p.type,name:p.name,playerId:p.id}:anonymous();
     update(h=>{h.seats[i]={...who,cards:s.cards,stack:s.stack}},true,p&&!personById(p.id)?p:null)
   })
   if(returnToMove)$('seatPool').returnToMove=returnToMove
 }
 function openSeat(i){
   const s=hand.seats[i],self=s.type==='me',linkedPerson=personAt(s);
   seatEdit={i,cards:s.cards.slice()};
   const seatRoles=[{key:'unknown',name:T(classes.unknown)},{key:'reg',name:T(classes.reg)},{key:'fun',name:T(classes.fun)},...customRoles().map(r=>({key:r.id,name:r.name}))];
   sheet([title(i),self?T('本人'):player(s),position(hand,i)].filter(Boolean).join(' · '),`<div class="two hbHoleFields">
    ${input('hbStack',T('总码量'),s.stack)}
    <div><small>${optionalLabel('底牌')}</small>${btn(faces(s.cards,2),'hb:seatCards','hbCardPair',`id="hbSeatCards" aria-label="${T('底牌 · 可选')}"`)}</div>
   </div>
   ${self?'':`<div class="hbSeatField"><div class="spread hbSeatHead"><label for="hbName">${T('玩家')}</label><div class="row">${linkedPerson?btn(T('编辑档案 ›'),'hb:editProfile:'+linkedPerson.id,'sub small accent'):''}${player(s)?btn(T('清空'),'hb:person:','sub small'):''}</div></div>
    <input id="hbName" type="search" maxlength="32" value="${esc(player(s))}" placeholder="${T('搜索玩家或输入新昵称')}"></div>
   <div id="hbNewRole" class="hbNewRole" hidden><small>${T('新昵称将自动加入玩家库 · 选择分类')}</small>
    <div class="choices roleChoices">${seatRoles.map(r=>`<label><input type="radio" name="hbRole" value="${esc(r.key)}" ${r.key==='unknown'?'checked':''}><span>${esc(r.name)}</span></label>`).join('')}</div></div>
   <div class="hbNames poolList" id="hbNames"></div>`}
   ${btn(T('确定'),'hb:seatDone','primary')}
   <div class="two">${btn(T('设为 BTN'),'hb:seatBTN','outline') }${self?'':btn(T('设为空位'),'hb:vacate','outline neg')}</div>`);
   if(!self)filterNames()
 }
 function doneSeat(setButton=false){
   const {i,cards}=seatEdit,s=hand.seats[i],stack=num('hbStack');
   const nickname=$('hbName')?.value.trim()||'',p=nickname&&personByName(nickname);
   if(p&&hand.seats.some((v,j)=>j!==i&&v.playerId===p.id))throw Error(T('这位玩家已在其他座位'));
   // Editing chips on an old hand must not bring a deleted profile back.
   const kept=!p&&s.playerId&&nickname===s.name?{type:s.type,id:s.playerId,name:s.name}:null;
   let add=null;
   if(!p&&!kept&&nickname){
     const picked=modal.querySelector('[name="hbRole"]:checked')?.value||'unknown';
     add=profileForRole(nickname,picked)
   }
   const who=p||kept||add;
   const seat=s.type==='me'?{type:'me'}:who?{type:who.type,playerId:who.id,name:who.name}:anonymous();
   update(h=>{
     if(setButton)placeButton(h,i);
     if(!setButton||TS.inPlay(s)||nickname||stack!==null||cards.length)h.seats[i]={...seat,stack,cards}
   },false,add);
   if(setButton){tool=tableTool();actor=null}
   modal.close();render();
   if(add)toast(T('已将「{0}」加入玩家库',add.name))
 }
 function pick(target,seat){
   const board=target==='board',index=board?-1:target==='hero'?meIndex(hand.seats):target==='seatCards'?seatEdit.i:seat;
   const source=board?hand.board:target==='seatCards'?seatEdit.cards:hand.seats[index].cards;
   const used=hand.seats.flatMap((s,i)=>i===index?[]:s.cards).concat(board?[]:hand.board);
   picking={i:board?-1:0,max:board?5:2,cards:source.slice(),used,
     title:board?T('公共牌'):title(index)+' · '+(index===meIndex(hand.seats)?T('我的手牌'):T('底牌')),
     done:cards=>{
       if(target==='seatCards'){
         seatEdit.cards=cards;$('hbSeatCards').innerHTML=faces(cards,2)
       }else{
         if(board&&cards.length>hand.board.length&&stages.indexOf(cards.length)>street){street=stages.indexOf(cards.length);actor=null}
         update(h=>{if(board)h.board=cards;else h.seats[index].cards=cards})
       }
     }
   };
   drawPicker();aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
 }
 // Order follows the physical seats, including a dead button. The skipped
 // players are previewed until a move is chosen, then saved as one undo step.
 function unavailable(h,st){
   return new Set(h.lines.slice(0,st+1).flat().filter(a=>a.move==='Fold'||a.move==='All-in').map(a=>a.seat))
 }
 function facingBet(h,st,rs,i){
   // Even a bet with an unknown size must be answered.
   return rs.high==null||rs.paid[i]==null||rs.high>rs.paid[i]||
     (st===0&&h.bb==null&&dealFor(h)?.bb!==i)
 }
 function skipped(h,st,target){
   const deal=dealFor(h);
   if(!deal||target==null||!TS.inPlay(h.seats[target]))return [];
   const rs=roundState(h,st);
   if(rs.closed||!rs.due.has(target))return [];
   const rows=h.lines[st],out=[];
   const prev=rows.length?rows[rows.length-1].seat:st===0?deal.bb:h.button;
   if(rows.length&&prev===target)return [];
   for(let i=(prev+1)%10;i!==target;i=(i+1)%10){
     if(!rs.due.has(i))continue;
     out.push(st>0&&!facingBet(h,st,rs,i)?{seat:i,move:'Check',amount:null}:{seat:i,move:'Fold',amount:null,auto:true})
   }
   return out
 }
 function seatMove(h,current,i){
   for(let st=current;st>=0;st--){
     const rows=h.lines[st];
     for(let j=rows.length-1;j>=0;j--){
       const a=rows[j];
       if(a.seat===i&&(st===current||a.move==='Fold'||a.move==='All-in'))return a
     }
   }
   return null
 }
 function selectActor(i){
   if(!TS.inPlay(hand.seats[i]))return openSeat(i);
   if(hand.button==null){tool='btn';actor=null;render();return}
   const rs=roundState(hand,street),rows=hand.lines[street];
   const lastIdx=rows.map(a=>a.seat).lastIndexOf(i);
   if((!rs.due.has(i)||rs.closed)&&lastIdx>=0){
     actor=null;
     return moveSheet(street,lastIdx,rows[lastIdx])
   }
   if(unavailable(hand,street).has(i)||!rs.due.has(i))return openSeat(i);
   actor=actor===i?null:i;render()
 }
 function lineButton(h,a,st,index,editable){
   const left=chipsLeft(h,st,a.seat,index+1);
   const rem=left==null?'':`<small class="hbRem">${fmt(left)}</small>`;
   let eqBadge='';
   if(!editable&&!a.auto&&h.seats[a.seat]?.cards?.length===2){
     const rsBefore=roundState(h,st,h.lines[st].slice(0,index));
     const eq=equityFor(h,st,rsBefore.live);
     if(eq?.map?.has(a.seat))eqBadge=`<span class="hbLineEq">${fmtEq(eq.map.get(a.seat))}</span>`;
     else if(eq?.pending)eqBadge='<span class="hbLineEq isDim">…</span>'
   }
   const cur=!editable&&screen==='detail'&&replay&&!replay.frames[replay.index]?.end&&replay.frames[replay.index].st===st&&replay.frames[replay.index].n-1===index;
   const text=`<span class="hbWho">${esc(cleanLabel(h,a.seat))}${rem}${eqBadge}</span><b data-move="${a.move}">${a.auto?`<small>${T('跳过')}</small> `:''}${a.move}${a.amount!=null?' '+fmt(a.amount):''}</b>`;
   if(editable)return btn(text,'hb:editMove:'+st+':'+index,'hbLine');
   const fi=screen==='detail'&&replay?replay.frames.findIndex(f=>!f.end&&f.st===st&&f.n===index+1):-1;
   return fi>=0?btn(text,'hb:jump:'+fi,'hbLine'+(cur?' activeStep':'')):`<div class="hbLine${cur?' activeStep':''}">${text}</div>`
 }
 function lineRows(h,st,editable){
   const rows=h.lines[st],lines=[];
   for(let i=0;i<rows.length;){
     const first=i;
     while(rows[i]?.auto)i++;
     if(i-first>1){
       const group=rows.slice(first,i),names=group.map(a=>position(h,a.seat)||title(a.seat));
       lines.push(`<details class="hbFolds"><summary>${names[0]} → ${names.at(-1)} <b>Fold × ${group.length}</b></summary>
         ${group.map((a,j)=>lineButton(h,a,st,first+j,editable)).join('')}</details>`)
     }else{
       lines.push(lineButton(h,rows[first],st,first,editable));i=first+1
     }
   }
   return lines.join('')
 }
 function streetEquityBar(h,st){
   const endLive=roundState(h,st).live,startLive=roundState(h,st,[]).live;
   const eq=equityFor(h,st,endLive)||equityFor(h,st,startLive);
   if(!eq)return '';
   if(eq.pending)return `<div class="hbStreetEq"><small class="dim">${T('计算权益中…')}</small></div>`;
   const items=[...eq.map].map(([seat,v])=>`<span class="hbEqItem${h.seats[seat].type==='me'?' isMe':''}">${esc(position(h,seat)||title(seat))} <b>${fmtEq(v)}</b></span>`).join('');
   const unk=eq.unknownCount?`<small class="hbEqNote">${T('未含 {0} 位未知底牌',eq.unknownCount)}</small>`:'';
   return `<div class="hbStreetEq">${items}${unk}</div>`
 }
 function timeline(h,editable=false){
   return h.lines.map((rows,st)=>{
     if(!hasStreet(h,st))return '';
     const cards=st?h.board.slice(stages[st-1],stages[st]):[];
     return `<div class="hbStreet">
       <div class="spread"><strong>${streets[st]}</strong><span class="row">${faces(cards,cards.length)}</span>
       ${editable?btn(T('起始底池')+' '+amount(potState(h,st).opening),'hb:pot:'+st,'sub small'):`<small>${T('起始底池')} ${amount(potState(h,st).opening)}</small>`}</div>
       ${editable?'':streetEquityBar(h,st)}
       ${lineRows(h,st,editable)}
     </div>`
   }).join('')
 }
 
 // Plain text is derived from logged actions, so edits, undo and replay stay in sync.
 const codes={Fold:'F',Check:'X',Call:'C',Bet:'B',Raise:'R','All-in':'AI',Limp:'L'};
 const hasStreet=(h,st)=>h.lines[st].length>0||h.pots[st]!=null||st>0&&h.board.length>=stages[st];
 // Keep every fold in the replay. Hide only untouched seats in its summaries.
 function visibleActions(h,st){
   const seen=new Set();
   return h.lines[st].filter(a=>{
     const show=st!==0||!a.auto||a.move!=='Fold'||seen.has(a.seat);
     seen.add(a.seat);return show
   })
 }
 function notation(h,st){
   return visibleActions(h,st).map(a=>(position(h,a.seat)||'#'+(a.seat+1))+' '+codes[a.move]+(a.amount??'')).join(' · ')
 }
 const estimatedHand=h=>/^\[(推算|Estimated|Ước tính)\]/m.test(h.note);
 function topChart(h){
   const hero=meIndex(h.seats);
   const bands=streets.map((street,st)=>{
     if(!hasStreet(h,st))return '';
     const pot=potState(h,st);
     const board=h.board.slice(stages[st-1]||0,stages[st]).map(n=>`<span class="cardText ${Odds.suitClass(n)}">${Odds.miniFace(n)}</span>`).join('');
     const line=visibleActions(h,st).map(a=>`<span class="${a.seat===hero?'mine':''}">${esc(position(h,a.seat)||'#'+(a.seat+1))} <b data-move="${a.move}">${codes[a.move]}${a.amount==null?'':' '+fmt(a.amount)}</b></span>`).join('');
     return `<span class="hbBand"><span class="hbBandHead"><strong>${street}</strong>${board}<small>${T('底池')} ${pot.opening==null?'—':fmt(pot.opening)} → ${pot.total==null?'—':fmt(pot.total)}</small></span>${line?`<span class="hbBandMoves">${line}</span>`:''}</span>`
   }).join('');
   return bands?btn(`<span class="spread"><b>${T('行动线图')}</b><small class="accent">${T('保存图片')} ↗</small></span>${bands}`,'hb:diagram','hbTopChart'):''
 }
 function shortLines(h){
   return streets.map((s,st)=>{
     if(!hasStreet(h,st))return '';
     const board=H.describe(h.board.slice(stages[st-1]??0,stages[st]));
     return [st?s:'PF',board?'['+board+']':'',notation(h,st)].filter(Boolean).join('  ')
   }).filter(Boolean).join('\n')
 }
 function caption(h){
   const text=shortLines(h);
   if(!text)return h.seats.some(s=>s.cards.length)?`<div class="hbShort">${btn('▶ '+T('回放'),'hb:replay','hbLaunch smallbtn')}</div>`:'';
   return `<div class="hbShort"><div class="spread">${btn(T('行动简写')+' ⌄','hb:toggleText','sub small','aria-controls="hbText" aria-expanded="false"')}
     <div class="row">${btn(T('行动线图'),'hb:diagram','sub accent small')}${btn(T('复制'),'hb:copy','sub small')}${btn('▶ '+T('回放'),'hb:replay','hbLaunch smallbtn')}</div></div>
     <div class="hbText" id="hbText" dir="ltr" hidden>${esc(text)}</div></div>`
 }
 // The image is a projection of the actual replay. Never include player names,
 // ledger identifiers, timestamps or private notes in a shareable file.
 function diagram(h,estimated=false,preview=false,bb=false){
   const hero=meIndex(h.seats),deal=dealFor(h),unit=bb?'BB':T('码');
   const pos=i=>position(h,i)||'#'+(i+1);
   const money=n=>n==null?'—':bb?String(+(n/h.bb).toFixed(2)):fmt(n);
   const known=h.seats.flatMap((s,i)=>TS.inPlay(s)&&(s.cards.length||s.stack!=null||i===hero)?[i]:[]);
   known.sort((a,b)=>(b===hero)-(a===hero));
   const groups=h.lines.map((_,st)=>visibleActions(h,st));
   const end=Math.max(0,...streets.map((_,st)=>hasStreet(h,st)?st:0));
   const width=720,top=166+Math.ceil(known.length/2)*62;
   const heights=groups.map(g=>82+Math.ceil(g.length/3)*86);
   const height=top+heights.slice(0,end+1).reduce((a,b)=>a+b,0)+14;
   const canvas=document.createElement('canvas'),scale=Math.min(2,8000/height,Math.sqrt(10000000/(width*height)));
   canvas.width=Math.floor(width*scale);canvas.height=Math.floor(height*scale);
   const c=canvas.getContext('2d');
   c.scale(scale,scale);c.textBaseline='middle';
   const white='#eff6fd',mint='#6de1bf',gold='#ffc675',dim='#9aafc3',dark='#0c151f';
   function rect(x,y,w,t,fill,r=12){
     c.fillStyle=fill;c.beginPath();
     if(c.roundRect)c.roundRect(x,y,w,t,r);else c.rect(x,y,w,t);
     c.fill()
   }
   function write(str,x,y,size,fill=white,align='left',max=width,bold=600){
     c.font=bold+' '+size+'px system-ui, sans-serif';c.textAlign=align;c.fillStyle=fill;
     c.fillText(str,x,y,max)
   }
   function cards(list,x,y){
     list.forEach((n,j)=>{
       const left=x+j*59;
       rect(left,y-22,54,44,['#344252','#b8344e','#1566b4','#18705e'][n%4],7);
       write('23456789TJQKA'[n>>2]+'♠♥♦♣'[n%4],left+27,y,25,white,'center',49,750)
     })
   }
   c.fillStyle=dark;c.fillRect(0,0,width,height);
   const uncertain=estimated||estimatedHand(h);
   write(T('行动线图'),22,36,33,mint,'left',230,800);
   write([preview?T('预览'):'',uncertain?T('含推算'):'',unit].filter(Boolean).join('   /   '),696,36,25,uncertain?gold:dim,'right',430);
   write([h.stake?(h.venueId?Venues.summary(h):fmt(h.stake)):'',h.level?'Lv.'+h.level:'',activeCount(h.seats)+(' '+T('人'))].filter(Boolean).join('  ·  '),24,84,25,white,'left',390);
   write('★  '+T('我')+'  '+pos(hero),694,84,25,mint,'right',270);
   const ante=totalAnte(h)===0?T('无前注'):h.anteMode==='each'?'Ante  '+money(totalAnte(h)):'BBA  '+money(h.ante);
   const posts=[deal?.sb!=null?'SB  '+money(h.sb):'','BB  '+money(h.bb),ante].filter(Boolean);
   write(posts.join('     '),24,130,25,dim,'left',664);
   known.forEach((i,j)=>{
     const x=24+j%2*344,y=184+Math.floor(j/2)*62,s=h.seats[i];
     write(pos(i),x,y,25,i===hero?mint:dim,'left',91);
     cards(s.cards,x+96,y);
     if(s.stack!=null)write(money(s.stack),x+322,y,24,white,'right',s.cards.length?105:202)
   });
   let y=top;
   for(let st=0;st<=end;st++){
     const pot=potState(h,st),board=h.board.slice(stages[st-1]||0,stages[st]);
     rect(14,y,692,heights[st]-10,'#142532',15);
     write(streets[st],28,y+34,28,white,'left',126);
     cards(board,162,y+34);
     write(T('底池')+' '+money(pot.opening)+' → '+money(pot.total),690,y+34,25,gold,'right',board.length===3?348:440);
     groups[st].forEach((a,j)=>{
       const x=26+j%3*225,at=y+65+Math.floor(j/3)*86,mine=a.seat===hero;
       const color=({Fold:dim,Check:'#a3c9ff',Call:mint,Limp:mint,Raise:gold,Bet:gold,'All-in':'#ff899c'})[a.move];
       rect(x,at,217,77,mine?'#1c4143':'#203647',10);
       write(pos(a.seat)+(mine?' ★':''),x+12,at+21,24,mine?mint:white,'left',190);
       write(a.move,x+12,at+55,25,color,'left',a.amount==null?190:86);
       if(a.amount!=null)write(money(a.amount),x+205,at+55,25,white,'right',103,750)
     });
     y+=heights[st]
   }
   const image=new Image();
   image.className='hbImage';image.alt=shortLines(h);image.src=canvas.toDataURL('image/png');
   image.addEventListener('click',()=>image.classList.toggle('zoom'));
   return image
 }
 async function saveDiagram(){
   const url=$('hbImage')?.firstChild?.src;
   if(!url?.startsWith('data:image/png;base64,'))return;
   const data=url.split(',')[1],name='hand.png';
   if(native?.saveHandImage){native.saveHandImage(data);return}
   if(navigator.canShare){
     const file=new File([Uint8Array.from(atob(data),s=>s.charCodeAt(0))],name,{type:'image/png'});
     if(navigator.canShare({files:[file]})){
       try{return await navigator.share({files:[file]})}catch(e){if(e.name==='AbortError')return}
     }
   }
   const link=document.createElement('a');link.download=name;link.href=url;link.click()
 }
 async function copyText(){
   const text=shortLines(hand);
   if(!text)return;
   try{await navigator.clipboard.writeText(text)}
   catch{
     if(!$('hbText'))sheet(T('行动简写'),`<div class="hbText" id="hbText" dir="ltr">${esc(text)}</div>`);
     const el=$('hbText');el.hidden=false;
     const r=document.createRange(),s=window.getSelection();
     r.selectNodeContents(el);s.removeAllRanges();s.addRange(r);
     if(!document.execCommand('copy'))return toast(T('已选中简写，可长按复制'));
     s.removeAllRanges()
   }
   toast(T('已复制行动线'))
 }
 let replay=null;
 function buildFrames(h){
   const frames=[];
   for(let st=0;st<4;st++){
     const rows=h.lines[st];
     if(!st||hasStreet(h,st))frames.push({st,n:0});
     for(let n=1;n<=rows.length;n++)frames.push({st,n})
   }
   frames.push({st:frames.at(-1).st,n:frames.at(-1).n,end:true});
   return frames
 }
 // Preview a supplied hand without taking over an active editor or replay.
 function previewFrame(h,index){
   const frames=buildFrames(h).filter(f=>f.end||!f.n||!h.lines[f.st][f.n-1].auto);
   const f=frames[index]||frames[0],a=!f.end&&h.lines[f.st][f.n-1];
   const snap=frameSnap(h,f);
   const caption=f.end?T('回放结束'):a?`${position(h,a.seat)} · ${a.move}${a.amount!=null?' '+fmt(a.amount):''}`:streets[f.st];
   return {table:tableView(snap,false,{st:f.st,seat:a?.seat,end:!!f.end}),caption,count:frames.length}
 }
 function initReplay(h,atEnd=false){
   stop();
   const frames=buildFrames(h);
   replay={id:h.id,frames,index:atEnd?frames.length-1:0,from:screen,top:root.scrollTop,tick:null,speed:1,reveal:false}
 }
 function beginReplay(){
   initReplay(hand,false);
   enter('replay');play()
 }
 function stop(){
   if(!replay)return;
   clearTimeout(replay.tick);replay.tick=null
 }
 function exitReplay(){
   stop();
   const {from,top}=replay;replay=null;screen=from;
   go('notebook',{top})
 }
 function play(){
   const r=replay;
   stop();
   if(r.index>=r.frames.length-1)r.index=0;
   function advance(){
     if(replay!==r||page!=='notebook'||!['replay','detail','review'].includes(screen))return;
     const f=r.frames[r.index];
     const ms=(f.n?1300:1000)/r.speed;
     r.tick=f.end?null:setTimeout(()=>{r.index=actionIndex(1);advance()},ms);
     render()
   }
   advance()
 }
 function seek(n){
   stop();
   replay.index=Math.min(replay.frames.length-1,Math.max(n,0));render()
 }
 // Never remove actions from the hand. The slider and fine steps still
 // reach every frame, including folds skipped by normal playback.
 function actionIndex(direction){
   const {frames,index}=replay;
   for(let k=index+direction;k>=0&&k<frames.length;k+=direction){
     const f=frames[k];
     if(f.end||f.st!==0||!f.n||hand.lines[0][f.n-1].move!=='Fold')return k
   }
   return index
 }
 function frameSnap(h,f){
   return {...h,pots:h.pots.map((n,i)=>i<=f.st?n:null),board:h.board.slice(0,stages[f.st]),lines:h.lines.map((rows,i)=>i<f.st?rows:i===f.st?rows.slice(0,f.n):[])}
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&replay?.tick){stop();render()}
 });
 function replayView(h){
   const {frames,index,tick,speed,reveal}=replay;
   const f=frames[index],st=f.st,end=f.end,me=meIndex(h.seats);
   const snap=frameSnap(h,f);
   const a=!end&&snap.lines[st][f.n-1];
   const now=end?T('回放结束'):a?cleanLabel(h,a.seat):st?T('发公共牌'):T('发底牌');
   const step=a?`<b data-move="${a.move}">${a.move}${a.amount!=null?' '+fmt(a.amount):''}</b>`:`<b class="accent">${end?'✓':streets[st]}</b>`;
   const pairs=h.seats.map((s,i)=>{
     if(!s.cards.length||i!==me&&!reveal&&!end)return '';
     return `<span>${esc(position(h,i)||title(i))} ${faces(s.cards,2)}</span>`
   }).filter(Boolean);
   const cards=h.seats.some((s,i)=>i!==me&&s.cards.length);
   return `<div class="shell notebook hbPlayback">
    <header class="hbHead">${btn('‹ '+T('返回'),'hb:back','sub')}<h2>${T('手牌回放')}</h2>${btn(speed+'×','hb:speed','sub accent')}</header>
    <main>
     <div class="spread hbInfo"><small>${esc(levelText(h)||T('未填级别'))}</small><small>${T('剩余码量')}</small></div>
     <div class="seg hbTabs">${streets.map((s,i)=>{
       const j=frames.findIndex(x=>x.st===i);
       return btn(s,'hb:jump:'+j,i===st?'on':'',j<0?'disabled':'')
     }).join('')}</div>
     ${tableView(snap,false,{st,seat:a?.seat,end:!!end})}
     <div class="spread hbNow"><strong>${esc(now)}</strong>${step}</div>
     <div class="hbControls">
      <div class="row"><small>${index+1}/${frames.length}</small><input type="range" aria-label="${T('回放进度')}" id="hbSeek" min="0" max="${frames.length-1}" value="${index}"></div>
      <div class="three">${btn('‹ '+T('上一步'),'hb:step:-1','outline',index?'':'disabled')}
      ${btn(tick?'Ⅱ '+T('暂停'):end?'↻ '+T('重播'):'▶ '+T('播放'),'hb:play','primary')}
      ${btn(T('下一步')+' ›','hb:step:1','outline',end?'disabled':'')}</div>
     </div>
     <div class="spread hbShow"><div class="hbPairs">${pairs.join('')}</div>
      ${cards&&!end?btn(T(reveal?'隐藏对手牌':'看对手牌'),'hb:reveal','sub accent small'):''}</div>
     ${shortLines(snap)?`<div class="hbText">${esc(shortLines(snap))}</div>`:''}
     ${end&&h.note?`<p class="hbNoteText">${esc(h.note)}</p>`:''}
    </main></div>`
 }

 function actions(h){
   const sel=actor!=null,pass=skipped(h,street,actor),st=streets[street];
   const next=!sel?`<strong>${T('点座位后可选玩家，也可长按座位')}</strong>`:h.seats[actor].type==='me'?
     `<strong>${esc(label(h,actor))}</strong>`:
     btn(esc(position(h,actor)||title(actor))+' · '+esc(player(h.seats[actor])||T('选择玩家'))+' ›','hb:pool:'+actor,'sub hbActor accent');
   const options=sel?moveOptions(h,street,actor):null;
   return `<div class="hbActions">
    ${sel||!h.lines.some(rows=>rows.length)?`<div class="spread">${next}${sel?btn(T('总码量与底牌')+' ›','hb:actorEdit','sub small accent'):`<small>${T(street?'跳过的玩家自动 Check':'跳过的玩家自动 Fold')}</small>`}</div>`:''}
    ${['Check','Fold'].map(move=>{
       const names=pass.filter(a=>a.move===move).map(a=>position(h,a.seat)||title(a.seat));
       return names.length?`<small class="hbSkip">${T(move==='Check'?'将自动 Check':'将自动 Fold')} · ${names.join(' / ')}</small>`:''
     }).join('')}
    ${sel?`<div class="hbMoves">${options.buttons.map(m=>btn(m,'hb:move:'+m,'',`data-move="${m}"${options.short&&m==='Raise'?' disabled':''}`)).join('')}</div>`:''}
    <div class="spread hbAdvance">${btn('↶ '+T('撤回'),'hb:undo','sub small',h.lines[street].length?'':'disabled')}
    ${btn(T('起始底池')+' '+amount(potState(h,street).opening)+' ›','hb:pot','sub small')}
    ${street===3?btn(T('看行动线')+' ›','hb:scroll','sub accent small'):btn(streets[street+1]+' ›','hb:next','sub accent small')}</div>
   </div>`
 }
 // Replay the betting round. Blinds are contributions, not voluntary actions:
 // a limped pot still waits for the BB. A raise reopens action for the rest.
 // A player whose whole stack went in blind never acts. Someone who did act had chips,
 // so a tiny stack there is a typing slip (often counted in BB) and must not change the pot.
 const acted=(h,i)=>h.lines.some(rows=>rows.some(a=>a.seat===i));
 // A blind can only post the chips it has left after the ante.
 function blindPosts(h){
   const deal=dealFor(h),left=deal?startingStacks(h):[];
   const post=(i,n)=>{
     const chips=deal&&i!=null&&!acted(h,i)?left[i]:null,short=n>0&&chips!=null&&chips<=n;
     return {seat:deal?i:null,chips:short?chips:n,short}
   };
   return [post(deal?.sb,h.sb||0),post(deal?.bb,h.bb||0)]
 }
 const blindTotal=h=>blindPosts(h).reduce((sum,p)=>sum+p.chips,0);
 function roundState(h,st,rows=h.lines[st]){
   const live=new Set(h.seats.flatMap((s,i)=>TS.inPlay(s)?[i]:[])),allIn=new Set();
   const paid=h.seats.map(()=>0);
   for(const a of h.lines.slice(0,st).flat()){
     if(a.move==='Fold')live.delete(a.seat);
     if(a.move==='All-in')allIn.add(a.seat)
   }
   const active=()=>[...live].filter(i=>!allIn.has(i));
   const blinds=st===0&&dealFor(h);
   const posts=blindPosts(h),antes=antePaid(h);
   for(const i of [...live])if(antes[i]>0&&antes[i]===h.seats[i].stack&&!acted(h,i))allIn.add(i);
   for(const p of posts){
     if(p.short&&live.has(p.seat))allIn.add(p.seat);
     if(blinds&&p.seat!=null)paid[p.seat]=p.chips
   }
   const posted=blinds?posts[0].chips+posts[1].chips:0;
   let due=new Set(active()),high=blinds?h.bb||0:0;
   for(const {seat,move,amount} of rows){
     if(move==='Fold')live.delete(seat);
     if(move==='All-in')allIn.add(seat);
     if(move==='Bet'||move==='Raise'||move==='All-in'){
       paid[seat]=amount;
       if(move!=='All-in'||amount==null||high==null||amount>high){
         high=amount;due=new Set(active())
       }
     }else if(move==='Call'||move==='Limp'){
       paid[seat]=amount==null||paid[seat]==null?null:paid[seat]+amount
     }
     due.delete(seat)
   }
   const able=active(),only=able[0];
   const runout=able.length===0||able.length===1&&(!due.has(only)||high!=null&&paid[only]>=high);
   const complete=live.size>1&&(runout||!due.size&&able.every(i=>high==null||paid[i]==null||paid[i]>=high));
   return {paid,high,complete,runout,posted,closed:live.size===1||complete,live,allIn,due}
 }
 // An override is a street's opening balance. Preflop already includes both
 // blinds and one ante. Raise/All-in replace a seat's bet, calls add the delta.
 // Net street contributions after returning any uncalled excess.
 function matched(paid,closed){
   if(!closed||paid.includes(null))return paid;
   const [,second]=paid.slice().sort((a,b)=>b-a);
   return paid.map(n=>Math.min(n,second))
 }
 // Nobody antes more than they have.
 function antePaid(h){
   return antesOwed(h).map((n,i)=>h.seats[i].stack==null||acted(h,i)?n:Math.min(n,h.seats[i].stack))
 }
 function antesIn(h){
   const total=totalAnte(h),paid=antePaid(h);
   return total==null?null:total-antesOwed(h).reduce((short,n,i)=>short+n-paid[i],0)
 }
 function antesOwed(h){
   const paid=Array(10).fill(0);
   if(h.anteMode==='each'){
     const active=h.seats.flatMap((s,i)=>TS.inPlay(s)?[i]:[]);
     if(!active.length)return paid;
     if(h.anteEach!=null){
       for(const i of active)paid[i]=h.anteEach;
       return paid
     }
     const tot=h.ante||0,each=Math.floor(tot/active.length),rem=tot%active.length;
     active.forEach((i,idx)=>{paid[i]=each+(idx<rem?1:0)});
     return paid
   }
   const big=dealFor(h)?.bb;
   if(big!=null&&(h.ante||0)>0)paid[big]=h.ante;
   return paid
 }
 function startingStacks(h){
   const antes=antePaid(h);
   return h.seats.map((s,i)=>s.stack==null?null:Math.max(0,s.stack-antes[i]))
 }
 function subtractChips(balance,paid){
   return balance==null||paid==null?null:Math.max(0,balance-paid)
 }
 function potState(h,st){
   const anteTot=antesIn(h);
   let total=h.bb==null&&h.sb==null&&anteTot==null?null:blindTotal(h)+(anteTot||0);
   const remaining=startingStacks(h);
   for(let k=0;k<=st;k++){
     const {paid,posted,closed}=roundState(h,k);
     const automatic=total,opening=h.pots[k]??automatic;
     const contributions=matched(paid,closed);
     remaining.forEach((n,i)=>remaining[i]=subtractChips(n,contributions[i]));
     total=null;
     if(opening!=null&&!contributions.includes(null)){
       const delta=contributions.reduce((sum,n)=>sum+n,0)-posted;
       if(opening+delta>=0)total=opening+delta
     }
     if(k===st)return {paid,posted,automatic,opening,total,remaining}
   }
 }
 // A raise-to includes any chips already put in on this street, but never the BBA.
 function streetStack(h,st,i){
   return st?potState(h,st-1).remaining[i]:startingStacks(h)[i]
 }
 function chipsLeft(h,st,i,index){
   const rows=index<0?h.lines[st]:h.lines[st].slice(0,index);
   return subtractChips(streetStack(h,st,i),roundState(h,st,rows).paid[i])
 }
 function moveOptions(h,st,i,index=-1){
   const rows=index<0?h.lines[st]:h.lines[st].slice(0,index);
   const rs=roundState(h,st,rows),{paid,high}=rs;
   const blinds=st===0&&dealFor(h);
   const facing=facingBet(h,st,rs,i);
   const call=facing&&paid[i]!=null&&high>paid[i]?high-paid[i]:null;
   const cap=streetStack(h,st,i);
   const short=call!=null&&cap!=null&&cap>paid[i]&&cap<=high;
   return {buttons:['Fold',facing?'Call':'Check',blinds||high!==0?'Raise':'Bet'],call,cap,short}
 }
 // Auto-pickers only append the missing board cards. Cancelling leaves the
 // just-recorded action intact and existing streets can still be edited.
 function advanceBoard(to){
   const last=stages.indexOf(hand.board.length);
   if(last>=to){street=to;actor=null;render();return}
   const next=last+1,limit=stages[next];
   picking={i:-1,max:limit,cards:hand.board.slice(),fixed:hand.board.length,
     used:hand.seats.flatMap(s=>s.cards),title:streets[next]+' · '+T('选 {0} 张牌',limit-hand.board.length),
     done:cards=>{
       if(cards.length!==limit)return;
       update(h=>h.board=cards,false);
       street=next;actor=null;render()
     },
     after:()=>{if(next<to)advanceBoard(to)}
   };
   drawPicker();aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
 }
 function legalMoveError(h,st,rowsBefore,a){
   if(!TS.inPlay(h.seats[a.seat]))return T('空位不能行动');
   const rs=roundState(h,st,rowsBefore);
   if(rs.closed)return T('本街行动已结束');
   if(!rs.live.has(a.seat)||rs.allIn.has(a.seat))return T('这位玩家 Fold 或 All-in 后还有行动，请先核对行动线');
   if(!rs.due.has(a.seat))return T('当前不轮到这位玩家行动');
   const blinds=st===0&&dealFor(h);
   const facing=facingBet(h,st,rs,a.seat);
   if(a.move==='Check'&&facing)return T('当前有人下注，不能 Check');
   if((a.move==='Call'||a.move==='Limp')&&!facing)return T('当前无人下注，不能 Call');
   if(a.move==='Bet'&&(blinds||facing))return T('当前已有下注，请选 Raise 或 All-in');
   if(a.move==='Raise'&&!blinds&&!facing)return T('当前无人下注，请选 Bet 或 All-in');
   if(a.move==='Bet'&&a.amount!=null&&a.amount<=0)return T('下注金额须大于 0');
   if(a.move==='Raise'&&a.amount!=null&&rs.high!=null&&a.amount<=rs.high)return T('加注金额须大于当前最高注 {0}',fmt(rs.high));
   if(a.move==='All-in'&&a.amount!=null&&a.amount<=0)return T('全下金额须大于 0');
   return null
 }
 const overStack=(h,st,a)=>{
   const cap=['Bet','Raise','All-in'].includes(a.move)&&a.amount!=null?streetStack(h,st,a.seat):null;
   return cap!=null&&(a.amount>cap||a.amount===cap&&a.move!=='All-in')
 };
 // Seats that already put in more than the stack they were given. That stack is unreliable, never cap by it.
 function doubtful(h){
   const out=new Set();
   if(h)for(let st=0;st<4;st++){
     if(!h.lines[st].length)continue;
     const {paid}=roundState(h,st);
     paid.forEach((n,i)=>{const cap=streetStack(h,st,i);if(n!=null&&cap!=null&&n>cap)out.add(i)})
   }
   return out
 }
 // Seats, blinds, BTN or a stack changed. Keep the action order, refresh what each call and all-in costs.
 function resync(h,old){
   const wrong=doubtful(old);
   for(let st=0;st<4;st++)h.lines[st].forEach((a,j)=>{
     const trust=!wrong.has(a.seat)||h.seats[a.seat].stack!==old.seats[a.seat].stack;
     const rs=roundState(h,st,h.lines[st].slice(0,j)),paid=rs.paid[a.seat],cap=trust?streetStack(h,st,a.seat):null,high=rs.high;
     if(paid==null||high==null)return;
     // An all-in that matched the old stack exactly moves with the stack.
     const was=trust&&old?streetStack(old,st,a.seat):null;
     const whole=a.move==='All-in'&&a.amount!=null&&was!=null&&a.amount===was;
     if((a.move==='Call'||a.move==='Limp'||whole&&a.amount<=high)&&high>paid){
       if(cap!=null&&cap>paid&&cap<=high)h.lines[st][j]={seat:a.seat,move:'All-in',amount:cap};
       else h.lines[st][j]={seat:a.seat,move:a.move==='All-in'?'Call':a.move,amount:high-paid}
     }else if(cap!=null&&(whole||overStack(h,st,a)))h.lines[st][j]={seat:a.seat,move:'All-in',amount:cap}
   })
 }
 // Every recorded move already includes the seats skipped before it.
 function inOrder(h){
   return h.lines.every((rows,st)=>rows.every((a,j)=>{
     const before=clone(h);
     before.lines[st]=rows.slice(0,j);
     return roundState(before,st).due.has(a.seat)&&!skipped(before,st,a.seat).length
   }))
 }
 function warnOrder(ordered){
   if(ordered&&!inOrder(hand))toast(T('座位变了，原来的行动顺序对不上，请核对行动线'))
 }
 function trimAutoTail(rows){
   while(rows.length&&rows.at(-1).auto)rows.pop()
 }
 // Moving on means nobody else acted: seats facing a bet folded, the others checked.
 // Leave the street alone when that would end the hand, a caller is probably missing.
 function settleStreet(){
   const st=street,copy=clone(hand),rows=copy.lines[st],first=rows.length;
   // Browsing a hand that already continues must not change it.
   if(!first||!dealFor(copy)||copy.lines.slice(st+1).some(r=>r.length))return;
   for(let k=1,prev=rows.at(-1).seat;k<=10;k++){
     const i=(prev+k)%10,rs=roundState(copy,st);
     if(rs.closed)break;
     if(rs.due.has(i))rows.push(facingBet(copy,st,rs,i)?{seat:i,move:'Fold',amount:null,auto:true}:{seat:i,move:'Check',amount:null})
   }
   if(rows.length===first||roundState(copy,st).live.size<2)return;
   update(h=>Object.assign(h,copy),false);
   checkBatches.push({st,first,last:rows.length-1})
 }
 // Replay from an edited or deleted step: auto-sync subsequent Calls and flag any illegal suffix.
 function reconcile(copy,startSt,startIdx,isDelete=false,old=hand){
   const wrong=doubtful(old);
   const headEnd=isDelete?startIdx:startIdx+1;
   const prefix=copy.lines[startSt].slice(0,headEnd);
   if(!isDelete){
     const err=legalMoveError(copy,startSt,prefix.slice(0,-1),prefix.at(-1));
     if(err)throw Error(err)
   }
   let recalc=0,conflicts=0;
   const rest=copy.lines[startSt].slice(headEnd);
   const built=prefix.slice();
   let stopped=false;
   for(let j=0;j<rest.length;j++){
     const rs=roundState(copy,startSt,built);
     if(rs.closed){conflicts+=rest.length-j;stopped=true;break}
     let step={...rest[j]};
     if(!rs.live.has(step.seat)||rs.allIn.has(step.seat)||!rs.due.has(step.seat)){
       conflicts+=rest.length-j;stopped=true;break
     }
     const facing=facingBet(copy,startSt,rs,step.seat);
     if(step.move==='Call'||step.move==='Limp'){
       if(!facing){conflicts+=rest.length-j;stopped=true;break}
       if(rs.high!=null&&rs.paid[step.seat]!=null){
         const need=rs.high-rs.paid[step.seat],cap=streetStack(copy,startSt,step.seat);
         if(cap!=null&&cap>rs.paid[step.seat]&&cap<=rs.high){
           if(step.move!=='All-in'||step.amount!==cap){step={seat:step.seat,move:'All-in',amount:cap};recalc++}
         }else if(step.amount!==need){
           step={...step,amount:need};recalc++
         }
       }
     }else if(!wrong.has(step.seat)&&overStack(copy,startSt,step)){
       step={seat:step.seat,move:'All-in',amount:streetStack(copy,startSt,step.seat)};recalc++
     }else if(legalMoveError(copy,startSt,built,step)){
       conflicts+=rest.length-j;stopped=true;break
     }
     built.push(step)
   }
   if(stopped)trimAutoTail(built);
   copy.lines[startSt]=built;
   for(let k=startSt+1;k<4;k++){
     const rows=copy.lines[k];
     if(!rows.length)continue;
     if(stopped||!roundState(copy,k-1).complete){
       conflicts+=rows.length;copy.lines[k]=[];stopped=true;continue
     }
     const next=[];
     for(let j=0;j<rows.length;j++){
       const rs=roundState(copy,k,next);
       if(rs.closed){conflicts+=rows.length-j;stopped=true;break}
       let step={...rows[j]};
       if(!rs.live.has(step.seat)||rs.allIn.has(step.seat)||!rs.due.has(step.seat)){
         conflicts+=rows.length-j;stopped=true;break
       }
       const facing=facingBet(copy,k,rs,step.seat);
       if(step.move==='Call'||step.move==='Limp'){
         if(!facing){conflicts+=rows.length-j;stopped=true;break}
         if(rs.high!=null&&rs.paid[step.seat]!=null){
           const need=rs.high-rs.paid[step.seat],cap=streetStack(copy,k,step.seat);
           if(cap!=null&&cap>rs.paid[step.seat]&&cap<=rs.high){
             if(step.move!=='All-in'||step.amount!==cap){step={seat:step.seat,move:'All-in',amount:cap};recalc++}
           }else if(step.amount!==need){
             step={...step,amount:need};recalc++
           }
         }
       }else if(!wrong.has(step.seat)&&overStack(copy,k,step)){
         step={seat:step.seat,move:'All-in',amount:streetStack(copy,k,step.seat)};recalc++
       }else if(legalMoveError(copy,k,next,step)){
         conflicts+=rows.length-j;stopped=true;break
       }
       next.push(step)
     }
     if(stopped)trimAutoTail(next);
     copy.lines[k]=next
   }
   return {recalc,conflicts}
 }
 function forgetBatches(st,index){
   checkBatches=checkBatches.filter(b=>b.st<st||b.st===st&&b.last<index)
 }
 function removeStep(rows,index,st){
   let first=checkBatches.find(b=>b.st===st&&b.last===index)?.first??index;
   if(!rows[index]?.auto)while(first>0&&rows[first-1].auto)first--;
   rows.splice(first,index-first+1);
   return first
 }
 async function commitMove(st,a,index=-1){
   const copy=clone(hand),rows=copy.lines[st],cap=streetStack(copy,st,a.seat);
   if(['Bet','Raise','All-in'].includes(a.move)&&a.amount!=null&&cap!=null){
     if(a.amount>cap)throw Error(T('超过总码量，本街最多 {0}',fmt(cap)));
     if(a.amount===cap)a={...a,move:'All-in'}
   }
   let info={recalc:0,conflicts:0},batch;
   const reseated=index>=0&&rows[index].seat!==a.seat&&inOrder(hand);
   if(index<0){
     const skips=skipped(copy,st,a.seat);
     if(skips.some(step=>step.move==='Check'))batch={st,first:rows.length,last:rows.length+skips.length};
     rows.push(...skips);
     const err=legalMoveError(copy,st,rows,a);
     if(err)throw Error(err);
     rows.push(a)
   }else{
     const prev=rows[index];
     const edited=a.move==='Fold'&&prev?.auto&&prev.seat===a.seat?{...a,auto:true}:a;
     if(prev&&prev.seat!==a.seat){
       // The seats passed over belong to the old actor. Work them out again for the new one,
       // who also takes over what the old one did later.
       let first=index;
       while(first>0&&rows[first-1].auto)first--;
       const fresh=!copy.lines.flat().some(s=>s.seat===a.seat&&!s.auto);
       const rest=rows.splice(first).slice(index-first+1);
       if(fresh)for(const step of [...rest,...copy.lines.slice(st+1).flat()])if(step.seat===prev.seat&&!step.auto)step.seat=a.seat;
       rows.push(...skipped(copy,st,a.seat),edited);
       index=rows.length-1;
       for(const step of rest){
         if(step.auto&&!roundState(copy,st).due.has(step.seat))continue;
         rows.push(...skipped(copy,st,step.seat),step)
       }
     }else rows[index]=edited;
     info=reconcile(copy,st,index,false);
     if(info.conflicts&&!await ask(T('修改会影响后续行动'),
       T('此修改会使后续 {0} 步行动不合法。确认后将保存修改并清除冲突的后续行动。',info.conflicts),
       T('确认并清理后续'),true))return
   }
   update(h=>Object.assign(h,copy),false);
   if(index>=0)forgetBatches(st,index);
   else if(batch)checkBatches.push(batch);
   modal.close();actor=null;render();
   if(info.recalc)toast(T('已修改行动，同步更新 {0} 步跟注金额',info.recalc));
   warnOrder(reseated);
   if(index<0&&st<3&&!hand.lines.slice(st+1).some(rows=>rows.length)){
     const round=roundState(hand,st);
     if(round.complete)advanceBoard(round.runout?3:st+1)
   }
 }
 async function removeMove(){
   const {st,index}=actionEdit;
   const copy=clone(hand);
   const startIdx=removeStep(copy.lines[st],index,st);
   const info=reconcile(copy,st,startIdx,true);
   if(info.conflicts&&!await ask(T('删除会影响后续行动'),
     T('删除此步会使后续 {0} 步行动不合法。确认后将一并清除冲突的后续行动。',info.conflicts),
     T('确认并清理后续'),true))return;
   actor=null;
   update(h=>Object.assign(h,copy));
   forgetBatches(st,startIdx);
   modal.close();
   if(info.recalc)toast(T('已删除，同步更新 {0} 步跟注金额',info.recalc))
 }
 async function undoMove(){
   const st=street,copy=clone(hand);
   if(!copy.lines[st].length)return;
   const first=removeStep(copy.lines[st],copy.lines[st].length-1,st),info=reconcile(copy,st,first,true);
   if(info.conflicts&&!await ask(T('删除会影响后续行动'),
     T('删除此步会使后续 {0} 步行动不合法。确认后将一并清除冲突的后续行动。',info.conflicts),
     T('确认并清理后续'),true))return;
   actor=null;
   update(h=>Object.assign(h,copy));
   forgetBatches(st,first)
 }
 async function chooseMove(move){
   if(actor==null||unavailable(hand,street).has(actor))return;
   const options=moveOptions(hand,street,actor);
   if(!options.buttons.includes(move))return;
   const a={seat:actor,move,amount:null};
   if(['Fold','Check'].includes(move))return commitMove(street,a);
   if(move==='Call'&&options.call!=null){
     if(options.short){a.move='All-in';a.amount=options.cap}
     else a.amount=options.call;
     return commitMove(street,a)
   }
   moveSheet(street,-1,a)
 }
 const wantsAmount=move=>!['Fold','Check'].includes(move);
 const amountLabel=m=>T(m==='Raise'||m==='All-in'?'本街加到 · 码':m==='Call'||m==='Limp'?'本次跟注 · 码':'下注 · 码');
 function moveSheet(st,index,a){
   actionEdit={st,index};
   const editing=index>=0,sizing=!editing&&['Bet','Raise'].includes(a.move);
   sheet((editing?T('修改')+' · ':'')+streets[st]+' · '+label(hand,a.seat),`
    ${editing?`<div class="two hbSeatLinks">
     <button type="button" id="hbMovePlayer" class="outline accent"></button>
     ${btn(T('总码量与底牌')+' ›','hb:editSeatFromMove','outline accent')}
    </div>
    <label>${T('行动座位')}<select id="hbWho">${hand.seats.map((s,i)=>TS.inPlay(s)?`<option value="${i}" ${i===a.seat?'selected':''}>${esc(label(hand,i))}</option>`:'').join('')}</select></label>`:''}
    <div class="spread">
     ${sizing?`<div class="seg hbSize">${[a.move,'All-in'].map(m=>`<button type="button" data-size="${m}" aria-pressed="${m===a.move}">${m}</button>`).join('')}</div>`:
       editing?`<label>${T('行动')}<select id="hbMove"></select></label>`:`<strong>${a.move}</strong>`}
     <small>${T('剩余码量')} <b id="hbMoveStack">${amount(chipsLeft(hand,st,a.seat,index))}</b></small>
    </div>
    <div id="hbMoveAmount" ${wantsAmount(a.move)?'':'hidden'}>
    ${editing?`<small>${T('修改金额会自动同步后续跟注')}</small>`:''}
    ${input('hbAmount',`<span id="hbAmountLabel">${amountLabel(a.move)}</span>`,a.amount,'number',`placeholder="${T('选填')}"`)}
     <div class="hbChipKeys">${[...denominations].reverse().map(n=>btn(chip(n)+'+'+(n>=1000?n/1000+'k':n),'hb:chip:'+n,'')).join('')}
     ${btn(T('清空'),'hb:chip:0','sub')}</div></div>
    ${btn(T(editing?'保存修改':'记录')+' '+a.move,'hb:moveDone:'+a.seat+':'+a.move,'primary', 'id="hbMoveDone"')}
    ${editing?btn(T('删除这步'),'hb:removeMove','sub neg'):''}`);
   const field=$('hbAmount'),values={[a.move]:field.value};
   let prev=a.move;
   function selectMove(m,seat){
     values[prev]=field.value;
     $('hbMoveAmount').hidden=!wantsAmount(m);
     $('hbAmountLabel').textContent=amountLabel(m);
     $('hbMoveDone').textContent=T(editing?'保存修改':'记录')+' '+m;
     const {call,cap}=moveOptions(hand,st,seat,index);
     field.value=values[m]??(m==='All-in'?cap:m==='Call'?call:null)??'';
     prev=m
   }
   if(editing){
     const who=$('hbWho'),move=$('hbMove');
     const choose=$('hbMovePlayer'),panel=modal.firstElementChild;
     function refreshSeat(){
       const seat=Number(who.value),s=hand.seats[seat];
       const text=label(hand,seat);
       panel.querySelector('h2').textContent=T('修改')+' · '+streets[st]+' · '+text;
       who.selectedOptions[0].textContent=text;
       choose.hidden=s.type==='me';
       choose.textContent=T(player(s)?'更换玩家':'选择玩家')+' ›'
     }
     choose.onclick=()=>{
       const seat=Number(who.value),top=modal.scrollTop;
       if(hand.seats[seat].type==='me')return;
       // Keep the actual controls, including typed bets that aren't saved yet.
       pickPlayer(seat,()=>{
         modal.replaceChildren(panel);refreshSeat();modal.scrollTop=top
       })
     };
     function editOptions(){
       const seat=Number(who.value),opts=moveOptions(hand,st,seat,index).buttons;
       refreshSeat();
       // Keep a historical move editable even if an earlier step has changed.
       if(seat===a.seat&&['Check','Call','Limp'].includes(a.move))opts[1]=a.move;
       if(seat===a.seat&&['Bet','Raise'].includes(a.move))opts[2]=a.move;
       opts.push('All-in');
       const current=opts.includes(prev)?prev:opts[1];
       move.innerHTML=opts.map(m=>`<option ${m===current?'selected':''}>${m}</option>`).join('');
       $('hbMoveStack').textContent=amount(chipsLeft(hand,st,seat,index));
       selectMove(current,seat)
     }
     who.onchange=editOptions;move.onchange=()=>selectMove(move.value,Number(who.value));
     editOptions()
   }else{
     for(const el of modal.querySelectorAll('[data-size]'))el.onclick=()=>{
       for(const other of modal.querySelectorAll('[data-size]'))other.setAttribute('aria-pressed',String(el===other));
       selectMove(el.dataset.size,a.seat)
     };
   }
 }
 async function doneMove(i,m){
   const {st,index}=actionEdit;
   const move=$('hbMove')?.value||modal.querySelector('[data-size][aria-pressed=true]')?.dataset.size||m;
   const seat=Number($('hbWho')?.value??i);
   const value=wantsAmount(move)?num('hbAmount'):null;
   await commitMove(st,{move,seat,amount:value},index)
 }
 function openPot(st){
   const {automatic,total}=potState(hand,st);
   sheet(streets[st]+' · '+T('起始底池'),`
     <div class="spread"><strong>${T('当前底池')}</strong><strong class="accent">${amount(total)}</strong></div>
     ${input('hbPotValue',T('本街开始时的底池 · 码'),hand.pots[st],'number',`placeholder="${amount(automatic)}"`)}
     <small>${T('留空自动计算。手填金额只替换本街起始底池。')} ${st===0?T('翻前起始底池含盲注和 Ante。'):''}</small>
     ${btn(T('确定'),'hb:potDone:'+st,'primary')}`);
   $('hbPotValue').focus()
 }
 const HAND_BATCH=200;
 let history=true,allIns=false,origin='table',query='',handCache=null;
 const section=()=>allIns?'runs':'records';
 const emptyPage=()=>({top:0,shown:HAND_BATCH});
 const paging={records:emptyPage(),runs:emptyPage()};
 const currentPage=()=>paging[section()];
 function library(){go('players',{history:true,top:currentPage().top})}
 function clearList(){allIns=false;query='';filters={};paging.records=emptyPage()}
 function reset(){stop();replay=null;history=true;runStake=runVenue='';runClass=-1;paging.runs=emptyPage();clearList()}
 function showPlayers(){go('players',{history:false})}
 function setTab(isHist,target){
   history=!!isHist;
   if(target)allIns=target==='runs'
 }
 function heroLabel(h){
   const me=meIndex(h.seats);
   return [position(h,me),title(me)].filter(Boolean).join(' · ')
 }
 function moveBadge(a){
   if(!a)return '<span class="hbLatest dim">—</span>';
   return `<span class="hbLatest" data-move="${a.move}">${a.move}${a.amount==null?'':`<b>${fmt(a.amount)}</b>`}</span>`
 }
 function opponents(h,latest){
   return [...latest].filter(([i])=>h.seats[i].type!=='me').map(([i,a])=>{
     const s=h.seats[i],p=personAt(s),seatLabel=[position(h,i),title(i)].filter(Boolean).join(' · ');
     const who=player(s)||T('选玩家');
     const canAct=!a&&h.button!=null&&!h.pendingHero&&!unavailable(h,street).has(i);
     return `<div class="hbHero hbOpponent" data-seat="${i}">
       <div class="hbIdentity">
        ${btn(`<small>${esc(seatLabel)}</small><b>${esc(who)} ›</b>`,'hb:pool:'+i,'hbChoose',`style="--ink:${p?tones[p.tone]:'var(--accent)'}"`)}
        ${btn(faces(s.cards,2),'hb:hole:'+i,'hbCardPair',`aria-label="${esc(seatLabel+' · '+T('底牌'))}"`)}
       </div>
       ${btn(`<small>${T('总码量')}</small><b>${s.stack==null?'＋':fmt(s.stack)}</b>`,'hb:stack:'+i,'hbStack')}
       ${canAct?btn(T('行动'),'hb:act:'+i,'hbAct',`aria-pressed="${actor===i}"`):moveBadge(a)}
     </div>`
   }).join('')
 }
 // A profile shortcut supplies a local suggestion only. Never send the profile to a model.
 let profileTarget;
 function suggestedPlayer(h){
   if(profileTarget?.handId!==h.id||h.seats.some(s=>s.playerId===profileTarget.playerId))return;
   return personById(profileTarget.playerId)
 }
 function profileSeat(h){
   const p=suggestedPlayer(h);
   if(!p)return '';
   const choices=h.seats.map((s,i)=>TS.inPlay(s)&&s.type!=='me'&&!s.playerId&&!s.name?
     `<option value="${i}">${esc(position(h,i)||title(i))}</option>`:'').join('');
   if(!choices)return '';
   return `<label class="spread">${esc(p.name)}<select id="hbProfileSeat"><option value="">${T('选择位置')}</option>${choices}</select></label>`
 }
 function editor(h){
   const me=meIndex(h.seats),s=me>=0?h.seats[me]:null,n=activeCount(h.seats);
   const ready=!setupStep&&h.button!=null&&!h.pendingHero&&me>=0&&tool==='action';
   const hasLevel=h.stake!=null||h.level!=null||h.bb!=null||h.sb!=null||h.ante!=null;
   const modes=seg('hb:tool',tool,[['btn','BTN'+(h.button==null?'':' '+(h.button+1))],['me',me<0||h.pendingHero?T('我坐哪'):T('本人')+' '+(me+1)],['action',T('行动')],['people',T('玩家与总码量')],['fill',T('调空位')]],'seg seatModes');
   const count=setupStep?'':btn(n+' '+T('人')+' ⌄','hb:count','hbCount');
   // A seat can be identified long before it acts. Keep these rows pinned
   // through edits, undo and reload without creating a synthetic action.
   const latest=new Map();
   h.seats.forEach((seat,i)=>{
     if(TS.inPlay(seat)&&(seat.playerId||seat.name||seat.stack!=null||seat.cards.length))latest.set(i,null)
   });
   for(const a of h.lines.flat())if(!a.auto||latest.has(a.seat)||a.seat===me)latest.set(a.seat,a);
   const hero=s?`<div class="hbHero">
     ${btn(`<span>${h.pendingHero?T('我的手牌'):T('我')+' · '+esc(position(h,me)||title(me))}</span>${faces(s.cards,2)}`,'hb:hero','hbCardPair',`aria-label="${T('我的手牌')}"`)}
     ${btn(`<small>${T('总码量')}</small><b>${s.stack==null?'＋':fmt(s.stack)}</b>`,'hb:stack:'+me,'hbStack')}
     ${ready?moveBadge(latest.get(me)):count}
   </div>`:'';
   const lines=timeline(h,true);
   return `<div class="shell notebook">
    <header class="hbHead">${btn('‹ '+T(handBy(h.id)?'详情':origin.startsWith('session:')?'返回牌局':origin==='table'?'牌桌':'历史'),'hb:back','sub')}<h2>${T(handBy(h.id)?'编辑手牌':'记手牌')}</h2>${btn(T('手牌历史')+' ›','hb:library','sub accent')}</header>
    <main>
     ${setupGuide(h)}
     ${seg('hb:street',street,streets.map((s,i)=>[i,s+(h.lines[i].length?' · '+h.lines[i].length:'')]),'seg hbTabs')}
     ${tableView(h,true)}
     ${ready?profileSeat(h):''}
     ${setupStep?'':ready?actions(h):modes}
     ${!ready&&['people','fill'].includes(tool)?`<div class="hbHint">${T(hints[tool])}</div>`:''}
     ${caption(h)}
     ${hero}
     ${opponents(h,latest)}
     <div class="hbLog" id="hbLog"><div class="spread"><h3>${T('行动线')}</h3><small>${T('点记录可修改')}</small></div>
      ${lines||`<small>${T('点座位，再选动作。翻前跳过记 Fold，翻后能过牌时记 Check。')}</small>`}</div>
     ${ready||hasLevel||!setupStep?`<div class="hbSetup">
      <div class="spread"><h3>${T('牌桌设置')}</h3>${ready?count:''}${btn('↑ '+T('返回牌桌'),'hb:top','sub accent small')}</div>
      ${ready?modes:''}
      ${setupStep?'':btn(`<span>${T('盲注级别')}</span><b>${esc(levelText(h)||T('未填级别'))} ›</b>`,'hb:stakes','levelSummary spread sub full')}
     </div>`:''}
     <label class="hbNote">${T('复盘笔记')}<textarea id="hbNote" rows="3" placeholder="${T('结果、思路或想复盘的问题')}">${esc(h.note)}</textarea></label>
     ${(()=>{
       const linkedEv=sessionBy(h.sessionId),liveEv=!linkedEv&&draft()?.id===h.sessionId?draft():null;
       const labelText=linkedEv?sessionCaption(linkedEv):liveEv?T('进行中的牌桌'):T(h.sessionId?'原牌局未找到，重新关联':'未关联（独立手牌）');
       return btn(`<span>${T('关联牌局')}</span><b>${esc(labelText)} ›</b>`,'hb:pickSession','levelSummary spread sub full hbSessionPick')
     })()}
     <div class="spread">${btn(`<span>${dateValue(h.at)}</span>${icon('pencil')}`,'hb:date','clockField dateField',`aria-label="${T('记录时间')} ${esc(h.at.replace('T',' '))}"`)}${btn(T(handBy(h.id)?'放弃修改':'放弃草稿'),'hb:discard','sub neg small')}</div>
    </main>
    <div class="hbBottom"><small id="hbState">${T(db.pokerDraft?'已存草稿':'独立记录，不计盈亏')}</small>${btn(T('保存手牌'),'hb:save','primary')}</div>
   </div>`
 }
 function stakeBadge(h){
   if(h.stake)return `<span class="hbStakeTag">${esc(Venues.summary(h))}</span>`;
   if(bbOnly(h))return `<span class="hbStakeTag">BB ${fmt(h.bb)}</span>`;
   if(h.sb!=null||h.bb!=null)return `<span class="hbStakeTag">${amount(h.sb)}/${amount(h.bb)}</span>`;
   return `<span class="hbStakeTag isEmpty">${T('未填级别')}</span>`
 }
 function seatDot(s){
   const who=player(s);
   if(!who)return '';
   const p=personAt(s);
   const bg=p?tones[p.tone]:'#8ea1b2';
   return `<i class="hbDot" style="background:${bg}" aria-hidden="true"></i>`
 }
 function seatPosBadge(h,i){
   const pos=position(h,i)||title(i);
   return `<span class="hbPosTag">${esc(pos)}</span>`
 }
 function cardsSummary(h){
   const me=meIndex(h.seats),out=handOutcome(h);
   const heroCards=me>=0?h.seats[me].cards:[];
   const firstOpp=h.seats.findIndex((s,i)=>i!==me&&s.cards.length===2);
   const lead=out.heroParticipated&&heroCards.length===2?`<span class="hbHandGroup">${seatPosBadge(h,me)}${faces(heroCards,2)}</span>`:
     firstOpp>=0?`<span class="hbHandGroup">${seatDot(h.seats[firstOpp])}${seatPosBadge(h,firstOpp)}${faces(h.seats[firstOpp].cards,2)}</span>`:'';
   const board=h.board.length?`<span class="hbBoardCards">${faces(h.board,h.board.length)}</span>`:'';
   return lead||board?`<div class="hbFaces">${lead}${lead&&board?'<i></i>':''}${board}</div>`:''
 }
 function summary(h){
   const me=meIndex(h.seats),out=handOutcome(h);
   const ntPrefix=I18n.latin?'~NT$':T('约')+' NT$';
   const result=out.heroNet!=null?`<span class="hbOutcome"><b class="${color(out.heroNet)}">${signed(out.heroNet)} ${T('码')}</b>${out.heroNT!=null?`<span class="hbNtTag">${ntPrefix}${signed(out.heroNT)}</span>`:''}</span>`:
     out.total>0?`<span class="hbOutcome"><span class="hbPotChip">${T('底池')} <b>${fmt(out.total)}</b></span>${out.potNT!=null?`<span class="hbNtTag">${ntPrefix}${fmt(out.potNT)}</span>`:''}</span>`:'';
   const players=h.seats.map((s,i)=>i!==me&&player(s)).filter(Boolean);
   return `<div class="hbTopRow">${stakeBadge(h)}${result}</div>
     ${cardsSummary(h)}
     <div class="spread"><small>${esc(h.at.replace('T',' '))}</small><small>${h.lines.flat().length} ${T('步行动')} ›</small></div>
     ${players.length||h.note?`<span class="hbExcerpt">${esc([...players,h.note].filter(Boolean).join(' · '))}</span>`:''}`
 }
 function reviewBody(h,compact=false){
   const seats=h.seats.map((s,i)=>{
     if(!TS.inPlay(s)||!(s.cards.length||player(s)||s.stack!=null||i===meIndex(h.seats)))return '';
     return `<div class="hbReadSeat"><span>${esc(cleanLabel(h,i))}</span><small>${s.stack===null?'':fmt(s.stack)+' '+T('码')}</small><span class="row">${faces(s.cards,s.cards.length)}</span></div>`
   }).join('');
   const controls=compact&&shortLines(h)?`<div class="spread hbReviewTools">
     ${btn(T('逐步明细')+(replay.steps?' ⌃':' ⌄'),'hb:steps','sub',`aria-expanded="${!!replay.steps}"`)}
     ${btn(T('复制简写'),'hb:copy','sub accent')}</div>`:'';
   return `<div class="hbReviewSeats">${seats}</div>${controls}${!compact||replay.steps?timeline(h):''}${h.note?`<p class="hbNoteText">${esc(h.note)}</p>`:''}`
 }
 function cardKey(arr){return arr.slice().sort((a,b)=>a-b).join(',')}
 function allInExtract(h){
   const ev=sessionBy(h.sessionId)||(draft()?.id===h.sessionId?draft():null);
   if(!ev||ev.kind!=='cash')return null;
   const me=meIndex(h.seats);
   if(me<0||h.seats[me].cards.length!==2)return null;
   const firstAllIn=blindPosts(h).some(p=>p.short)||antePaid(h).some((n,i)=>n>0&&n===h.seats[i].stack&&!acted(h,i))?0:h.lines.findIndex(rows=>rows.some(a=>a.move==='All-in'));
   if(firstAllIn<0)return null;
   const lastSt=Math.max(0,stages.indexOf(h.board.length),...h.lines.map((r,k)=>r.length?k:0));
   const anteTot=antesIn(h),anteCost=antePaid(h);
   let running=h.bb==null&&h.sb==null&&anteTot==null?null:blindTotal(h)+(anteTot||0);
   const betByStreet=[],betInvested=Array(10).fill(0),foldSt=Array(10).fill(-1);
   h.lines.forEach((rows,st)=>rows.forEach(a=>{if(a.move==='Fold'&&foldSt[a.seat]<0)foldSt[a.seat]=st}));
   let lastRound=null;
   for(let k=0;k<=lastSt;k++){
     const r=roundState(h,k);
     lastRound=r;
     if(!r.closed)return null;
     const opening=h.pots[k]??running;
     const contrib=matched(r.paid,r.closed);
     if(opening==null||contrib.includes(null))return null;
     betByStreet.push(contrib);
     contrib.forEach((n,i)=>{betInvested[i]+=n});
     const delta=contrib.reduce((s,n)=>s+n,0)-r.posted;
     if(opening+delta<0)return null;
     running=opening+delta
   }
   if(!lastRound||!lastRound.complete)return null;
   if(h.board.length<5&&!lastRound.runout)return null;
   const alive=[...lastRound.live];
   if(alive.length<2||!alive.includes(me)||!alive.some(i=>lastRound.allIn.has(i)))return null;
   if(!alive.every(i=>h.seats[i].cards.length===2))return null;
   const seatOrder=[me,...alive.filter(i=>i!==me)];
   const levels=[...new Set(betInvested.filter(n=>n>0))].sort((a,b)=>a-b);
   const extra=running-betInvested.reduce((s,n)=>s+n,0);
   if(extra<0)return null;
   const rawSlices=[];
   let prev=0;
   for(const cap of levels){
     const amount=betInvested.reduce((s,n)=>s+Math.max(0,Math.min(n,cap)-prev),0);
     const elig=seatOrder.flatMap((seat,idx)=>betInvested[seat]>=cap?[idx]:[]);
     if(amount>0&&elig.length>=2)rawSlices.push({from:prev,to:cap,amount,elig,heroBet:elig.includes(0)?cap-prev:0});
     prev=cap
   }
   if(!rawSlices.length){
     if(extra<=0)return null;
     rawSlices.push({from:0,to:0,amount:0,elig:seatOrder.map((_,idx)=>idx),heroBet:0})
   }
   if(rawSlices[0].elig.length!==seatOrder.length)return null;
   const merged=[];
   for(const sl of rawSlices){
     const last=merged.at(-1);
     if(last&&last.elig.length===sl.elig.length&&last.elig.every((v,idx)=>v===sl.elig[idx])){
       last.to=sl.to;last.amount+=sl.amount;last.heroBet+=sl.heroBet
     }else merged.push({...sl})
   }
   merged[0].amount+=extra;
   if(merged.length>=seatOrder.length)return null;
   const cumAt=(st,seat)=>{let s=0;for(let k=0;k<=st;k++)s+=betByStreet[k][seat];return s};
   const bandAt=(st,from,to)=>{
     let s=0;
     for(let seat=0;seat<10;seat++)s+=Math.max(0,Math.min(cumAt(st,seat),to)-from);
     return s
   };
   const potOverrideSt=h.pots.reduce((best,v,k)=>v!=null&&k<=lastSt?k:best,0);
   for(let idx=0;idx<merged.length;idx++){
     const L=merged[idx],full=bandAt(lastSt,L.from,L.to);
     let st=firstAllIn;
     if(full>0){
       for(let k=0;k<=lastSt;k++){if(bandAt(k,L.from,L.to)===full){st=Math.max(k,firstAllIn);break}}
     }
     if(idx===0&&extra>0&&potOverrideSt>st)st=potOverrideSt;
     for(let seat=0;seat<10;seat++){
       if(!alive.includes(seat)&&betInvested[seat]>L.from&&foldSt[seat]>st)st=foldSt[seat]
     }
     // Two players with chips behind can still bet, so nobody is all-in for this side pot.
     if(idx&&L.elig.filter(k=>!lastRound.allIn.has(seatOrder[k])).length>1)st=3;
     L.lockSt=idx?Math.max(st,merged[idx-1].lockSt):st
   }
   if(!merged.some(L=>L.elig.includes(0)&&L.lockSt<3))return null;
   const maxLockSt=merged.at(-1).lockSt,need=stages[maxLockSt];
   if(h.board.length<need)return null;
   const board=h.board.slice(0,need);
   const testLayers=merged.map(L=>({eligible:L.elig,boardCount:stages[L.lockSt]}));
   if(!TS.validLayers(testLayers,seatOrder.length,board.length))return null;
   const heroBetContested=merged.reduce((s,L)=>s+L.heroBet,0);
   const heroCostVal=heroBetContested+Math.min(anteCost[me],extra);
   const cost=heroCostVal>0?heroCostVal:null;
   let got=null;
   if(h.board.length===5){
     const scores=new Map(seatOrder.map((seat,idx)=>[idx,TS.rank([...h.seats[seat].cards,...h.board])]));
     let won=0;
     for(const L of merged){
       if(!L.elig.includes(0))continue;
       const best=Math.max(...L.elig.map(idx=>scores.get(idx)));
       const win=L.elig.filter(idx=>scores.get(idx)===best);
       if(win.includes(0))won+=L.amount/win.length
     }
     got=Math.round(won)
   }
   const opps=seatOrder.slice(1).map(i=>({cards:h.seats[i].cards.slice(),playerId:h.seats[i].playerId||''}));
   const mainStreet=stages[merged[0].lockSt]===board.length?null:stages[merged[0].lockSt];
   const sides=merged.slice(1).map(L=>({
     eligible:L.elig,
     amount:L.amount,
     street:stages[L.lockSt]===board.length?null:stages[L.lockSt]
   }));
   return {ev,sourceHandId:h.id,isLive:ev===draft(),st:merged[0].lockSt,hero:h.seats[me].cards.slice(),opps,board,
     pot:merged[0].amount,mainStreet,sides,cost,got,note:h.note||''}
 }
 function similarLegacyRunout(ev,ext){
   const hk=cardKey(ext.hero),bk=cardKey(ext.board);
   const ok=ext.opps.map(o=>cardKey(o.cards)).sort().join('|');
   return (ev.hands||[]).some(r=>{
     if(r.sourceHandId)return false;
     try{
       const rh=cardKey(TS.cards(r.hero)),rb=cardKey(TS.cards(r.board||''));
       const ro=rivals(r).map(o=>cardKey(TS.cards(o.cards))).sort().join('|');
       return rh===hk&&rb===bk&&ro===ok
     }catch{return false}
   })
 }
 function playbackTable(h){
   if(!replay||replay.id!==h.id)initReplay(h,true);
   const {frames,index,tick,speed,reveal}=replay;
   const f=frames[index],st=f.st,end=!!f.end,me=meIndex(h.seats);
   const snap=frameSnap(h,f),a=!end&&snap.lines[st][f.n-1];
   const now=end?T('完整牌面'):a?cleanLabel(h,a.seat):st?T('发公共牌'):T('发底牌');
   const step=a?`<b data-move="${a.move}">${a.move}${a.amount!=null?' '+fmt(a.amount):''}</b>`:`<b class="accent">${end?'✓':streets[st]}</b>`;
   const hasOppCards=h.seats.some((s,i)=>i!==me&&s.cards.length);
   const hasSteps=frames.length>1;
   const rsNow=roundState(snap,st),showCards=i=>snap.seats[i].type==='me'||replay?.reveal||end;
   const tableEq=equityFor(snap,st,rsNow.live,showCards);
   return `${tableView(snap,false,{st,seat:a?.seat,end})}
    ${tableEq?.unknownCount?`<small class="hbTableEqNote">${T('当前胜率仅计明牌玩家 · 未含 {0} 位未知底牌',tableEq.unknownCount)}</small>`:''}
    ${hasSteps?`<div class="hbInlinePlay">
     <div class="seg hbTabs">${streets.map((s,i)=>{
       const j=frames.findIndex(x=>x.st===i);
       return btn(s,'hb:jump:'+j,i===st?'on':'',j<0?'disabled':'')
     }).join('')}</div>
     <div class="spread hbNow"><strong>${esc(now)}</strong>${step}<div class="row hbPlayMeta">${hasOppCards&&!end?btn(T(reveal?'隐藏对手牌':'看对手牌'),'hb:reveal','sub accent small'):''}${btn(speed+'×','hb:speed','sub small')}</div></div>
     <div class="row hbSeekRow">
      ${btn('‹','hb:step:-1','sub',`aria-label="${T('上一步')}" title="${T('上一步')}" ${index?'':'disabled'}`)}
      <small>${index+1}/${frames.length}</small><input type="range" aria-label="${T('回放进度')}" id="hbSeek" min="0" max="${frames.length-1}" value="${index}">
      ${btn('›','hb:step:1','sub',`aria-label="${T('下一步')}" title="${T('下一步')}" ${end?'disabled':''}`)}
     </div>
     <div class="hbPlayBar">
      ${btn('‹ '+T('上一动作'),'hb:prevAct','outline',index?'':'disabled')}
      ${btn(tick?'Ⅱ '+T('暂停'):end?'↻ '+T('重播'):'▶ '+T('播放'),'hb:play','primary')}
      ${btn(T('下一动作')+' ›','hb:nextAct','outline',end?'disabled':'')}
     </div>
    </div>`:''}`
 }
 function reviewDraft(h){
   return `<div class="shell notebook hbDraftReview">
    <header class="hbHead">${btn('‹ '+T('返回'),'hb:back','sub')}<h2>${T('核对手牌')}</h2>${btn(T('编辑'),'hb:correct','sub accent')}</header>
    <main>
     <div class="spread hbInfo"><b class="blue">${esc(levelText(h))}</b><small>${T(estimatedHand(h)?'含推算':'已存草稿')}</small></div>
     ${playbackTable(h)}
     ${profileSeat(h)}
     ${topChart(h)}
     ${h.note?`<p class="hbNoteText">${esc(h.note)}</p>`:''}
     ${btn(T('放弃草稿'),'hb:discard','sub neg small')}
    </main>
    <div class="hbBottom"><small id="hbState">${T('已存草稿')}</small>${btn(T('保存手牌'),'hb:save','primary')}</div>
   </div>`
 }
 // Relinking a hand must not count the same all-in in two sessions.
 const runSession=id=>[...db.events,draft()].find(e=>e?.hands?.some(r=>r.sourceHandId===id));
 function detailView(h){
   const linkedEv=sessionBy(h.sessionId);
   const linked=linkedEv||(draft()?.id===h.sessionId?draft():null);
   const counted=runSession(h.id),ext=counted?null:allInExtract(h);
   return `<div class="shell notebook">
    <header class="hbHead">${btn('‹ '+T(origin.startsWith('session:')?'返回牌局':'手牌历史'),'hb:back','sub')}<h2>${T('手牌详情')}</h2>${btn(T('编辑'),'hb:edit','sub accent')}</header>
    <main><div class="spread wrap"><small>${esc(h.at.replace('T',' '))}</small><b class="blue">${esc(levelText(h))}</b></div>
    ${estimatedHand(h)?`<small class="gold">${T('含推算，胜率和输赢仅供参考')}</small>`:''}
    ${topChart(h)}
    <div class="hbDetailSession">
     ${linkedEv?btn(`<span>${T('关联牌局')}</span><b>${esc(sessionCaption(linkedEv))} ›</b>`,'hb:openSession:'+linkedEv.id,'spread sub')+
       btn(T('编辑关联'),'hb:pickSession','sub accent'):
       btn(`<span>${T('关联牌局')}</span><b>${T(linked?'进行中的牌桌':h.sessionId?'原牌局未找到，重新关联':'未关联（独立手牌）')} ›</b>`,'hb:pickSession','spread sub accent')}
    </div>
    ${counted?`<div class="hbRunLinked">✓ ${counted.id===h.sessionId?T('已记入本场跑马'):esc(T('已记入另一场跑马')+' · '+sessionCaption(counted))}</div>`:ext?btn(T('转为本场跑马')+' ›','hb:toRunout','hbConvertBtn full'):''}
    ${playbackTable(h)}
    ${reviewBody(h,true)}
    <div class="hbEnd">${btn(T('沿用阵容再记一手'),'hb:repeat','outline accent full') }${btn(T('删除手牌'),'hb:delete','sub neg full')}</div></main></div>`
 }
 const byTime=(a,b)=>b.at.localeCompare(a.at)||b.id.localeCompare(a.id);
 const ordered=()=>books().slice().sort(byTime);
 // Plain notes share the hand lists. Anything that reads seats or streets uses ordered().
 const withNotes=(keep,keepNote)=>[...books().filter(keep),...FreeNotes.list().filter(keepNote)].sort(byTime);
 function linked(id){
   const list=withNotes(h=>h.seats.some(s=>s.playerId===id),n=>n.players.some(p=>p.id===id));
   return `<div class="hbLinkedBox"><div class="spread"><h3>${T('关联的手牌历史')}${list.length?' · '+list.length:''}</h3>${list.length?btn(T('查看全部')+' ›','hb:linked:'+id,'sub small accent'):''}</div>
    ${list.length?list.slice(0,3).map(h=>FreeNotes.isNote(h)?FreeNotes.card(h):`<details class="hbLinked"><summary>${summary(h)}</summary>${reviewBody(h)}${btn(T('查看详情与回放 ›'),'hb:openFromModal:'+h.id,'sub small accent')}</details>`).join(''):`<small class="dim">${T('暂无关联手牌。在记手牌或编辑手牌时点选对手座位关联这位玩家，就会显示在这里。')}</small>`}</div>`
 }
 function forSession(sessionId,add=false){
   const list=withNotes(h=>h.sessionId===sessionId,n=>n.sessionId===sessionId);
   if(!list.length&&!add)return '';
   return `<div class="hbSessionBox"><div class="spread"><h3>${T('关联手牌')}${list.length?' · '+list.length:''}</h3>${add?entry('outline smallbtn accent'):''}</div>${list.map(h=>FreeNotes.isNote(h)?FreeNotes.card(h):btn(summary(h),'hb:readSession:'+sessionId+':'+h.id,'hbSessionCard')).join('')}</div>`
 }
 function sessionRow(sessionId){
   const raw=withNotes(h=>h.sessionId===sessionId,n=>n.sessionId===sessionId);
   if(!raw.length)return '';
   const hasHeroCards=h=>{if(FreeNotes.isNote(h))return false;const m=meIndex(h.seats);return m>=0&&h.seats[m].cards.length===2};
   const list=raw.slice().sort((a,b)=>Number(hasHeroCards(b))-Number(hasHeroCards(a))||a.at.localeCompare(b.at)||a.id.localeCompare(b.id));
   const entriesFor=h=>{
     if(FreeNotes.isNote(h))return h.players.length?h.players.map(p=>({isMe:false,name:FreeNotes.nameIn(p),dot:FreeNotes.dot(p),cards:[]})):
       [{isMe:false,name:T('自由记录'),dot:'',cards:[]}];
     const me=meIndex(h.seats),named=[],unnamed=[];
     let hero=null;
     if(me>=0&&h.seats[me].cards.length===2)hero={isMe:true,name:T('本人'),dot:'',cards:h.seats[me].cards};
     h.seats.forEach((s,i)=>{
       if(i===me||s.cards.length!==2)return;
       const who=player(s);
       if(who)named.push({isMe:false,name:who,dot:seatDot(s),cards:s.cards});
       else unnamed.push({isMe:false,name:position(h,i)||I18n.seat(i+1),dot:'',cards:s.cards})
     });
     const revealed=[...(hero?[hero]:[]),...named,...unnamed];
     if(revealed.length)return revealed;
     const out=handOutcome(h),fallback=[];
     if(out.heroParticipated)fallback.push({isMe:true,name:T('本人'),dot:'',cards:[]});
     h.seats.forEach((s,i)=>{
       if(i===me||!TS.inPlay(s))return;
       const who=player(s);
       if(who&&(out.voluntary[i]||!out.hasActions))fallback.push({isMe:false,name:who,dot:seatDot(s),cards:[]})
     });
     return fallback
   };
   let items=[],more=false;
   if(list.length===1){
     const all=entriesFor(list[0]);
     items=all.slice(0,2);
     more=all.length>2
   }else{
     items=list.slice(0,2).map(h=>entriesFor(h)[0]).filter(Boolean);
     more=list.length>2
   }
   const pairHtml=cards=>cards.length?`<span class="evPair">${cards.map(c=>`<span class="cardText ${Odds.suitClass(c)}" aria-label="${H.notation(c)}">${Odds.miniFace(c)}</span>`).join('')}</span>`:'';
   const parts=items.map((it,idx)=>{
     const repeatMe=idx>0&&it.isMe&&items[idx-1].isMe&&it.cards.length;
     const sep=idx>0&&!repeatMe?'<span class="hbLedgerSep" aria-hidden="true">·</span>':'';
     const who=repeatMe?'':`<span class="hbLedgerWho${it.isMe?' isMe':''}">${it.dot}<em>${esc(it.name)}</em></span>`;
     return `${sep}<span class="hbLedgerItem">${who}${pairHtml(it.cards)}</span>`
   }).join('');
   return `<div class="hbLedgerRow"><span class="hbCount">${T('手牌')} ×${list.length}</span>${parts}${more?'<span class="hbLedgerMore" aria-hidden="true">…</span>':''}</div>`
 }
 let sessionHome=null;
 function rememberSession(id){
   sessionHome=page==='home'?{top:root.scrollTop,sheetTop:modal.scrollTop,parent:modal.querySelector('.sheetHead')?.plotParent}:null;
   origin='session:'+id;
   modal.close()
 }
 function returnToSession(){
   const sid=origin.slice(8),home=sessionHome;
   origin='library';sessionHome=null;
   if(draft()?.id===sid)return go('table');
   const ev=db.events.find(x=>x.id===sid);
   if(home)go('home',{top:home.top});else go('list');
   if(!ev)return;
   detail(ev);
   if(home){setPlotParent(home.parent);modal.scrollTop=home.sheetTop}
 }
 async function startForSession(ev){
   if(!ev)return;
   if(db.pokerDraft&&!await ask(T('已有手牌草稿'),T('先处理现有草稿，再为本场新记一手？'),T('继续草稿')))return;
   rememberSession(ev.id);
   if(db.pokerDraft)start();else chooseInput(ev)
 }
 function textTerms(seed){
   if(seed.structure||seed.stake!=null||seed.sessionId||seed.kind)return {};
   const id=Venues.venue(seed);
   const k=id===Venues.active()?lastStake():Venues.current(2300,id);
   return k!=null&&(seed.venueId||typeof k==='string')?Venues.terms(k):{}
 }
 function chooseInput(ev=null,repeat=false,profile=null){
   const suffix=repeat?':repeat':ev?':'+ev.id:profile?':profile:'+profile:'';
   const context=repeat?hand:ev||handTable()||Venues.stamp();
   const online=HandText.online()&&!context.venueId&&!textTerms(context).venueId;
   const target=Venues.multi()?' · '+Venues.name(Venues.venue(context)):'';
   const link=repeat&&hand.sessionId?':session:'+hand.sessionId:ev?':session:'+ev.id:profile?':player:'+profile:'';
   sheet(T('记一手')+target,`<div class="addMenu handModes">
    ${addItem('table',T('图形记录'),T('点座位、选牌、记行动'),'hb:visual'+suffix,'fromStart')}
    ${addItem('list',online?esc(HandText.chatTitle()):T('文字记录'),online?T('说说这手牌，记不清的再一起补'):T('本机简写，跳过没参与的座位'),'hb:chat'+suffix,'inProgress')}
    ${addItem('pencil',T('自由记录'),T('纯文字随手写，不限格式，可关联玩家和牌局'),'note:new'+link,'freeform')}
    </div>`)
 }
 function textInput(seed,recovery=null){
   const profile=profileTarget?.handId===seed.id?profileTarget.playerId:recovery?.profile;
   if(profile)profileTarget={handId:seed.id,playerId:profile};
   if(!recovery)Object.assign(seed,textTerms(seed));
   return HandText.open({seed,profile,presets:presetMap(seed),validRecord,diagram,position,unnamed,empty,shortLines,skipped,roundState,potState,legalMoveError,streetStack,levelText,
     keepText:text=>FreeNotes.create({text,at:seed.at,sessionId:seed.sessionId||'',venueId:seed.venueId,playerId:profile}),
     commit(h){
       if(db.pokerDraft||!validRecord(h))throw Error(T('请核对独立手牌记录'));
       if(h.sessionId&&!sessionBy(h.sessionId)&&draft()?.id!==h.sessionId)throw Error(T('未找到原牌局'));
       const ev=sessionBy(h.sessionId);
       change(()=>{
         // The session may have moved while the transcription was running.
         if(ev&&Venues.venue(ev)!==Venues.venue(h))retarget(h,ev);
         db.pokerDraft=h
       });
       start(h,true)
     }},recovery)
 }
 // Turn a plain note into a replay. The note itself stays as written.
 async function fromNote(n){
   if(db.pokerDraft){
     if(await ask(T('已有手牌草稿'),T('先处理现有草稿，再整理这条记录。'),T('继续草稿'))){modal.close();origin='library';start()}
     return
   }
   if(HandText.online()&&HandText.pending())await handle('chat');
   else{
     const seed=fresh(null,sessionBy(n.sessionId));
     seed.at=n.at;
     await textInput(seed)
   }
   if($('htInput')&&!$('htInput').value&&!$('htResult').childElementCount)$('htInput').value=n.body.slice(0,6000)
 }
 const seatKey=s=>s.type==='me'?'me':s.playerId?'id-'+s.playerId:s.name?'nick-'+playerNameKey(s.name):'';
 const handDate=h=>pokerDay(h.at);
 let filters={},pending={},catalog={};
 function options(){
   const players=new Map(),lv=new Set(),pos=new Set();
   for(const h of ordered()){
     if(!Venues.inFilter(h))continue;
     for(const s of h.seats){
       const key=seatKey(s);
       if(key&&key!=='me')players.set(key,player(s)||T('匿名'))
     }
     const level=levelText(h);
     if(level)lv.add(level);
     const p=position(h,meIndex(h.seats));
     if(p)pos.add(p)
   }
   for(const n of FreeNotes.list())if(Venues.inFilter(n))for(const p of n.players)
     players.set(p.id?'id-'+p.id:'nick-'+playerNameKey(p.name),FreeNotes.nameIn(p));
   const pairs=a=>a.map(x=>[x,x]);
   return {
     player:[['me',T('我')],...players],
     date:[['today',T('本日')],['week',T('本周')],['month',T('本月')],['prev',T('上月')],['30',T('30天')]],
     position:pairs([...pos]),
     level:pairs([...lv]),
     street:streets.map((s,i)=>[String(i),s]),
     move:pairs(moves)
   }
 }
 function matching(f){
   const needle=nicknameKey(query),[from,to]=period(f.date||'all');
   const inTime=h=>!from||handDate(h)>=from&&handDate(h)<=to;
   return withNotes(h=>{
     if(!Venues.inFilter(h))return false;
     if(!inTime(h))return false;
     if(f.level&&f.level!==levelText(h))return false;
     if(f.position&&position(h,meIndex(h.seats))!==f.position)return false;
     if(f.player&&!h.seats.some(s=>seatKey(s)===f.player))return false;
     if(f.street!=null&&!hasStreet(h,+f.street))return false;
     if(f.move&&!h.lines.some((rows,st)=>(f.street==null||+f.street===st)&&
        rows.some(a=>a.move===f.move&&(!f.player||seatKey(h.seats[a.seat])===f.player))))return false;
     return !needle||nicknameKey([h.at,h.note,levelText(h),...h.seats.flatMap((s,i)=>[player(s),position(h,i),H.describe(s.cards)]),
       H.describe(h.board),shortLines(h),...h.lines.flat().map(a=>a.move)].join(' ')).includes(needle)
   },n=>inTime(n)&&FreeNotes.matches(n,f)&&(!needle||nicknameKey(FreeNotes.searchText(n)).includes(needle)))
 }
 function tally(){
   const n=matching(pending).length;
   $('hbApply').textContent=T('查看 {0} 手',n)
 }
 function markFilters(){
   for(const el of modal.querySelectorAll('[data-field]')){
     const {field,index}=el.dataset;
     el.setAttribute('aria-pressed',String((pending[field]??'')===(catalog[field][index]?.[0]??'')))
   }
   tally()
 }
 function openFilter(){
   catalog=options();pending={...filters};
   const names={player:T('玩家'),date:T('时间'),position:T('我的位置'),level:T('盲注级别'),street:T('牌局阶段'),move:T('行动')};
   const groups=Object.entries(catalog).map(([key,opts])=>{
     if(!opts.length)return '';
     const item=(text,i)=>btn(esc(text),'hb:filter:'+key+':'+i,'smallbtn',`data-field="${key}" data-index="${i}"`);
     return `<div class="hbFilterGroup"><small>${names[key]}</small>
      ${key==='player'&&opts.length>6?`<input type="search" id="hbFind" placeholder="${T('查找玩家昵称')}">`:''}
      <div class="hbChoices">${item(T('全部'),-1)}${opts.map(([,s],i)=>item(s,i)).join('')}</div></div>`
   }).join('');
   sheet(T('筛选手牌'),`<div class="hbFilterBody">${groups}<small>${T('同时选玩家和行动，只看该玩家做出该行动的手牌。')}</small></div>
     <div class="hbApply row">${btn(T('重置'),'hb:clearFilters','outline')}${btn(T('确定'),'hb:applyFilters','primary','id="hbApply"')}</div>`);
   markFilters()
 }
 function badges(){
   if(!Object.keys(filters).length&&!query)return '';
   const opts=options();
   return `<div class="hbBadges">${Object.keys(filters).map(key=>{
     const text=opts[key].find(([v])=>v===filters[key])?.[1]||filters[key];
     return btn(esc(key==='position'?T('我')+' '+text:text)+' ×','hb:unfilter:'+key,'sub')
   }).join('')}${btn(T('清空筛选'),'hb:unfilter:all','sub')}</div>`
 }
 function handOutcome(h){
   const me=meIndex(h.seats);
   const lastSt=Math.max(0,stages.indexOf(h.board.length),...h.lines.map((r,k)=>r.length?k:0));
   const betInvested=Array(10).fill(0),anteCost=antePaid(h),voluntary=Array(10).fill(false);
   for(const a of h.lines.flat())if(a.move!=='Fold')voluntary[a.seat]=true;
   const hasActions=h.lines.some(r=>r.length>0);
   const anteTot=antesIn(h);
   let total=h.bb==null&&h.sb==null&&anteTot==null?null:blindTotal(h)+(anteTot||0);
   let missing=false,lastRound;
   for(let k=0;k<=lastSt;k++){
     const r=roundState(h,k);
     lastRound=r;
     const opening=h.pots[k]??total;
     const contrib=matched(r.paid,r.closed);
     if(contrib.includes(null))missing=true;
     else contrib.forEach((n,i)=>{betInvested[i]+=n});
     total=null;
     if(opening!=null&&!contrib.includes(null)){
       const delta=contrib.reduce((s,n)=>s+n,0)-r.posted;
       if(opening+delta>=0)total=opening+delta
     }
   }
   const alive=[...(lastRound?.live||[])];
   const heroCards=me>=0?h.seats[me].cards:[];
   const anyOtherRevealed=h.seats.some((s,i)=>i!==me&&s.cards.length>0);
   const heroVoluntary=me>=0&&voluntary[me];
   const heroParticipated=me>=0&&(heroCards.length>0||heroVoluntary||(!hasActions&&!anyOtherRevealed));
   const heroCost=me>=0?betInvested[me]+anteCost[me]:0;
   let heroNet=null,winners=[];
   if(heroParticipated&&total!=null&&!missing&&lastRound){
     if(alive.length===1){
       winners=[alive[0]];
       if((heroVoluntary||heroCards.length===2||winners[0]===me)&&(heroCost>0||winners[0]===me)){
         heroNet=(winners[0]===me?total:0)-heroCost
       }
     }else if(alive.length>=2&&lastRound.closed&&h.board.length===5&&alive.every(i=>h.seats[i].cards.length===2)){
       const scores=new Map(alive.map(i=>[i,TS.rank([...h.seats[i].cards,...h.board])]));
       const levels=[...new Set(betInvested.filter(n=>n>0))].sort((a,b)=>a-b);
       let prev=0,wonMe=0,distributed=0;
       for(const cap of levels){
         const layer=betInvested.reduce((s,n)=>s+Math.max(0,Math.min(n,cap)-prev),0);
         distributed+=layer;
         const elig=alive.filter(i=>betInvested[i]>=cap);
         if(elig.length){
           const best=Math.max(...elig.map(i=>scores.get(i)));
           const win=elig.filter(i=>scores.get(i)===best);
           if(!winners.length)winners=win;
           if(win.includes(me))wonMe+=layer/win.length
         }
         prev=cap
       }
       const extra=total-distributed;
       if(extra){
         const best=Math.max(...alive.map(i=>scores.get(i)));
         const extraWin=alive.filter(i=>scores.get(i)===best);
         if(!winners.length)winners=extraWin;
         if(extraWin.includes(me))wonMe+=extra/extraWin.length
       }
       if((heroVoluntary||heroCards.length===2)&&(heroCost>0||wonMe>0))heroNet=Math.round(wonMe-heroCost)
     }
   }
   const rule=TS.priceRule(h);
   const toNT=chips=>rule&&chips!=null?Math.round(chips*rule.buy/rule.chips):null;
   return {total,heroParticipated,heroCost,heroNet,heroNT:toNT(heroNet),potNT:toNT(total),winners,voluntary,hasActions}
 }
 function historyItem(h,day){
   const time=h.at.slice(11,16),me=meIndex(h.seats);
   const heroCards=me>=0?h.seats[me].cards:[];
   const out=handOutcome(h);
   const oppActive=i=>{
     const s=h.seats[i];
     return i!==me&&TS.inPlay(s)&&(s.cards.length>0||out.voluntary[i]||(!out.hasActions&&!!player(s)))
   };
   const namedOpps=[];
   h.seats.forEach((s,i)=>{
     if(oppActive(i)&&player(s))namedOpps.push({i,name:player(s),dot:seatDot(s)})
   });
   const match=filters.player&&filters.player!=='me'?h.seats.findIndex(s=>seatKey(s)===filters.player):-1;
   if(match>=0&&player(h.seats[match])&&!namedOpps.some(o=>o.i===match)){
     namedOpps.push({i:match,name:player(h.seats[match]),dot:seatDot(h.seats[match])})
   }
   const revealedOpps=[];
   if(match>=0&&h.seats[match].cards.length===2)revealedOpps.push(match);
   h.seats.forEach((s,i)=>{if(i!==me&&s.cards.length===2&&!revealedOpps.includes(i))revealedOpps.push(i)});

   const ntPrefix=I18n.latin?'~NT$':T('约')+' NT$';
   const resultHtml=out.heroNet!=null?
     `<span class="hbOutcome"><b class="${color(out.heroNet)}">${signed(out.heroNet)} ${T('码')}</b>${out.heroNT!=null?`<span class="hbNtTag">${ntPrefix}${signed(out.heroNT)}</span>`:''}</span>`:
     out.total>0?`<span class="hbOutcome"><span class="hbPotChip">${T('底池')} <b>${fmt(out.total)}</b></span>${out.potNT!=null?`<span class="hbNtTag">${ntPrefix}${fmt(out.potNT)}</span>`:''}</span>`:'';

   const boardBlock=h.board.length?`<span class="hbBoardCards">${faces(h.board,h.board.length)}</span>`:'';
   const whoPillFor=i=>{
     if(i===me)return `<span class="hbWhoPill isMe">${T('本人')}</span>`;
     const s=h.seats[i],who=player(s);
     return who?`<span class="hbWhoPill">${seatDot(s)}<em>${esc(who)}</em></span>`:'<span class="hbWhoSpacer"></span>'
   };
   const pairedRows=[
     `<span class="hbLeftCell"><span class="hbTime">${h.at.slice(0,10)!==day?`<small>${T('次日')}</small>`:''}${time}</span></span>`+
      `<div class="hbRightCell"><div class="hbTopRow">${stakeBadge(h)}${estimatedHand(h)?`<small class="gold">${T('含推算')}</small>`:''}${resultHtml}</div></div>`
   ];
   const shownSeats=new Set();
   let extraRivals=revealedOpps;
   if(out.heroParticipated){
     const leadBlock=heroCards.length===2?`<span class="hbHandGroup">${seatPosBadge(h,me)}${faces(heroCards,2)}</span>`:
       me>=0?`<span class="hbHandGroup">${seatPosBadge(h,me)}</span>`:'';
     shownSeats.add(me);
     pairedRows.push(`<span class="hbLeftCell">${whoPillFor(me)}</span><div class="hbRightCell">${leadBlock||boardBlock?`<div class="hbFaces">${leadBlock}${leadBlock&&boardBlock?'<i></i>':''}${boardBlock}</div>`:''}</div>`)
   }else if(revealedOpps.length){
     const first=revealedOpps[0],firstWho=player(h.seats[first]);
     const leadBlock=`<span class="hbHandGroup hbRival">${firstWho?'':seatDot(h.seats[first])}${seatPosBadge(h,first)}${faces(h.seats[first].cards,2)}</span>`;
     shownSeats.add(first);
     extraRivals=revealedOpps.slice(1);
     pairedRows.push(`<span class="hbLeftCell">${whoPillFor(first)}</span><div class="hbRightCell"><div class="hbFaces">${leadBlock}${boardBlock?'<i></i>'+boardBlock:''}</div></div>`)
   }else if(namedOpps.length){
     const first=namedOpps[0].i;
     const leadBlock=`<span class="hbHandGroup">${seatPosBadge(h,first)}</span>`;
     shownSeats.add(first);
     extraRivals=[];
     pairedRows.push(`<span class="hbLeftCell">${whoPillFor(first)}</span><div class="hbRightCell"><div class="hbFaces">${leadBlock}${boardBlock?'<i></i>'+boardBlock:''}</div></div>`)
   }else if(boardBlock){
     pairedRows.push(`<span class="hbLeftCell"><span class="hbWhoSpacer"></span></span><div class="hbRightCell"><div class="hbFaces">${boardBlock}</div></div>`)
   }
   for(const i of extraRivals){
     shownSeats.add(i);
     const who=player(h.seats[i]);
     pairedRows.push(`<span class="hbLeftCell">${whoPillFor(i)}</span><div class="hbRightCell"><div class="hbRivals"><span class="hbRival">${who?'':seatDot(h.seats[i])}${seatPosBadge(h,i)}${faces(h.seats[i].cards,2)}</span></div></div>`)
   }
   for(const o of namedOpps){
     if(shownSeats.has(o.i))continue;
     shownSeats.add(o.i);
     pairedRows.push(`<span class="hbLeftCell">${whoPillFor(o.i)}</span><div class="hbRightCell"><div class="hbRivals"><span class="hbRival">${seatPosBadge(h,o.i)}</span></div></div>`)
   }

   const detail=filters.move?streets.flatMap((_,st)=>filters.street!=null&&st!==+filters.street?[]:
     h.lines[st].filter(a=>a.move===filters.move&&(!filters.player||seatKey(h.seats[a.seat])===filters.player))
      .map(a=>streets[st]+' '+(position(h,a.seat)||title(a.seat))+' '+a.move+(a.amount==null?'':' '+fmt(a.amount)))).join(' · '):'';
   if(detail||h.note){
     pairedRows.push(`<div class="hbFoot">${detail?`<span class="hbExcerpt hbMatch">${esc(detail)}</span>`:''}${h.note?`<span class="hbExcerpt">${esc(h.note)}</span>`:''}</div>`)
   }

   return btn(`<div class="hbGrid">${pairedRows.join('')}</div><span class="hbArrow">›</span>`,'hb:read:'+h.id,'hbRecord')
 }
 // Use the session date, never the date a hand was entered retroactively.
 function sessionAllIns(){
   return (draft()?[...db.events,draft()]:db.events)
     .filter(e=>e.hands?.length&&Venues.inFilter(e))
     .sort((a,b)=>b.start.localeCompare(a.start))
     .flatMap(e=>e.hands.map((h,i)=>({e,i,h})).reverse())
 }
 // Transient filters only. An all-in always belongs to the original session.
 let runStake='',runClass=-1,runVenue='';
 function runGroups(rows){
   const groups=new Map(),scope=Venues.all()?'all':Venues.active();
   if(runVenue!==scope){runVenue=scope;runStake='';runClass=-1}
   for(const row of rows){
     const {e,h}=row,r=TS.priceRule(e);
     const stake=e.kind==='plo'?['plo',e.holeCount,e.buy,e.entry]:[e.kind,Venues.filterKey(e)];
     const k=JSON.stringify([Venues.venue(e),...stake,r?.buy,r?.chips]);
     if(!groups.has(k))groups.set(k,{name:e.kind==='cash'?Venues.summary(e):nameOf(e),rule:r});
     row.group=k;row.cell=-1;
     if(e.kind==='cash'&&!h.omaha&&h.hero){
       try{row.cell=Holdem.classIndex(TS.cards(h.hero))}catch{/* Legacy notes can have incomplete cards. */}
     }
   }
   if(runStake&&!groups.has(runStake)){runStake='';runClass=-1}
   const base=runStake?rows.filter(r=>r.group===runStake):rows;
   const counts=Array(169).fill(0);
   for(const r of base)if(r.cell>=0)counts[r.cell]++;
   if(!counts[runClass])runClass=-1;
   const ranked=Holdem.cells.filter(c=>counts[c.i]).sort((a,b)=>counts[b.i]-counts[a.i]);
   const list=runClass>=0?base.filter(r=>r.cell===runClass):base;
   return {groups,counts,ranked,list,base}
 }
 function runHeat({counts,ranked}){
   const most=counts[ranked[0].i];
   const squares=Holdem.cells.map(({i,pair,suited})=>{
     const n=counts[i],selected=i===runClass;
     const paint=n?'var(--accent)':pair?'var(--purple)':suited?'var(--blue)':'var(--dim)';
     const alpha=n ? .38+.62*Math.sqrt(n/most) : pair ? .37 : suited ? .21 : .14;
     return `<rect x="${i%13+.08}" y="${Math.floor(i/13)+.08}" width=".84" height=".84" rx=".15" fill="${paint}" fill-opacity="${alpha.toFixed(2)}"${selected?' stroke="var(--text)" stroke-width=".18"':''}/>`
   }).join('');
   return btn(`<svg viewBox="0 0 13 13" aria-hidden="true">${squares}</svg><span>NLH · ${ranked.length}/169 ↗</span>`,'hb:matrix','hbHeat',`aria-label="${T('查看起手牌分布')}"`)
 }
 function runMatrix(){
   const {ranked,counts,base}=runGroups(sessionAllIns());
   if(!ranked.length)return;
   const n=sum(counts,v=>v),max=counts[ranked[0].i];
   const grid=Holdem.cells.map(({i,label,pair,suited})=>{
     const count=counts[i],cls=pair?'pair':suited?'suited':'off';
     if(!count)return `<span class="${cls}">${label}</span>`;
     const opacity=(.15+.32*Math.sqrt(count/max)).toFixed(2);
     return btn(`<b>${label}</b><small>${count}</small>`,'hb:class:'+i,'hbSeen',`aria-label="${label} · ${handCount(count)}" aria-pressed="${i===runClass}" style="--heat:${opacity}"`)
   }).join('');
   sheet(T('德州扑克')+' · '+handCount(n),`<div class="hbRunMatrix">
     <div class="spread"><small>${T('数字是手数，点牌型筛选')}</small><b>${ranked.length}/169</b></div>
     <div class="odGrid matrix">${grid}</div>
     <small>${n<base.length?T('仅统计底牌完整的德扑跑马。')+' ':''}${T('每手权益按可争底池加权，再取各手平均。盈平亏按净码计算。')}</small>
     ${btn(T('全部')+' · '+handCount(base.length),'hb:class:-1','outline full')}
    </div>`)
 }
 function runPicker(groups){
   if(groups.size===1)return `<b class="hbOnlyStake">${esc(groups.values().next().value.name)}</b>`;
   const names=new Map();
   for(const {name} of groups.values())names.set(name,(names.get(name)||0)+1);
   const opts=[...groups].map(([key,{name,rule}])=>{
     const rate=names.get(name)>1&&rule?' · '+fmt(rule.buy)+'/'+fmt(rule.chips):'';
     return `<option value="${esc(key)}" ${key===runStake?'selected':''}>${esc(name+rate)}</option>`
   }).join('');
   return `<select id="hbRunStake" aria-label="${T('级别')}"><option value="">${T('全部级别')}</option>${opts}</select>`
 }
 function runSummary(data,title){
   const {groups,ranked,counts,list}=data;
   let wins=0,losses=0,equity=0;
   for(const {h} of list){
     if(h.got>h.cost)wins++;else if(h.got<h.cost)losses++;
     equity+=h.eq
   }
   const mixed=!runStake&&groups.size>1;
   const {seq,actual,ev,unpriced}=runSeries([...list].reverse(),mixed);
   const gap=roundEV(ev-actual),shown=seq.length>1,chart=runPlot(seq,true);
   const hot=ranked.slice(0,3);
   if(runClass>=0&&!hot.some(c=>c.i===runClass))hot[hot.length-1]=Holdem.cells[runClass];
   const chip=(i,txt)=>btn(txt,'hb:class:'+i,'',`aria-pressed="${i===runClass}"`);
   return `<section class="hbRunSummary">
    <div class="spread hbRunHeader"><strong>${title}</strong>${runPicker(groups)}</div>
    <div class="hbRunMetrics">
     ${ranked.length?runHeat(data):`<div class="hbRunWidePlot">${chart}</div>`}
     <div class="hbRunNumbers">
      <div><span>${T('平均权益')}</span><b class="blue">${(100*equity/list.length).toFixed(1)}%</b></div>
      <div><span>${T('盈 / 平 / 亏')}</span><b><span class="pos">${wins}</span> / ${list.length-wins-losses} / <span class="neg">${losses}</span></b></div>
      ${ranked.length?chart:''}
      <div><span class="hbRunActual">${T(mixed?'折算净额':'实际净码')}</span><b>${shown?amt(roundEV(actual)):'—'}</b></div>
      <div><span class="hbRunEV">${T(mixed?'EV 折算':'EV 净码')}</span><b>${shown?amt(roundEV(ev)):'—'}</b></div>
      <div class="hbRunGap"><span>${mixed?'≈ NT$':T('码')}</span><b class="${color(-gap)}">${shown?vsEV(gap):'—'}</b></div>
     </div>
    </div>
    ${unpriced?`<small>${T('有 {0} 手缺少兑换比例，未计入金额。',unpriced)}</small>`:''}
    ${hot.length?`<div class="hbRunHot">${chip(-1,T('全部'))}${hot.map(c=>chip(c.i,c.label+' <small>×'+counts[c.i]+'</small>')).join('')}</div>`:''}
   </section>`
 }
 function refreshRuns(){
   if(!allIns||!$('hbList'))return;
   paging[section()]=emptyPage();
   $('hbList').innerHTML=historyList();root.scrollTop=0
 }
 function runItem({e,i,h},day){
   const time=e.start.slice(11,16),next=day!==e.start.slice(0,10);
   // Early backups can contain just the pot and equity, without hole cards.
   const cards=s=>{
     try{const c=TS.cards(s);return c.length?faces(c,c.length):'—'}catch{return '—'}
   };
   const live=e===draft(),eq=h.pots?.[0]?.equities[0]??h.eq;
   const board=h.board?`<i></i><span class="hbBoardCards">${cards(h.board)}</span>`:'';
   return btn(`<div class="hbRunBody">
     <div class="spread"><span class="hbTime">${next?T('次日')+' ':''}${esc(time)}</span>
      <span class="hbRunSession">${live?T('牌局进行中')+' · ':''}${esc(nameOf(e))}${e.hands.length>1?' · #'+(i+1):''}</span>
      <b class="hbRunPct">${h.pots?T('主池'):T('我')} ${equityPct(eq)}</b></div>
     <div class="hbFaces"><span class="hbHandGroup">${cards(h.hero)}</span>${board}<small>${h.street?esc(T(h.street)):'All-in'} · ${rivals(h).length+1} ${T('人')}</small></div>
    </div><span class="hbArrow">›</span>`,'hb:run:'+e.id+':'+i,'hbRecord hbRun')
 }
 function showRun(id,index){
   const e=draft()?.id===id?draft():db.events.find(e=>e.id===id);
   if(!e||!e.hands?.[index]||!Venues.inFilter(e))return;
   const live=e===draft();
   const link=btn(`<small>${T(live?'牌局进行中':'关联牌局')}</small><b>${esc(sessionCaption(e))} ›</b>`,live?'quick':'entry:'+e.id+':'+index,'spread outline hbRunLink');
   sheet(T('跑马手牌'),link+handRow(e,index))
 }
 function handDayMarkup([day,hands]){
   return `<section class="day" data-day="${day}">
     <div class="dayHead"><div class="spread"><h2>${day.slice(0,4)} / ${shortDay(day)}　${weekday(day)}</h2>
       <small>${handCount(hands.length)}</small></div></div>
     ${hands.map(h=>allIns?runItem(h,day):FreeNotes.isNote(h)?FreeNotes.item(h,day):historyItem(h,day)).join('')}</section>`
 }
 function sliceHandDays(days,target,startIdx=0){
   const items=[];let count=0,idx=startIdx;
   while(idx<days.length&&(count<target||!items.length)){
     items.push(days[idx]);count+=days[idx][1].length;idx++
   }
   return {items,nextIdx:idx,count}
 }
 function maybeLoadMore(){
   if(page!=='players'||!history||!handCache||handCache.renderedDays>=handCache.days.length)return;
   if(root.scrollTop+root.clientHeight<root.scrollHeight-480)return;
   const host=$('hbDays');if(!host)return;
   const batch=sliceHandDays(handCache.days,HAND_BATCH,handCache.renderedDays);
   if(!batch.items.length)return;
   host.insertAdjacentHTML('beforeend',batch.items.map(handDayMarkup).join(''));
   handCache.renderedDays=batch.nextIdx;
   handCache.renderedHands+=batch.count;
   currentPage().shown=Math.max(currentPage().shown,handCache.renderedHands);
   if(handCache.renderedDays>=handCache.days.length)$('hbMore')?.remove()
 }
 function historyList(){
   const runs=allIns?runGroups(sessionAllIns()):null;
   const days=new Map(),list=runs?runs.list:matching(filters);
   for(const h of list){
     const day=allIns?dayOf(h.e):handDate(h);
     if(!days.has(day))days.set(day,[]);
     days.get(day).push(h)
   }
   const allDays=[...days],first=sliceHandDays(allDays,Math.max(HAND_BATCH,currentPage().shown),0);
   handCache={days:allDays,renderedDays:first.nextIdx,renderedHands:first.count};
   const rows=first.items.map(handDayMarkup).join('');
   const title=I18n.en?`${days.size} ${days.size===1?'day':'days'} · ${handCount(list.length)}`:T('{0} 个牌日 · {1} 手',days.size,list.length);
   const stats=allIns&&list.length?runSummary(runs,title):`<small class="hbStats">${title}</small>`;
   return (allIns?'':badges())+(rows?`${stats}<div id="hbDays">${rows}</div>`+
     (first.nextIdx<allDays.length?`<div id="hbMore" class="ledgerMore"><small>${T('继续下滑加载更早手牌…')}</small></div>`:''):
    `<div class="empty">${T(allIns?'还没有跑马。牌局里记录的跑马会显示在这里。':books().length+FreeNotes.list().length?'没有匹配的手牌':'还没有手牌，打完也能直接补记。')}</div>`)
 }
 function playerPage(content){
   if(!history)return content();
   const tabs=seg('hb:section',section(),[['records',T('手牌记录')],['runs',T('跑马手牌')]],'seg hbSections');
   const tools=allIns?'':`<div class="spread hbTools"><small>${T('独立记录，不计盈亏')}</small><div class="row">${btn(T('自由记录'),'note:new','outline smallbtn accent')}${entry('primary smallbtn',true)}</div></div>
       ${FreeNotes.draftRow()}
       ${db.pokerDraft?'':HandText.resumeButton()}
       ${db.pokerDraft?`<div class="hbDraft spread"><small>${T('手牌草稿')} · ${esc(date(db.pokerDraft.at))}</small>${btn(T('放弃草稿'),'hb:discard','sub neg small')}</div>`:''}
       ${books().length+FreeNotes.list().length?`<div class="row hbSearch"><input id="hbSearch" type="search" placeholder="${T('搜索玩家、位置、牌面或笔记')}" value="${esc(query)}">${btn(T('筛选'),'hb:openFilter',Object.keys(filters).length?'hbLaunch smallbtn':'outline smallbtn')}</div>`:''}`;
   return `<div class="hbLibrary">${tabs}${tools}<div id="hbList">${historyList()}</div></div>`
 }
 document.addEventListener('pointerdown',e=>{if(e.target.id==='hbSeek'&&replay)stop()});
 document.addEventListener('pointerup',e=>{if(e.target.id==='hbSeek'&&replay)seek(Number(e.target.value))});
 document.addEventListener('change',e=>{if(e.target.id==='hbSeek'&&replay)seek(Number(e.target.value))});
 function inputEvent(el){
   if(el.id==='hbRunStake'){runStake=el.value;runClass=-1;refreshRuns();return}
   if(el.id==='hbProfileSeat'&&el.value){
     const p=suggestedPlayer(hand),i=Number(el.value);
     if(!p||!isSeat(i))return;
     try{update(h=>{
       const s=h.seats[i];
       if(s.type==='me'||!TS.inPlay(s)||s.name||s.playerId)return;
       h.seats[i]={type:p.type,playerId:p.id,name:p.name,cards:s.cards,stack:s.stack}
     })}catch(e){el.value='';toast(e.message)}
   }
   if(el.id==='hbSeek')stop();
   if(el.id==='hbNote'){
     try{update(h=>h.note=el.value,false)}catch(e){toast(e.message)}
   }
   if(el.id==='hbFind')for(const b of modal.querySelectorAll('[data-field="player"]'))b.hidden=b.dataset.index!=='-1'&&!nicknameKey(b.textContent).includes(nicknameKey(el.value));
   if(el.id==='hbSessionSearch'){
     const needle=el.value.toLowerCase().trim();
     for(const b of modal.querySelectorAll('.hbSessOption'))b.hidden=!!(needle&&!b.textContent.toLowerCase().includes(needle))
   }
   if(el.id==='hbSearch'){query=el.value;paging[section()]=emptyPage();$('hbList').innerHTML=historyList()}
   if(el.id==='hbName')filterNames()
 }
 function filterNames(){
   const raw=$('hbName').value.trim(),key=nicknameKey(raw);
   const box=$('hbNames');
   if(box&&seatEdit){
     const curId=hand.seats[seatEdit.i]?.playerId;
     const html=seatGroups(hand.seats,raw,null,(p,content,attrs,pos)=>{
       const otherSeat=pos!=null&&pos!==seatEdit.i;
       return btn(content,'hb:person:'+p.id,'seatPick',`${attrs} aria-pressed="${nicknameKey(p.name)===key}"${otherSeat?' disabled':''}`)
     },null,false);
     box.innerHTML=html;box.hidden=!html
   }
   const roleBox=$('hbNewRole');
   if(roleBox)roleBox.hidden=!raw||!!personByName(raw)
 }
 function syncLiveSeats(saved){
   const live=draft();
   if(!live||isQuick(live)||hand.positionOnly||saved.sessionId!==live.id)return [];
   const cur=clone(TS.tableAt(live.log));
   if(cur.length!==10)return [];
   const used=new Set(cur.map(s=>s.playerId).filter(Boolean)),added=[];
   for(let i=0;i<10;i++){
     const ls=cur[i],hs=saved.seats[i];
     if(!TS.inPlay(ls)||ls.type==='me'||ls.playerId||ls.name||!hs?.playerId)continue;
     const p=personById(hs.playerId);
     if(!p||used.has(p.id))continue;
     cur[i]={type:p.type,name:p.name,playerId:p.id};
     used.add(p.id);added.push(p.name)
   }
   if(added.length)live.log.push({type:'seat',seats:cur,at:Date.now(),title:'手牌同步入座 · '+added.join('、')});
   return added
 }
 function save(returnTo=null){
   stop();
   if(setupStep){render();root.scrollTo(0,0);return toast(setupPrompt())}
   if(hand.button==null){tool='btn';actor=null;render();root.scrollTo(0,0);return toast(T('点座位放 BTN'))}
   if(hand.pendingHero||meIndex(hand.seats)<0){tool='me';actor=null;render();root.scrollTo(0,0);return toast(T('点你坐的位置'))}
   if(!hand.board.length&&!hand.seats.some(s=>s.cards.length)&&!hand.lines.some(a=>a.length)&&!hand.note.trim())throw Error(T('先选牌、记行动或写一条笔记'));
   const existed=!!handBy(hand.id);
   const saved=clone(hand);delete saved.pendingCount;delete saved.pendingSeats;delete saved.pendingHero;delete saved.positionOnly;
   if(!validRecord(saved,false))throw Error(T('请核对独立手牌记录'));
   let synced=[];
   change(()=>{
     if(saved.seats.some(s=>s.name&&!s.playerId&&s.type!=='me'))syncOrphanHandPlayers({players:db.players,pokerHands:[saved]});
     const list=db.pokerHands??=[],index=list.findIndex(x=>x.id===hand.id);
     if(index<0)list.push(saved);else list[index]=saved;
     if(!existed)synced=syncLiveSeats(saved);
     delete db.pokerDraft
   });
   const msg=synced.length?T('手牌已保存 · 已同步 {0} 到牌桌',synced.join('、')):T('手牌已保存');
   Usage.finish('editor');clearList();
   if(returnTo==='library'){library();toast(msg);return}
   if(existed){show(saved);toast(msg);return}
   if(origin.startsWith('session:')){returnToSession();toast(msg);return}
   if(origin==='table'&&draft()){origin='library';go('table');toast(msg);return}
   library();toast(msg)
 }
 async function handle(k,v,w){
   const i=Number(v);
   switch(k){
    case 'diagram':{
      stop();
      if(screen==='detail'||screen==='review')render();
      sheet(T('行动线图'),`<div id="hbImage"></div><div class="row">${hand.bb?btn('BB','hb:units','outline','id="hbUnits"'):''}${btn(T('保存图片'),'hb:png','primary full')}</div>`);
      $('hbImage').append(diagram(hand));
      break
    }
    case 'units':{
      const bb=$('hbUnits').textContent==='BB';
      $('hbImage').replaceChildren(diagram(hand,false,false,bb));$('hbUnits').textContent=bb?T('码'):'BB';
      break
    }
    case 'png':return saveDiagram();
    case 'toggleText':{
       const el=$('hbText');el.hidden=!el.hidden;
       const toggle=document.querySelector('[data-do="hb:toggleText"]');
       toggle.setAttribute('aria-expanded',String(!el.hidden));toggle.textContent=T('行动简写')+(el.hidden?' ⌄':' ⌃');break
     }
     case 'copy':stop();if(screen==='detail')render();await copyText();break;
    case 'steps':replay.steps=!replay.steps;render();break;
    case 'correct':stop();replay=null;enter('editor');break;
    case 'replay':beginReplay();break;
    case 'play':if(replay.tick){stop();render()}else play();break;
    case 'speed':replay.speed=replay.speed===1?2:replay.speed===2?0.5:1;if(replay.tick)play();else render();break;
    case 'reveal':replay.reveal=!replay.reveal;render();break;
    case 'step':seek(replay.index+i);break;
    case 'jump':seek(i);break;
    case 'prevAct':case 'nextAct':seek(actionIndex(k==='prevAct'?-1:1));break;
    case 'openFromModal':{
     if(!editorDirty)personReturn=null; // A saved profile opened from a session must not lead back there.
     await closeSheet();if(modal.open)return;
     origin='library';const h=handBy(v);if(h)show(h);break
    }
    case 'readSession':{
     rememberSession(v);const h=handBy(w);if(h)show(h);break
    }
    case 'forSession':await startForSession(db.events.find(x=>x.id===v));break;
    case 'profile':
     if(!editorDirty)personReturn=null;
     await closeSheet();if(modal.open)break;
     origin='library';
     if(db.pokerDraft)start();else chooseInput(null,false,v);
     break;
    case 'start':
     origin=page==='players'?'library':'table';currentPage().top=page==='players'?root.scrollTop:0;
     if(db.pokerDraft)start();else chooseInput();break;
    case 'resumeText':case 'visual':case 'chat':{
     if(k!=='visual'&&HandText.online()){
       const recovery=HandText.pending();
       if(recovery){
         const resume=k==='resumeText'?'continue':await askChoice(T('文字对话'),T('上次的手牌尚未处理完。'),[
           {id:'continue',label:T('继续上次的文字记牌'),cls:'primary full'},
           {id:'discard',label:T('放弃上次并新建'),cls:'outline full neg'},
           {id:'cancel',label:T('取消')}]);
         if(resume==='continue'){
           if(k==='resumeText')origin='library';
           await textInput(recovery.seed,recovery);break
         }
         if(resume!=='discard')break;
         HandText.forget(recovery.task)
       }
       if(k==='resumeText'){render();break}
     }
     const repeat=v==='repeat',profile=v==='profile'&&w,ev=repeat||profile?null:sessionBy(v);
     if(v&&!repeat&&!ev&&!profile)throw Error(T('未找到原牌局'));
     const seed=repeat?fresh(hand):fresh(null,ev);
     if(profile)profileTarget={handId:seed.id,playerId:profile};
     if(repeat&&hand.sessionId&&draft()?.id===hand.sessionId)seed.sessionId=hand.sessionId;
     if(k==='visual')start(seed);else await textInput(seed);
     break
    }
    case 'library':
     if(screen==='editor'&&hasUnsavedEdit()){
       const choice=await askChoice(T('修改尚未保存'),T('这手牌的修改还未写入详情，要保存还是放弃？'),[
         {id:'save',label:T('保存并离开'),cls:'primary full'},
         {id:'discard',label:T('放弃修改'),cls:'danger full'},
         {id:'stay',label:T('继续编辑'),cls:'outline full'}
       ]);
       if(choice==='save'){save('library');break}
       if(choice!=='discard')break;
       change(()=>delete db.pokerDraft);
       Usage.finish('editor','left');
       library();toast(T('已放弃修改'));break
     }
     if(screen==='editor'&&handBy(hand.id)&&db.pokerDraft?.id===hand.id)change(()=>delete db.pokerDraft);
     library();break;
    case 'back':await back();break;
    case 'section':{
      if(page==='players'&&history&&section()===v)break;
      filterExpanded=false;
      go('players',{history:true,handSection:v});break
    }
    case 'matrix':runMatrix();break;
    case 'class':
      if(modal.open)modal.close();
      runClass=runClass===i?-1:i;refreshRuns();break;
    case 'run':showRun(v,Number(w));break;
    case 'read':currentPage().top=root.scrollTop;show(handBy(v));break;
    case 'linked':
     if(!editorDirty)personReturn=null;
     await closeSheet();if(modal.open)return;
     clearList();filters={player:'id-'+v};library();break;
    case 'openFilter':openFilter();break;
    case 'filter':{
      const picked=catalog[v][w]?.[0];
      if(!picked||pending[v]===picked)delete pending[v];else pending[v]=picked;
      markFilters();break
    }
    case 'clearFilters':
      pending={};if($('hbFind')){$('hbFind').value='';inputEvent($('hbFind'))}
      markFilters();break;
    case 'applyFilters':
      filters=pending;paging[section()]=emptyPage();modal.close();render();break;
    case 'unfilter':
      if(v==='all')clearList();else{delete filters[v];paging[section()]=emptyPage()}render();break;
    case 'more':currentPage().shown+=HAND_BATCH;maybeLoadMore();break;
    case 'edit':case 'repeat':
     if(db.pokerDraft&&(k==='repeat'||db.pokerDraft.id!==hand.id)){
       if(await ask(T('已有手牌草稿'),T('先处理现有草稿，再编辑其他手牌。'),T('继续草稿'))){origin='library';start()}
       break
     }
     if(!origin.startsWith('session:'))origin='library';
     if(k==='repeat'){chooseInput(null,true);break}
     start(db.pokerDraft||hand);
     break;
    case 'discard':{
     const savedHand=page!=='players'&&hand?handBy(hand.id):null;
     if(savedHand){
       if(hasUnsavedEdit()&&!await ask(T('放弃修改？'),T('已保存的手牌不会改变。'),T('放弃修改'),true))return;
       if(db.pokerDraft?.id===savedHand.id)change(()=>delete db.pokerDraft);
       Usage.finish('editor','left');
       show(savedHand);toast(T('已放弃修改'));break
     }
     if(db.pokerDraft&&!await ask(T('放弃手牌草稿？'),T('已保存的手牌和牌局不会改变。'),T('放弃草稿'),true))return;
     change(()=>delete db.pokerDraft);
     if(page==='players')render();else await back();
     break
    }
    case 'delete':
     if(await ask(T('删除手牌？'),T('整手牌及其行动线会一并删除。'),T('删除手牌'),true)){
       change(()=>{db.pokerHands=books().filter(h=>h.id!==hand.id);if(db.pokerDraft?.id===hand.id)delete db.pokerDraft});
       library()
     }
     break;
    case 'save':save();break;
    case 'stakes':priorTerms=null;selectedStake=hand.stake;setupStep='stake';render();root.scrollTo(0,0);break;
    case 'stake':
     if(!Venues.choices(Venues.venue(hand)).some(([k])=>k===Venues.token(v)))break;
     if(v.startsWith('t-')){
       if(hand.structure?.id!==v){
         if(hand.bb!=null)priorTerms??={stake:hand.stake,...termsOf(hand)};
         update(h=>Object.assign(h,Venues.terms(v)),false)
       }
       selectedStake=hand.stake;setupStep='blinds';render();root.scrollTo(0,0);break
     }
     if(!presets[i])break;
     if(hand.venueId===Venues.builtin)update(h=>{delete h.structure;delete h.venueId;h.stake=i},false);
     else if(hand.bb==null&&hand.sb==null&&hand.level==null&&!handBy(hand.id))update(h=>h.stake=i,false);
     selectedStake=i;setupStep='blinds';render();root.scrollTo(0,0);break;
    case 'skipLevel':
     if(priorTerms){const old=priorTerms;priorTerms=null;update(h=>{delete h.structure;delete h.venueId;Object.assign(h,old)},false)}
     setupStep=nextSetup(hand);selectedStake=hand.stake;tool=tableTool();render();root.scrollTo(0,0);break;
    case 'recount':
     update(h=>{h.seats=Array.from({length:10},empty);h.pendingCount=true;delete h.pendingSeats;h.button=null;h.pendingHero=true},false);
     setupStep='count';actor=null;tool=tableTool();render();root.scrollTo(0,0);break;
    case 'level':{
     commitLevel(selectedStake,i+1,...presetMap(hand)[selectedStake][i]);
     break
    }
    case 'levelEdit':openLevel();break;
    case 'levelDone':applyLevel();break;
    case 'tool':tool=v==='action'?tableTool():v;actor=null;render();root.scrollTo(0,0);break;
    case 'count':sheet(T('在桌人数'),countsRow(hand));break;
    case 'resize':{
     const initial=setupStep==='count',ordered=inOrder(hand);
     resize(i);actor=null;
     if(modal.open)modal.close();
     render();if(initial)root.scrollTo(0,0);else warnOrder(ordered);break
    }
    case 'seat':if(setupStep&&setupStep!=='seats'){root.scrollTo(0,0);toast(setupPrompt());break}await changeSeat(i);break;
    case 'editSeatFromMove':openSeat(Number($('hbWho').value));break;
    case 'act':
     tool=tableTool();selectActor(i);
     root.querySelector('.hbActions')?.scrollIntoView({block:'nearest'});break;
    case 'stack':openSeat(i);break;
    case 'pool':pickPlayer(i);break;
    case 'actorEdit':openSeat(actor);break;
    case 'person':$('hbName').value=personById(v)?.name||'';filterNames();break;
    case 'editProfile':{
     const p=personById(v);
     if(p){
       if(seatEdit){
         let pendingStack=hand.seats[seatEdit.i]?.stack??null;
         try{if($('hbStack'))pendingStack=num('hbStack')}catch{}
         const pendingCards=seatEdit.cards;
         if(pendingStack!==hand.seats[seatEdit.i].stack||JSON.stringify(pendingCards)!==JSON.stringify(hand.seats[seatEdit.i].cards)){
           update(h=>{h.seats[seatEdit.i].stack=pendingStack;h.seats[seatEdit.i].cards=pendingCards},false)
         }
       }
       editPerson(p)
     }
     break
    }
    case 'seatDone':doneSeat();break;
    case 'seatBTN':doneSeat(true);break;
    case 'vacate':await toggleSeat(seatEdit.i);modal.close();break;
    case 'hero':case 'board':case 'seatCards':case 'hole':pick(k,i);break;
    case 'next':settleStreet();advanceBoard(Math.min(3,street+1));break;
    case 'street':actor=null;street=i;tool=tableTool();render();break;
    case 'chip':{
     const el=$('hbAmount');
     el.value=i?(num('hbAmount')||0)+i:'';
     break
    }
    case 'move':await chooseMove(v);break;
    case 'editMove':moveSheet(i,Number(w),hand.lines[i][Number(w)]);break;
    case 'moveDone':await doneMove(i,w);break;
    case 'removeMove':await removeMove();break;
    case 'undo':await undoMove();break;
    case 'top':root.scrollTo(0,0);break;
    case 'scroll':$('hbLog').scrollIntoView({block:'start'});break;
    case 'pot':openPot(v==null?street:i);break;
    case 'potDone':update(h=>h.pots[i]=num('hbPotValue'));modal.close();break;
    case 'date':pickTime(T('记录时间'),hand.at,value=>update(h=>h.at=value));break;
    case 'pickSession':stop();if(screen==='detail')render();openSessionPicker();break;
    case 'setSession':setSession(v);break;
    case 'openSession':{
     const ev=sessionBy(v);
     if(ev){stop();render();detail(ev)}
     break
    }
    case 'toRunout':{
     const ext=allInExtract(hand);
     if(!ext)break;
     if(runSession(hand.id)){toast(T('已记入本场跑马'));break}
      if(estimatedHand(hand)){
        if(!await ask(T('含推算'),T('花色或码量可能是推算值，会影响跑马 EV。请先核对牌面、投入和实际收回的码量。'),T('继续核对')))break;
        ext.got=null
      }
     if(similarLegacyRunout(ext.ev,ext)&&!await ask(T('发现相同牌面'),T('本场已有相同底牌和公共牌的跑马。仅在确认是另一手时继续。'),T('是另一手')))break;
     handSheet(ext.isLive?null:ext.ev,null,ext);
     break
    }
   }
 }
 function entry(cls,history=false){
   return btn(T(db.pokerDraft?(history?'继续草稿':'继续手牌草稿'):(history?'＋ 记一手':'＋ 记手牌')),'hb:start',cls)
 }
 return {entry,sessionMid,sessionCaption,fromNote,follow,chipGroups,previewFrame,playerPage,linked,forSession,sessionRow,startForSession,pickPlayer,syncPlayer,maybeLoadMore,rememberScroll:t=>{currentPage().top=t},scrollTop:()=>currentPage().top,section,inputEvent,handle,back,validate,merge,incoming,counts,reset,showPlayers,setTab,isHistory:()=>history,
   screen:()=>screen,view:()=>screen==='editor'?editor(hand):screen==='replay'?replayView(hand):screen==='review'?reviewDraft(hand):detailView(hand)}
})();
