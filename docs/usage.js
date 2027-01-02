'use strict';
// Only fixed UI tokens and aggregate counters cross the storage boundary.
// Never serialize events, field values, user-provided labels, action arguments or coordinates.
const Usage=(()=>{
 const key='live-poker-ledger.usage.v1',span=14*86400000,idle=30000;
 const pages={home:'总览',list:'明细',stats:'分析',table:'开桌准备',live:'现场牌桌',players:'玩家库',
   history:'手牌历史',editor:'记手牌',detail:'手牌详情',replay:'回放',new:'补记牌局',edit:'编辑牌局',settle:'现场结算',
   sessions:'场次页',hall:'场次详情',clubCheck:'核对协会记录',freeNote:'自由记录',venue:'场地与级别',
   odds:'算牌',profile:'玩家档案',entry:'牌局详情',equity:'记跑马',cards:'选牌',picker:'选择面板',settings:'设置',
   decision:'确认弹窗',money:'其他收支',tournament:'锦标赛',sheet:'其他弹窗'};
 // [display name, control selector, actions counted as intentional uses]
 const features={
   new:['补记牌局','separate','separate'],quick:['正在进行的一场','quick','quickStart'],grade:['本场发挥','grade','grade'],adjust:['实领微调','adjust','adjust'],
   confirm:['确认实领','cashAction confirmCash','confirmCash cashAction'],rebuy:['重购','rebuy livebuy','rebuy livebuy'],
   extra:['费用、手数与备注','.quickExtras>summary','expandExtra'],live:['现场开桌','start','start'],
   bb:['BB 计圈','bb','bb'],seats:['安排座位','seat arrange','seat arrange'],odds:['算牌','odds','odds'],
   range:['范围选牌','[data-od="range"],[data-od="addRange"]','od.range od.addRange od.cell'],
   ev:['记跑马','runFor hand','runFor hand'],evList:['逐手 EV','.evHelp>summary','expandEV'],
   evEdit:['编辑跑马','editHand','editHand'],sidePot:['＋ 边池','sideAdd','sideAdd'],duration:['修改时长','duration','duration'],
   chipNotes:['各家码量','[data-chip="stack"]','stackField'],dead:['Pot 死钱','[data-chip="dead"]','deadField'],split:['自动分池','poolMode','poolMode'],
   hand:['记手牌','hb:start hb:forSession hb:profile hb:repeat','hb.start hb.edit hb.repeat hb.forSession hb.profile'],moves:['记录行动','hb:move','hb.move'],
   graphical:['图形记录','hb:visual','hb.visual'],textHand:['文字对话','hb:chat','hb.chat'],
   history:['手牌历史','nav:hands nav:book','nav.hands nav.book hb.section'],replay:['回放','hb:replay','hb.replay'],
   players:['玩家档案','person personEdit hb:pool newRival','person personEdit hb.pool newRival'],tag:['玩家标签','tag','tag'],
   filter:['筛选','filterMore hb:openFilter','filterMore hb.openFilter'],stats:['分析','nav:stats','nav.stats'],
   trend:['查看走势','#plot','chart curve axis evToggle costToggle'],month:['月度对比','monthly','monthly monthPage'],
   sessions:['场次页','nav:sessions','nav.sessions'],hall:['场次详情','club:hall club:mine','club.hall club.mine'],
   booking:['预约与取消','club:book club:unbook','club.book club.unbook'],clubCheck:['核对协会记录','club:review','club.review'],
   freeNote:['自由记录','note:new note:read','note.new note.read note.edit'],venue:['场地与级别','venues pickVenue','venues pickVenue'],
   restore:['恢复点','vault:restore','vault.restore'],export:['导出完整备份','export','export']
 };
 const blocks={headline:'.headline',trend:'.trends',ev:'.evHelp[open]',stake:'.stakes',monthly:'.monthly',outcomes:'.outcomes',
   details:'.sessionHead',showdown:'.showdown',grade:'.gradePicker',pay:'.cashFields',quote:'#quote',extra:'.quickExtras[open]',
   tracking:'.tracking',save:'.saveDock',hallRows:'.hallRow',hallNames:'.hallGrid',table:'.hbTable',actions:'#hbLog',handHistory:'.hbLibrary',player:'#playerEditor'};
 const operationSet=s=>new Set(s.split(/\s+/));
 const commands=operationSet(`flow plotDay resetScope odds auxClose pick unpick clearCards applyPick link plusRival minusRival close guide settings language
   restore import export players personType person tag addMemo removeMemo personEdit personSave personDelete runFor summary monthly filterMore monthPage
   scope range applyDates curve axis group how more all entry confirmCash outlier edit delete mttForm mttSave ploForm ploMode money saveMoney new separate stake shift
   now pace grade tracking cashAction zero rebuy discount unbuy save cancel timing elapsed lateEdit lateSave post count tool arrange start seat manage
   opening nextDeal openBtn roll set setRole player swap swapWith planned planSave bb fix lapSave undo livebuy third saveBuy opponent hand equity dropHand
   settle discard adjust theme updateWeb downloadJSON clockEdit duration useMinutes editHand sideAdd sideRemove sideSeat lockPot poolMode waiveFee halfFee
   liveFee newRival editSeated roleAdd tagAdd tagReset sessPerson sessSeat addMoney quick quickStake timeLeft stepLeft clearLeft quickStart reconcile
   addBlind removeBlind catalogRemove catalogRestore chooseVenue copyTier tierEdit tierSave pickVenue pickedVenue venue venues venueNew venueRename venueSave
   onTime filterTag previous previousDelete upgradeBackup upgradeDelete`);
 // Only the second word is kept: which button it was, never which session, note or player.
 const groups={club:operationSet('open tab review hall mine more again retry table span link book unbook seen forget own begin old all use keep skip new pick form time'),
   note:operationSet('new resume read edit copy save link unlink fresh person session parse drop'),vault:operationSet('later offsite restore')};
 const hbOps=operationSet(`copy replay play speed reveal step jump nextAct start profile visual chat library back read linked openFilter filter clearFilters applyFilters unfilter
   more edit repeat discard delete save stakes stake skipLevel level levelEdit levelDone tool count recount resize seat act stack pool actorEdit person
   editProfile editSeatFromMove seatDone seatBTN vacate hero board seatCards hole next street chip move editMove moveDone removeMove undo top scroll
   pot potDone date timeDone tab forSession openFromModal openSession pickSession readSession setSession toRunout
   class correct diagram matrix png prevAct resumeText run section steps toggleText units`);
 const oddsOps=operationSet('choose close apply options game mode samples run reset slot focus remove add addRange empty clear card exact range full cell share');
 const inputs=operationSet('chips cash ploBuy startChips actualCash entry misc start end tableStart note hph pot cost got handnote personSearch personName tags traits nickname rivalSearch hbDate hbName hbStack hbPotValue poolQuery firstDay lastDay value when memo livefee plan lap seatedAt tGame');
 const nextToken=operationSet('nav.home nav.list nav.table nav.hands nav.players nav.stats nav.sessions nav.book summary.main summary.funds summary.sessions curve.net curve.hour curve.gross axis.idx axis.day range.all range.today range.week range.month range.7 range.30 range.custom');
 const selectors=Object.fromEntries(Object.entries(features).map(([k,[,s]])=>[k,/^[.#\[]/.test(s)?s:s.split(' ').map(a=>'[data-do="'+a+'"],[data-do^="'+a+':"]').join(',')]));
 let data=null,fault=false,active=true,last=0,seenAt=0,screen='',previous='',lastTap=0,lastField='',timer,flushTimer,dirty=false;
 let shown=new Set(),flows={},gesture=null,scrollState=null,areas=[],lastSaved=null;
 const stamp=t=>new Date(t+28800000).toISOString().slice(0,19)+'+08:00';
 const inc=(map,k,n=1)=>{map[k]=(map[k]||0)+n;dirty=true};
 const day=t=>data.days[TS.clock(t).slice(0,10)]??={screens:{},actions:{},visible:{},uses:{},paths:{},steps:{},blocksMs:{},inputs:{},tasks:{},signals:{}};
 const view=(d,s=screen)=>d.screens[s]??={visits:0,activeMs:0,taps:0};
 const task=(d,k)=>d.tasks[k]??={started:0,completed:0,left:0,drafted:0,seconds:{},taps:{}};
 function store(){
   if(!dirty||fault)return !fault;
   try{
     const value=data?JSON.stringify(data):'';
     if(native){if(!native.saveUsage(value))throw Error()}
     else if(value)localStorage.setItem(key,value);else localStorage.removeItem(key);
     dirty=false;return true
   }catch{fault=true;return false}
 }
 function flushSoon(){
   if(!flushTimer)flushTimer=setTimeout(()=>{flushTimer=null;store()},2800)
 }
 function resetMemory(){
   screen=previous=lastField='';areas=[];shown.clear();flows={};gesture=scrollState=lastSaved=null;
   last=lastTap=seenAt=0
 }
 function running(t=Date.now()){
   if(!data||data.mode!=='running'||fault)return false;
   if(t>=Date.parse(data.end)){
     data.mode='ended';dirty=true;store();resetMemory();clearInterval(timer);return false
   }
   return active&&!document.hidden
 }
 function scene(){
   if(modal.open&&$('usagePanel'))return '';
   if(decision.open)return 'decision';
   if(aux.open)return aux.querySelector('.deck')?'cards':'picker';
   if($('odds').open)return 'odds';
   if(modal.open){
     if($('runCards'))return 'equity';
     if($('playerEditor'))return 'profile';
     if($('fileStatus'))return 'settings';
     if($('tGame'))return 'tournament';
     if($('value'))return 'money';
     if(modal.querySelector('.hallSheet'))return 'hall';
     if(modal.querySelector('.clubItem'))return 'clubCheck';
     if($('freeNote')||$('freeView'))return 'freeNote';
     if(modal.querySelector('.vBody'))return 'venue';
     if(modal.querySelector('.sessionHead,[data-do^="delete:"]'))return 'entry';
     return 'sheet'
   }
   if(page==='form')return mode==='live'?'settle':mode==='edit'?'edit':'new';
   if(page==='table'&&draft())return 'live';
   if(page==='notebook')return HandBook.screen();
   if(page==='players'&&root.querySelector('.hbLibrary'))return 'history';
   return Object.hasOwn(pages,page)?page:''
 }
 function layer(){
   return [decision,aux,$('odds'),modal].find(e=>e.open)||root
 }
 function visible(el,clip){
   if(!el)return false;
   const r=el.getBoundingClientRect();
   return r.width>0&&r.height>0&&r.right>clip.left&&r.left<clip.right&&
     Math.min(clip.bottom,r.bottom)-Math.max(clip.top,r.top)>=Math.min(50,r.height*.55)
 }
 function scan(d){
   const host=layer(),clip=host.getBoundingClientRect(),nav=host===root&&root.querySelector('nav');
   for(const [k,selector] of Object.entries(selectors)){
     if(shown.has(k))continue;
     const e=host.querySelector(selector);
     if(e&&!e.disabled&&visible(e,clip)&&(nav===false||!nav||nav.contains(e)||e.getBoundingClientRect().top<nav.getBoundingClientRect().top)){
       shown.add(k);inc(d.visible,k)
     }
   }
   areas=Object.keys(blocks).filter(k=>visible(host.querySelector(blocks[k]),clip))
 }
 function tick(t,inspect=false){
   if(!running(t))return;
   const dt=Math.max(0,Math.min(t,seenAt+idle)-last);
   if(dt&&screen){
     const d=day(last);inc(view(d),'activeMs',dt);
     for(const k of areas)inc(d.blocksMs,k,dt);
     for(const f of Object.values(flows))f.ms+=dt
   }
   last=t;
   const next=scene();
   if(screen!==next){
     const from=screen;screen=next;shown.clear();areas=[];scrollState=null;lastField='';
     if(next){
       const d=day(t);inc(view(d),'visits');
       if(from)inc(d.paths,from+' > '+next);
       inspect=true
     }else previous='';
   }
   if(screen&&inspect&&t-seenAt<idle)scan(day(t));
   if(dirty)flushSoon()
 }
 function wake(){
   const t=Date.now();
   if(!running(t))return;
   if(t-seenAt>idle){previous='';shown.clear();areas=[]}
   tick(t);seenAt=t;
   return screen?day(t):null
 }
 function actionKey(el){
   if(el.closest('#plot'))return 'chart';
   if(el.matches('[data-chip="stack"]'))return 'stackField';
   if(el.matches('[data-chip="dead"]'))return 'deadField';
   if(el.closest('.quickExtras>summary'))return 'expandExtra';
   if(el.closest('.evHelp>summary'))return 'expandEV';
   if(el.closest('summary'))return 'expand';
   const b=el.closest('[data-do],[data-od]');
   if(!b){
     if(['accept','decline','evToggle','costToggle'].includes(el.id))return el.id;
     return el.closest('input,select,textarea,label')?'field':el.closest('button')?'button':'background'
   }
   const [op,v]=String(b.dataset.do||b.dataset.od||'').split(':');
   if(b.hasAttribute('data-od'))return oddsOps.has(op)?'od.'+op:'od.other';
   if(op==='hb')return hbOps.has(v)?'hb.'+v:'hb.other';
   if(op==='ht')return 'handText';
   // The first tap only arms this button. What counts is the one that sends.
   if(op==='club'&&(v==='book'||v==='unbook')&&!b.querySelector('.sure')&&!b.matches('.sure'))return 'club.arm';
   if(Object.hasOwn(groups,op))return op+'.'+(groups[op].has(v)?v:'other');
   if(op==='adjust'&&v==='sessionMinutes')return 'adjustDuration';
   if(nextToken.has(op+'.'+v))return op+'.'+v;
   return commands.has(op)?op:'other'
 }
 function note(k){
   const d=wake();if(d)inc(d.signals,k)
 }
 function click(ev){
   if(ev.target.closest('[data-do^="usage:"]'))return;
   const d=wake();if(!d)return;
   const k=actionKey(ev.target);
   inc(view(d),'taps');inc(d.actions,k);
   if(k==='background')inc(view(d),'backgroundTaps');
   for(const f of Object.values(flows))f.taps++;
   const featureKey=/^(curve|axis)\./.test(k)?k.split('.')[0]:k;
   for(const [id,[,,ops]] of Object.entries(features))if(ops.split(' ').includes(featureKey)){
     inc(d.uses,id);if(!shown.has(id)){shown.add(id);inc(d.visible,id)}
   }
   if(previous&&seenAt-lastTap<=idle){
     const pair=previous+' > '+k;
     if(d.steps[pair]||Object.keys(d.steps).length<300)inc(d.steps,pair);else inc(d.steps,'other');
     if(previous===k&&seenAt-lastTap<550&&!['adjust','adjustDuration','grade','shift','od.card','od.cell','od.choose','hb.chip','hb.step','hb.seat','field','background'].includes(k))
       inc(d.signals,'repeat.'+k)
   }
   previous=k;lastTap=seenAt;lastField='';
   setTimeout(()=>tick(Date.now(),true),0)
 }
 function input(ev){
   if(!ev.isTrusted)return;
   const d=wake();if(!d)return;
   const id=ev.target.id,k=inputs.has(id)?id:/^r\d+$/.test(id)?'rebuyFee':/^side\d+$/.test(id)?'sideAmount':
     /^stack\d+$/.test(id)?'stack':/^invested\d+$/.test(id)?'invested':id==='dead'||id==='sessionMinutes'?id:'other';
   if(lastField!==k){inc(d.inputs,k);lastField=k}
 }
 function pointerStart(e){
   const d=wake();if(!d)return;
   const point=e.touches?.[0]||e;
   gesture={x:point.clientX,y:point.clientY,t:seenAt,page:screen,chart:!!e.target.closest('#plot')};
 }
 function pointerEnd(e){
   const g=gesture;gesture=null;
   if(!g)return;
   const d=wake();if(!d)return;
   const p=e.changedTouches?.[0]||e,x=p.clientX-g.x,y=p.clientY-g.y;
   const v=view(d,g.page);
   if(Math.max(Math.abs(x),Math.abs(y))>=24){
     inc(v,Math.abs(x)>Math.abs(y)?x>0?'swipeRight':'swipeLeft':y>0?'swipeDown':'swipeUp');
     if(g.chart){inc(d.uses,'trend');inc(d.signals,'chartDrag')}
   }else if(seenAt-g.t>=420)inc(v,'holds')
 }
 function scroll(e){
   if(!e.target?.clientHeight)return;
   const d=wake();if(!d)return;
   const el=e.target,v=view(d),y=el.scrollTop,size=el.clientHeight;
   if(!scrollState||el!==scrollState.el)scrollState={el,y:0,t:0,dir:0};
   const s=scrollState,dir=Math.sign(y-s.y);
   if(!dir)return;
   if(seenAt-s.t>250||dir!==s.dir){
     inc(v,'scrolls');
     if(s.dir&&dir!==s.dir&&seenAt-s.t<2500)inc(v,'reversals')
   }
   inc(v,'scrollHundredths',Math.round(Math.abs(y-s.y)*100/size));
   if(el===layer())v.depth=Math.max(v.depth||0,Math.round(Math.min(100,100*(size+y)/el.scrollHeight)));
   Object.assign(s,{y,dir,t:seenAt})
 }
 function begin(k,edited){
   const d=wake();if(!d)return;
   inc(task(d,k),'started');flows[k]={ms:0,taps:0};
   if(edited&&lastSaved&&lastSaved.e===edited&&seenAt-lastSaved.t<300000)inc(d.signals,'reopenedWithin5min')
 }
 function finish(k,outcome='completed',saved){
   const d=wake(),f=flows[k];delete flows[k];
   if(!d||!f)return;
   const item=task(d,k);inc(item,outcome);
   if(outcome==='completed'){
     inc(item.seconds,Math.min(3600,Math.round(f.ms/1000)));inc(item.taps,Math.min(300,f.taps));
     if(saved)lastSaved={e:saved,t:seenAt}
   }
   store()
 }
 function guarded(fn){
   return (...args)=>{try{return fn(...args)}catch{fault=true;clearInterval(timer)}}
 }
 function focus(flag){
   if(!flag){store();active=false;last=0;gesture=scrollState=null;return}
   if(active&&last)return;
   active=true;
   if(running()){last=seenAt=Date.now();previous='';tick(last,true)}
 }
 function launch(){
   clearInterval(timer);
   if(!running()&&(!data||data.mode!=='running'||fault))return;
   last=seenAt=Date.now();tick(last,true);
   timer=setInterval(guarded(()=>tick(Date.now(),true)),1000)
 }
 function init(){
   try{
     const s=native?native.loadUsage?.():localStorage.getItem(key);
     if(s){
       data=JSON.parse(s);
       if(data?.version!==1||!data.days||!Number.isFinite(Date.parse(data.end))||!['running','paused','ended'].includes(data.mode))throw Error();
       // A round that began with an earlier version also meets the newer pages and buttons.
       if(data.guide&&data.mode!=='ended')Object.assign(data.guide,guide())
     }
   }catch{data=null;fault=true}
   const listen=(el,k,f)=>el.addEventListener(k,guarded(f),{capture:true,passive:true});
   window.usageFocus=guarded(focus);
   listen(document,'visibilitychange',()=>focus(!document.hidden));
   listen(window,'pagehide',()=>focus(false));listen(window,'pageshow',()=>focus(true));
   listen(document,'click',click);listen(document,'scroll',scroll);
   listen(document,'input',input);listen(document,'focusout',()=>lastField='');
   listen(document,'touchstart',pointerStart);listen(document,'touchend',pointerEnd);
   listen(document,'mousedown',e=>{if(!e.sourceCapabilities?.firesTouchEvents)pointerStart(e)});
   listen(document,'mouseup',e=>{if(!e.sourceCapabilities?.firesTouchEvents)pointerEnd(e)});
   listen(document,'touchcancel',()=>gesture=null);
   // Changes of the topmost sheet, including system Back, also change the visible screen.
   const changed=guarded(()=>{if(running())tick(Date.now())});
   const observer=new MutationObserver(changed);
   for(const node of [root,modal,aux,$('odds'),decision])observer.observe(node,{childList:true,attributes:true,attributeFilter:['open']});
   launch()
 }
 function summary(){
   const all=Object.values(data.days);
   const uses={},visible={},days={},screens={},tasks={};
   const add=(m,k,v)=>m[k]=(m[k]||0)+v;
   let taps=0,ms=0,swipes=0,activeDays=0;
   for(const d of all){
     if(Object.values(d.screens).some(v=>v.taps||v.activeMs>=1000))activeDays++;
     for(const [k,n] of Object.entries(d.uses)){add(uses,k,n);add(days,k,1)}
     for(const [k,n] of Object.entries(d.visible))add(visible,k,n);
     for(const [k,v] of Object.entries(d.screens)){
       taps+=v.taps;ms+=v.activeMs;
       for(const key of ['swipeUp','swipeDown','swipeLeft','swipeRight'])swipes+=v[key]||0;
       const row=screens[k]??={};
       for(const key of ['visits','activeMs','taps'])add(row,key,v[key])
     }
     for(const [k,v] of Object.entries(d.tasks)){
       const row=tasks[k]??={seconds:{},taps:{}};
       for(const key of ['started','completed','left','drafted'])add(row,key,v[key]);
       for(const key of ['taps','seconds'])for(const [bucket,n] of Object.entries(v[key]))add(row[key],bucket,n)
     }
   }
   return {uses,visible,days,screens,tasks,taps,ms,swipes,activeDays}
 }
 function median(hist){
   let n=Object.values(hist).reduce((a,b)=>a+b,0),i=0;
   if(!n)return '—';
   const mid=[Math.ceil(n/2),Math.floor(n/2)+1],values=[];
   for(const x of Object.keys(hist).map(Number).sort((a,b)=>a-b)){
     i+=hist[x];while(mid.length&&i>=mid[0]){mid.shift();values.push(x)}
   }
   return (values[0]+values[1])/2
 }
 const guide=()=>({pages,features:Object.fromEntries(Object.entries(features).map(([k,[label]])=>[k,label]))});
 const status=()=>fault?T('统计不可用'):!data?T('未开启'):T({running:'记录中',paused:'已暂停',ended:'已结束'}[data.mode]);
 function expire(){
   if(data&&data.mode==='paused'&&Date.now()>=Date.parse(data.end)){data.mode='ended';dirty=true;store()}
   running()
 }
 function entry(){
   expire();
   return btn('<span>'+T('使用分析')+'</span><span class="accent">'+status()+'　›</span>','usage:show','spread usageEntry')
 }
 const dateTime=s=>s.slice(0,16).replace('T',' ');
 function report(){
   const a=summary();
   const items=Object.keys(features).sort((x,y)=>(a.uses[y]||0)-(a.uses[x]||0));
   const lines=items.filter(k=>a.uses[k]).map(k=>[T(features[k][0]),a.days[k]||0,a.visible[k]||0,a.uses[k]]);
   const idleOnes=items.filter(k=>!a.uses[k]).sort((x,y)=>(a.visible[y]||0)-(a.visible[x]||0)).map(k=>[T(features[k][0]),a.visible[k]||0]);
   const tasks=Object.entries(a.tasks).filter(([k])=>pages[k]).map(([k,r])=>[T(pages[k]),r.started,r.completed,median(r.taps),median(r.seconds)]);
   const screens=Object.entries(a.screens).filter(([k])=>pages[k]).sort((x,y)=>y[1].activeMs-x[1].activeMs).map(([k,v])=>[T(pages[k]),v.visits,v.taps,Math.round(v.activeMs/1000)]);
   return '<div class="four usageTop">'+stat(T('使用天数'),a.activeDays)+stat(T('活跃分钟'),+(a.ms/60000).toFixed(1))+stat(T('点击次数'),a.taps)+stat(T('滑动次数'),a.swipes)+'</div>'+
    (tasks.length?'<h3>'+T('操作效率')+'</h3>'+dataTable([T('任务'),T('开始'),T('完成'),T('点击'),T('秒')],tasks)+
      '<small>'+T('点击和用时取已完成任务的中位数。退出或暂存的任务单独统计。')+'</small>':'')+
    (lines.length?'<h3>'+T('用过的功能')+'</h3>'+dataTable([T('功能'),T('天数'),T('可见'),T('操作')],lines):'<p class="dim">'+T('还没有记录到功能操作。用一阵子再回来看。')+'</p>')+
    (idleOnes.length?'<details><summary>'+T('还没用过的功能')+' '+idleOnes.length+'</summary>'+dataTable([T('功能'),T('可见')],idleOnes)+'<small>'+T('可见次数按进入页面统计。0 表示这个按钮还没出现在画面上。')+'</small></details>':'')+
    (screens.length?'<details><summary>'+T('各页面停留时间')+'</summary>'+dataTable([T('页面'),T('进入'),T('点击'),T('秒')],screens)+'</details>':'')
 }
 function show(){
   expire();
   const active=data&&!fault&&data.mode!=='ended',paused=data?.mode==='paused';
   const button=(s,k,cls='outline')=>btn(T(s),'usage:'+k,cls);
   const intro='<p class="dim">'+T('只在本机汇总 14 天内的点击、长按、滑动、页面停留和操作步骤。不会上传，不保存触点坐标、输入内容、牌面或账目。')+'</p>';
   const statusRow=data?'<div class="spread"><b class="accent">'+status()+'</b><small>'+T('台北时间')+'</small></div><small>'+esc(dateTime(data.start))+' → '+esc(dateTime(data.end))+'</small>':'';
   const body=fault?'<p class="neg">'+T('统计存储异常，已停止记录。账本不受影响。')+'</p>':!data?
     '<div class="usageHero"><h2>'+T('哪些操作最费时间？')+'</h2><p>'+T('了解常用功能、补记和复盘用时，以及哪些步骤经常返回修改。')+'</p></div>'+intro+
     button('开始 14 天使用分析','start','primary'):
     statusRow+button('导出使用分析 · JSON','export','primary')+
     '<small id="fileStatus" role="status" hidden></small>'+
     (active?'<div class="two">'+button(paused?'继续记录':'暂停记录',paused?'resume':'pause')+button('结束记录','stop')+'</div>':'')+
     report()+intro;
   sheet(T('使用分析'),'<div class="stack" id="usagePanel">'+body+'<small>'+T('切到后台或闲置 30 秒后停计。统计单独导出，不随账本备份、导入或恢复。')+'</small>'+
     (data||fault?button('清空使用分析','clear','sub neg'):'')+button('返回设置','back','sub')+'</div>')
 }
 async function handle(k){
   expire();
   if(k==='show')return show();
   if(k==='back')return settings();
   if(k==='export'&&data&&!fault){
     if(!store())return show();
     const [d,h,m]=clock().split(/[T:]/),name=T('牌账使用分析 {0} {1}时{2}分.json',d,h,m);
     if(native){$('fileStatus').hidden=true;native.exportUsage(name)}
     else{
       await LPL.exportJSON(name,JSON.stringify(data,null,2))
     }
     return
   }
   if(k==='clear'){
     if(!await ask(T('清空使用分析？'),T('停止本轮统计并删除本机使用记录。牌局、玩家和手牌都保留。'),T('清空'),true))return;
     data=null;fault=false
   }else if(k==='start'&&!data&&!fault){
     const now=Date.now();
     data={version:1,mode:'running',start:stamp(now),end:stamp(now+span),days:{},
       guide:{...guide(),
       units:'Taipei calendar days. activeMs and blocksMs in ms, scrollHundredths in 1/100 viewport, depth in %. Idle after 30s. Tasks use histograms of completed seconds and taps.',
       counts:'visible = visits with a sampled visible control or direct use. uses = intentional actions. paths and steps = adjacent screens/actions, not a timeline.'}}
   }else if(data&&data.mode!=='ended'&&['pause','resume','stop'].includes(k)){
     if(k==='stop'&&!await ask(T('结束记录？'),T('保留分析结果供查看和导出。再次开始前请先导出并清空本轮。'),T('结束记录')))return;
     data.mode=k==='stop'?'ended':k==='pause'?'paused':'running';
     if(k==='stop')data.end=stamp(Date.now())
   }else return;
   clearInterval(timer);resetMemory();dirty=true;store();launch();show()
 }
 return {init:guarded(init),begin:guarded(begin),finish:guarded(finish),note:guarded(note),entry,handle}
})();
