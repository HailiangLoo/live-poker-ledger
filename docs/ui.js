'use strict';
const $=id=>document.getElementById(id),root=$('root'),modal=$('sheet'),{sum,rules,clock,ms,shift}=TS;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmt=x=>Math.round(x).toLocaleString('en-US'),signed=x=>(x>0?'+':'')+fmt(x),color=x=>x>0?'pos':x<0?'neg':'';
const amt=x=>`<span class="${color(x)}">${signed(x)}</span>`,dur=m=>`${Math.floor(m/60)}${T('时')}${m%60?m%60+T('分'):''}`,date=t=>t.replace('T',' ').slice(5);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const clone=x=>JSON.parse(JSON.stringify(x)),shareLabel=e=>(e.shareWith?e.shareWith+(I18n.latin?' ':''):'')+T('股份'),shareDirection=e=>e.net>0?(e.shareWith||T('对方'))+T('给我'):T('我给')+(e.shareWith||T('对方'));
const gameTitle=name=>['500锦标','800赏金','锦标赛'].includes(name)?T(name):name;
const ploName=e=>'PLO'+e.holeCount+' · '+fmt(e.buy+e.entry);
const baseName=e=>e.kind==='plo'?ploName(e):TS.kindOf(e)==='share'?shareLabel(e):e.kind==='cash'?(e.structure?Venues.describe(e):`${e.stake} ${T('限时')}`):gameTitle(e.game)||({mtt:T('锦标赛'),bonus:T('收入'),expense:T('开销'),transfer:T('存取款')})[e.kind];
const nameOf=e=>Venues.multi()?Venues.name(Venues.venue(e))+' · '+baseName(e):baseName(e);
const key='live-poker-ledger.v1',native=window.Ledger;
const blank=()=>({version:1,events:[],players:[],draft:null});
let db,storageIssue=false,saveFailed=false,loadedBook;
const readStored=()=>native?native.load():localStorage.getItem(key);
const maxBookBytes=12000000;
try{
 const s=native?.openBook?native.openBook():readStored();
 loadedBook=s;
 if(s==='!'||(!native&&s===''))throw Error();
 db=s?JSON.parse(s):blank()
}catch{storageIssue=true;db=blank()}
const LEDGER_BATCH=200;
let page='home',scope='cash',range='month',curve='net',axis='idx',timer,working,editing,mode,seatNo;
let ledgerState={top:0,shown:LEDGER_BATCH},ledgerCache=null;
let draft=()=>db.draft;
const icons={
 pencil:'m4 16 11-11 4 4-11 11H4zM14 6l3-3a1.4 1.4 0 0 1 2 0l2 2a1.4 1.4 0 0 1 0 2l-3 3',
 trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 odds:'M5 2h14v20H5zM9 6h6M9 11h.5m5 0h.5M9 15h.5m5 0h.5M9 18h.5m5 0h.5',
 players:'M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M2 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2M16 4a4 4 0 0 1 0 7M18 14q4 1 4 6',
 filter:'M3 4h18l-7 8v6l-4 2v-8z',
 home:'M3 17l6-6 4 3 8-9M14 5h7v7M3 21h18',
 list:'M7 3h13v18H4V3h3M8 8h8M8 12h8M8 16h5',
 table:'M12 3a9 9 0 1 0 .01 0M9 9h6v6H9z',
 hands:'M10 6h10a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM6 18l-1 .2L2 5l10-2.5.4 1.5M15 10l2.5 3.5L15 17l-2.5-3.5Z',
 trophy:'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v1c0 3 2.2 5 5 5M18 5h4v1c0 3-2.2 5-5 5M12 14v3q0 2-3 2H8v2h8v-2h-1q-3 0-3-2',
 omaha:'M9 5h6q1 0 1 1v12q0 1-1 1H9q-1 0-1-1V6q0-1 1-1ZM8 5.7l-3.3.7q-1 .2-.8 1.2l2 10q.2 1 1.2.8l.9-.2M16 5.7l3.3.7q1 .2.8 1.2l-2 10q-.2 1-1.2.8l-.9-.2M3.9 7.4l-2.5 1.1q-.9.4-.5 1.3l3.3 7.6q.4.9 1.3.5l.4-.2M20.1 7.4l2.5 1.1q.9.4.5 1.3l-3.3 7.6q-.4.9-1.3.5l-.4-.2M12 9.5l1.6 2.5-1.6 2.5-1.6-2.5z',
 clock:'M12 3a9 9 0 1 0 .01 0M12 7v5l3.5 2',
 stats:'M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z',
 plus:'M12 3v18M3 12h18',
 settings:'M10.26 22.15 13.74 22.15 13.9 19.77 16.15 18.84 17.95 20.41 20.41 17.95 18.84 16.15 19.77 13.9 22.15 13.74 22.15 10.26 19.77 10.1 18.84 7.85 20.41 6.05 17.95 3.59 16.15 5.16 13.9 4.23 13.74 1.85 10.26 1.85 10.1 4.23 7.85 5.16 6.05 3.59 3.59 6.05 5.16 7.85 4.23 10.1 1.85 10.26 1.85 13.74 4.23 13.9 5.16 16.15 3.59 17.95 6.05 20.41 7.85 18.84 10.1 19.77z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0'
};
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const btn=(text,action,cls='',extra='')=>`<button type="button" class="${cls}" data-do="${esc(action)}" ${extra}>${text}</button>`;
const input=(id,title,v='',type='number',extra='')=>`<label>${title}<input id="${id}" type="${type}" value="${esc(v)}" ${type==='number'?'min="0" step="1" inputmode="numeric"':''} ${extra}></label>`;
const optionalTag=()=>`<span class="optionalTag">${T('选填')}</span>`;
const optionalLabel=title=>`<span class="optionalLabel">${T(title)} ${optionalTag()}</span>`;
const stat=(k,v)=>`<div class="stat"><small>${k}</small><b>${v}</b></div>`;
const seg=(action,value,items,cls='seg')=>`<div class="${cls}">${items.map(([k,label])=>btn(esc(label),action+':'+k,String(k)===String(value)?'on':'')).join('')}</div>`;
function toast(msg){if(modal.open){$('err').textContent=msg;$('err').scrollIntoView({block:'center'});return}clearTimeout(timer);$('toast').textContent=msg;$('toast').style.display='block';timer=setTimeout(()=>$('toast').style.display='none',2700)}

const decision=$('decision'),aux=$('aux');
function decisionDialog(title,message,buttons,cancel,preview=''){
 if(decision.open)return Promise.resolve(cancel);
 return new Promise(resolve=>{
   decision.innerHTML=`<h2 id="decisionTitle">${esc(title)}</h2>${preview}<p id="decisionText">${esc(message)}</p>${buttons}`;
   decision.returnValue='';
   const finish=value=>{decision.close();resolve(value)};
   decision.oncancel=ev=>{ev.preventDefault();finish(cancel)};
   for(const b of decision.querySelectorAll('button#decline,button#accept,button[data-choice]'))b.onclick=()=>finish(b.dataset.choice??(b.id==='accept'));
   decision.showModal()
 })
}
function confirmButtons(ok,danger=false){
 return `<div class="two"><button type="button" class="outline" id="decline" autofocus>${T('取消')}</button><button type="button" class="${danger?'danger':'primary'}" id="accept">${esc(ok)}</button></div>`
}
function ask(title,message,ok=T('确定'),danger=false,preview=''){
 return decisionDialog(title,message,confirmButtons(ok,danger),false,preview)
}
function askChoice(title,message,choices){
 return decisionDialog(title,message,`<div class="choiceStack">${choices.map((c,i)=>`<button type="button" class="${c.cls||'outline full'}" data-choice="${esc(c.id)}"${i===choices.length-1?' id="decline"':''}${i===0?' autofocus':''}>${esc(c.label)}</button>`).join('')}</div>`,null)
}
function sheet(title,body,headExtra=''){
 modal.innerHTML=`<div class="stack"><div class="spread sheetHead"><h2>${esc(title)}</h2><div class="row sheetHeadActions">${headExtra}${btn(T('关闭'),'close','sub')}</div></div>${body}<div id="err" role="alert"></div></div>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;document.activeElement?.blur()
}
const fitsLedger=s=>s.length<=maxBookBytes&&(s.length<=maxBookBytes/3||new TextEncoder().encode(s).length<=maxBookBytes);
const staleMessage=()=>T('本机账本已变更。本次未保存，请重新打开后再试。');
const copyError=()=>T('无法保留替换前副本，已停止恢复。请检查存储空间。');
function persist(replace=false){
 // Old readers must reject multi-venue exports, even if all buy-ins happen to match TS.
 if(db.venues?.length)db.version=3;
 if(storageIssue&&!replace)throw Error(T('未能读取原账本。为保护旧账，已暂停写入'));
 const s=JSON.stringify(db);
 if(!fitsLedger(s)){saveFailed=true;throw Error(T('账本超过 12 MB，未保存。请先导出备份。'))}
 // Validate the bytes we will reopen. Normalization must never mutate the active editor.
 try{checkBook(JSON.parse(s))}
 catch{saveFailed=true;throw Error(T('未通过账本校验，旧账已保留。请检查刚才的修改。'))}
 let result='ok';
 try{
   if(native?.saveChecked)result=native.saveChecked(s,replace);
   else if(native){if(!native.save(s))result='failed'}
   else if(readStored()!==loadedBook)result='stale';
   else{localStorage.setItem(key,s);if(readStored()!==s)result='failed'}
 }catch{result='failed'}
 saveFailed=result!=='ok';
 if(saveFailed)throw Error(result==='stale'?staleMessage():result==='upgrade'?T('无法保留升级前副本，已暂停写入。请检查存储空间。'):result==='backup'?copyError():T('保存失败，请检查存储空间并先导出备份'));
 loadedBook=s;
 storageIssue=false
}
function change(fn,replace=false){
 const old=JSON.stringify(db);
 try{fn();persist(replace)}catch(e){db=JSON.parse(old);throw e}
}
function go(p,{top=null,resetLedger=false,history=null,handSection=null}={}){
 if(page==='list')ledgerState.top=root.scrollTop;
 if(page==='players'&&HandBook.isHistory())HandBook.rememberScroll(root.scrollTop);
 if(history!=null)HandBook.setTab(history,handSection);
 if(resetLedger)ledgerState={top:0,shown:LEDGER_BATCH};
 clearTimeout(timer);$('toast').style.display='none';page=p;
 if(p==='players')bookHalf=HandBook.isHistory()?'hands':'players';
 modal.close();render();
 const target=p==='list'&&top==null?ledgerState.top:p==='players'&&HandBook.isHistory()&&top==null?HandBook.scrollTop():(top??0);
 root.scrollTo(0,target);
 if(p==='list'){
   ledgerState.top=target;
   requestAnimationFrame(()=>{if(page==='list'){root.scrollTo(0,target);ledgerState.top=root.scrollTop;maybeLoadMoreLedger()}})
 }
 if(p==='players'&&HandBook.isHistory()){
   const section=HandBook.section();
   HandBook.rememberScroll(target);
   requestAnimationFrame(()=>{
     if(page!=='players'||!HandBook.isHistory()||section!==HandBook.section())return;
     root.scrollTo(0,target);HandBook.rememberScroll(root.scrollTop);HandBook.maybeLoadMore()
   })
 }
}
const games=()=>db.events.filter(TS.isGame);

const {pokerDay,period,totals:stats}=TS;
const dayOf=e=>pokerDay(e.start);
const weekdays=()=>[T('周日'),T('周一'),T('周二'),T('周三'),T('周四'),T('周五'),T('周六')];
const weekday=day=>weekdays()[new Date(day+'T00:00Z').getUTCDay()];
const shortDay=day=>day.slice(5).replace('-','/');
const pct=x=>x==null?'—':(100*x).toFixed(1)+'%';
const sessionCount=n=>I18n.en&&n===1?'1 session':n+' '+T('场');
const handCount=n=>I18n.en&&+n===1?'1 hand':n+' '+T('手');
const money=x=>x==null?'—':amt(x);
const hourly=x=>x==null?'—':`<span class="${color(x)}">${x>0?'+':''}${x.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</span>`;
// Each group represents the same single scope. Date selection is independent.
const gameKinds=()=>[['cash',T('限时桌')],['plo',T('奥马哈')],['mtt',T('锦标赛')],['games',T('全部牌局')]];
const stakeValues=Object.keys(rules).map(Number);
const stakeKinds=()=>Venues.filterStakes();
const moneyKinds=()=>[['expense',T('开销')],['bonus',T('收入')],...(scope==='transfer'||db.events.some(e=>TS.kindOf(e)==='transfer')?[['transfer',T('个人存取')]]:[])];
const category=()=>[...gameKinds(),...stakeKinds()];
const defaultScope=()=>page==='list'?'all':'cash';

let custom=['',''],statsRange='month',statsCustom=['',''],listRange='all',listCustom=['',''];
let showFees=true,showEV=true,monthlyExtra=false,filterExpanded=false;
const activeRange=()=>page==='list'?listRange:page==='stats'?statsRange:range;
const activeCustom=()=>page==='list'?listCustom:page==='stats'?statsCustom:custom;
function setActiveRange(v,dates=null){
 if(page==='list'){listRange=v;if(dates)listCustom=dates}
 else if(page==='stats'){statsRange=v;if(dates)statsCustom=dates}
 else{range=v;if(dates)custom=dates}
}
const daysInOrder=a=>new Map(a.map(e=>[dayOf(e),[]]));
function filtered(list,kind=scope,r=activeRange()){
 const [from,to]=r==='custom'?activeCustom():period(r);
 const a=list.filter(e=>{
   if(!Venues.inFilter(e))return false;
   if(!(kind==='all'||kind===TS.kindOf(e)||(kind==='games'&&TS.isGame(e))||e.kind==='cash'&&Venues.filterKey(e)===kind))return false;
   const day=dayOf(e);
   return (!from||day>=from)&&(!to||day<=to)
 }).sort((x,y)=>x.start.localeCompare(y.start));
 return r==='last'?a.slice(-20):a
}
function filterPanel(ledger){
 const groups=[
   [T('分类'),ledger?[['all',T('全账')],...gameKinds()]:gameKinds()],
   [T('级别'),stakeKinds()]
 ];
 if(ledger)groups.push([T('收支'),moneyKinds()]);
 const option=([id,label])=>{
   const selected=id===scope;
   return btn(esc(label),'scope:'+id,selected?'on':'',`aria-pressed="${selected}"`)
 };
 const row=(label,buttons)=>`<div class="filterSet" role="group" aria-label="${label}">
   <small>${label}</small><div class="filterButtons">${buttons}</div></div>`;
 return `<div class="filtersExtra hasVenues" id="filterPanel">
  ${groups.filter(([,items])=>items.length).map(([label,items])=>row(label,items.map(option).join(''))).join('')}
 </div>`
}
function filterMeta(){
 const ledger=page==='list',curRange=activeRange(),curCustom=activeCustom();
 const recent=ledger?T('近 20 笔'):T('近 20 场');
 const rangeNames={today:T('本日'),week:T('本周'),month:T('本月'),7:T('7天'),30:T('近30天'),90:T('近3个月'),180:T('近半年')};
 const scopeTitle=scope===defaultScope()?'':scope==='share'?T('股份'):[...category(),...moneyKinds()].find(([k])=>k===scope)?.[1];
 const periodTitle=curRange==='last'?recent:curRange==='custom'?curCustom.join(' – '):/^\d{4}-\d\d$/.test(curRange)?curRange:(ledger&&rangeNames[curRange])||'';
 const tag=(title,action)=>title?btn(esc(title)+' <span aria-hidden="true">×</span>',action,'filterTag',`aria-label="${T('清除')} ${esc(title)}"`):'';
 const active=scopeTitle||periodTitle;
 return {ledger,curRange,active:!!scopeTitle,note:active?`<div class="filterNote">${tag(scopeTitle,'resetScope')}${tag(periodTitle,'range:all')}</div>`:''}
}
function filters(){
 const {ledger,curRange,active,note}=filterMeta();
 if(ledger)return `${filterExpanded?filterPanel(true):''}${note}`;
 const choices=page==='stats'?
  [['all',T('全部')],['month',T('本月')],['30',T('近30天')],['90',T('近3个月')],['180',T('近半年')]]:
  [['all',T('全部')],['today',T('本日')],['week',T('本周')],['month',T('本月')],['7',T('7天')],['30',T('30天')],['90',T('90天')],['180',T('180天')]];
 return `<div class="toolbar">
  ${seg('range',curRange,choices,'hscroll range')}
  <div class="toolbarFixed">
   ${btn(T('时间'),'range:custom','minor'+(curRange==='custom'?' selected':''))}
   ${btn(icon('filter')+T('筛选'),'filterMore','minor row '+(active||filterExpanded?'selected':''),`aria-expanded="${filterExpanded}"`)}
  </div>
 </div>
 ${filterExpanded?filterPanel(false):''}
 ${note}`
}
function dataTable(cols,lines,cls=''){
 return `<div class="tablewrap"><table class="numbers ${cls}"><thead><tr>${cols.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody>${lines.map(([label,...cells])=>`<tr><th>${label}</th>${cells.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function shareName(a){
 const names=[...new Set(a.filter(e=>TS.kindOf(e)==='share').map(shareLabel))];
 return esc(names.length===1?names[0]:T('股份'))
}
const adminAmount=n=>`<span class="purple">${signed(-n||0)}</span>`;
const rebuyAmount=n=>n?`<span class="rebuyCount">${n}</span>`:0;
// One cohort, from the current filter. Independent transactions only belong
// to the full game/date view, never to a stake or to an arbitrary last 20.
function analysisMatrix(a){
 const s=stats(a),rows=[];
 const row=(...entries)=>rows.push(`<div class="analysisRow">${entries.map(([label,v])=>stat(T(label),v)).join('')}</div>`);
 if(s.m){
   row(['牌局净利',amt(s.net)],['净时薪',hourly(s.hr)],s.handTotal?['每百手净利',money(s.per100)]:['场均净利',money(s.net/s.m)]);
   row(['场次 / 买入次数',s.m+' / '+(s.m+s.rebuy)],['总时长',dur(s.mins)],['赢 / 平 / 输',s.win+' / '+s.tie+' / '+s.loss]);
   row(['平均赢局',money(s.avgWin)],['平均输局',money(s.avgLoss)],['盈利场占比',pct(s.win/s.m)]);
   row(['场均买入',fmt(s.buy/s.m)],['重购次数',rebuyAmount(s.rebuy)],['重购场占比',pct(s.reGames/s.m)]);
   if(s.handTotal){
     row(['估计手数',fmt(s.handTotal)],['手数/h',s.hph.toFixed(1)],['场均净利',money(s.net/s.m)]);
     const logs=a.map(e=>TS.orbits(e.log||[])),hands=sum(logs,o=>o.hands);
     if(hands)row(['BB 已计手数',+hands.toFixed(1)],['计圈覆盖',dur(Math.round(sum(logs,o=>o.mins)))])
   }
   row(['毛利',amt(s.gross)],['行政费',adminAmount(s.admin)],['场内杂费',amt(-s.misc||0)])
 }
 const label=category().find(([k])=>k===scope)?.[1]||'';
 return (rows.length?`<section class="analysisMatrix">
 <div class="spread"><h2>${esc(label)}${a.some(e=>e.cashEstimated)?` <small class="gold">${T('含预估')}</small>`:''}</h2><small>NT$</small></div>
 ${rows.join('')}</section>`:'')+analysisCashflow(s)
}
function analysisCashflow(s){
 if(scope!=='games'||activeRange()==='last')return '';
 const other=filtered(db.events,'all').filter(e=>!TS.isGame(e));
 if(!other.length)return '';
 const amounts=stats(other);
 const items=[['bonus',T('收入')],['expense',T('开销')],['share',shareName(other)],['transfer',T('个人存取')]]
   .filter(([kind])=>other.some(e=>TS.kindOf(e)===kind));
 return `<section class="analysisMatrix">
 <div class="spread"><h3>${T('其他收支')}</h3><small>${T('不计入牌局净利')}</small></div>
 <div class="analysisFlow">${items.map(([k,label])=>btn(`<small>${label} ›</small><b>${amt(amounts[k])}</b>`,'flow:'+k,'stat')).join('')}</div>
 <div class="spread"><b>${T('总结果')}</b><b>${amt(s.net+amounts.movement)}</b></div></section>`
}
function monthly(){
 const cols=['month','prev'].map(r=>stats(filtered(games(),scope,r)));
 const other=['month','prev'].map(r=>stats(filtered(db.events,'all',r)));
 const lines=[[T('场次 / 小时'),s=>`${s.m} / ${(s.mins/60).toFixed(1)}`],[T('毛利'),s=>amt(s.gross)],[T('行政费'),s=>adminAmount(s.admin)],...(cols.some(s=>s.misc)?[[T('场内杂费'),s=>amt(-s.misc||0)]]:[]),[T('净利'),s=>amt(s.net)],[T('净时薪'),s=>hourly(s.hr)]];
 if(monthlyExtra)lines.push([T('收入'),(_,i)=>amt(other[i].bonus)],[T('开销'),(_,i)=>amt(other[i].expense)],[T('含收支结果'),(_,i)=>amt(other[i].result)]);
 return `<section class="monthly"><div class="spread"><h2>${T('月度对比')}</h2><small>${T('本月至今 / 上月整月')}</small></div>
 ${dataTable([T('项目'),...['month','prev'].map(k=>I18n.month(+period(k)[0].slice(5,7)))],lines.map(([k,f])=>[k,...cols.map(f)]))}
 ${btn(monthlyExtra?T('收起全账收支　−'):T('查看全账收支　＋'),'monthly','sub small')}
 ${monthlyExtra?`<small class="explain">${T('最后三行合计全部牌局及其他收支，不含股份和转账。')}</small>`:''}</section>`
}
function headline(a,s,ev,group=scope){
 return `<section class="headline"><div class="spread heading"><h2>${T('战绩摘要')}</h2><small>NT$</small></div>
 ${a.length?`
 <div class="heroRow"><div><span class="label">${esc(category().find(([k])=>k===group)?.[1])} ${T('· 累计净利')}${a.some(e=>e.cashEstimated)?` <small class="gold">${T('含预估')}</small>`:''}</span><div class="big ${color(s.net)}">${signed(s.net)}</div></div>
 <div class="right"><span class="label">${T('净时薪')}</span><div class="hourValue">${hourly(s.hr)}</div></div></div>
 <div class="metrics">${stat(T('场次'),s.m)}${stat(T('总时长'),dur(s.mins))}${stat(T('盈利场占比'),pct(s.win/s.m))}${stat(T('场均净利'),amt(s.net/s.m))}</div>
 <div class="metrics moneyRow">${stat(T('本金含重购'),fmt(s.buy))}${stat(T('实领'),fmt(s.cash))}${stat(T('毛利'),amt(s.gross))}${stat(T('行政费'),adminAmount(s.admin))}</div>
 ${s.misc?`<small class="dim">${T('另扣场内杂费')} `+signed(-s.misc)+'</small>':''}
 <div class="footnote"><span>${T('赢')} ${s.win}　${T('平')} ${s.tie}　${T('输')} ${s.loss}</span><span class="${s.rebuy?'rebuyCount':''}">Rebuy ${s.rebuy} ${T('次 ·')} ${pct(s.reGames/s.m)}</span></div>
 ${evBreakdown(ev,s)}`:emptyRange()}
 </section>`
}
function stakeTable(a){
 const by=new Map();
 for(const e of a){const key=e.kind==='cash'?Venues.filterKey(e):nameOf(e);if(!by.has(key))by.set(key,[]);by.get(key).push(e)}
 const rows=[...by].map(([k,g])=>[g[0].kind==='cash'?Venues.summary(g[0]):nameOf(g[0]),stats(g),g[0].kind==='cash'?k:null]).sort((a,b)=>b[1].mins-a[1].mins);
 return `<section class="stakes"><h2>${T('各级别表现')}</h2>${dataTable([T('级别'),T('场 / 小时'),T('时薪'),T('净利')],rows.map(([label,s,n])=>[n?btn(esc(label),'scope:'+n,'sub stakebtn'):esc(label),`${s.m} / ${(s.mins/60).toFixed(1)}`,hourly(s.hr),amt(s.net)]))}</section>`
}
function emptyRange(){return `<div class="empty">${T('这个范围没有记录')}<br>${btn(T('查看全部日期'),'range:all','sub accent')}</div>`}

function home(){
 const a=filtered(games()),s=stats(a),ev=TS.evSummary(a);
 if(!db.events.length)return LPL.first();
 return `${filters()}<div class="dashboard">${headline(a,s,ev)}
 ${a.length?`<section class="trends"><div class="spread wrap"><h2>${T('盈利走势')}</h2>${seg('curve',curve,[['net',T('净利')],['gross',T('毛利')],['hour',T('时薪')]])}</div>
 <div class="plotSettings">${ev.used?`<label class="check evControl"><input type="checkbox" id="evToggle" ${showEV?'checked':''}>All-in EV</label>`:''}
 <label class="check"><input type="checkbox" id="costToggle" aria-label="${T('显示行政费线')}" ${showFees?'checked':''}>${curve==='hour'?T('行政费/时'):T('累计行政费')}</label>
 ${seg('axis',axis,[['idx',T('场次')],['day',T('牌日')]],'switch')}</div>
 <div id="plotArea"></div></section>`:''}
 ${a.length?stakeTable(a)+`<section class="outcomes"><h2>${T('单场表现')}</h2><div class="two">${stat(T('平均赢局'),money(s.avgWin))}${stat(T('平均输局'),money(s.avgLoss))}</div></section>`:''}
 ${monthly()}</div>`
}

function ledgerHeader(a,dayCount){
 const count=`${dayCount} ${I18n.en&&dayCount===1?'poker day ·':T('个牌日 ·')} ${a.length}`;
 if(scope==='all')return `<div class="spread ledgerTools"><small>${count} ${T('笔 · 台北 08:00 换日')}</small></div>`;
 const s=stats(a);
 const heading=scope==='share'?shareName(a)+T('净额'):scope==='mtt'?T('锦标赛净利'):T('所选合计');
 return `<section class="ledgerSum"><div class="spread">
 <div><small>${heading} · NT$</small><h2>${amt(s.movement)}</h2></div>
 ${scope==='mtt'?btn(T('＋ 补记锦标赛'),'mttForm','minor'):''}</div>
 ${scope==='share'?`<div class="splitSum">${T('收到')} ${amt(s.received)}　${T('付出')} ${amt(s.paid)}</div>`:''}
 ${scope==='mtt'?`<div class="splitSum">${s.m} ${T('场 ·')} <span class="${s.rebuy?'rebuyCount':''}">${s.rebuy} ${T('次重购 · 共')}</span> ${s.m+s.rebuy} ${T('次买入')}<br>${T('本金')} ${fmt(s.buy)}　<span class="purple">${T('行政费')} ${fmt(s.admin)}</span>　${T('奖金')} ${fmt(s.cash)}</div>`:''}
 <div class="spread ledgerSub"><small>${count} ${T('笔 · 台北 08:00 换日')}</small></div></section>`
}
function durationText(mins,stake,detail=false){
 const standard=Venues.rule(stake)?.mins,duration=dur(mins);
 if(!standard||!Number.isFinite(mins)||mins<=0||mins===standard)return duration;
 const short=mins<standard,minutes=Math.abs(mins-standard);
 const hint=T(short?'比标准少 {0} 分钟':'比标准超出 {0} 分钟',minutes);
 return `<span class="timeDelta ${short?'short':'long'}" title="${hint}">${duration}<span aria-hidden="true">${short?'↓':'↑'}${detail?minutes+T('分'):''}</span><span class="srOnly">${hint}</span></span>`
}
function rebuyText(count){
 if(!count)return '';
 const label=I18n.en?count+(count===1?' rebuy':' rebuys'):T('重购')+' '+count+' '+T('组');
 return `<span class="rebuyCount">${label}</span>`
}
// A self-rating is independent of the payout and table log.
const grades=['A','B','C','D'],modifiers=['-','+'];
const gradeOrder=grades.flatMap(g=>[g+'+',g,g+'-']);
// Keep the letter in the original backup field so older builds can still read it.
const gradeOf=e=>grades.includes(e?.grade)?e.grade+(modifiers.includes(e.gradeMod)?e.gradeMod:''):'';
function setGrade(e,value){
 if(value)e.grade=value[0];else delete e.grade;
 if(value[1])e.gradeMod=value[1];else delete e.gradeMod
}
function gradeBadge(grade){
 return grade?`<span class="gradeMark" data-grade="${grade[0]}" aria-label="${grade}" title="${grade}">${grade}</span>`:''
}
function gradePicker(e,place){
 const grade=gradeOf(e);
 return `<div class="gradePicker" data-place="${place}" data-initial="${grade}" data-value="${grade}" data-id="${esc(e?.id)}" role="group" aria-label="${T('本场发挥')}">
   <div class="spread"><strong>${T('本场发挥')} <span class="gradeName" data-grade="${grade[0]||''}" aria-live="polite">${grade}</span>${place==='detail'?'':optionalTag()}</strong><small role="status">${T(grade?'再点字母可清除':place==='detail'?'点选即保存':'按决策质量自评')}</small></div>
   <div class="gradeChoices">
    ${grades.map(g=>btn(g,'grade:'+g,'',`data-grade="${g}" aria-label="${g}" aria-pressed="${g===grade[0]}"`)).join('')}
    <i aria-hidden="true"></i>
    ${modifiers.map(g=>btn(g==='-'?'−':'+','grade:'+g,'modifier',`data-grade="${g}" aria-label="${T(g==='-'?'减档':'加档')}" aria-pressed="${g===grade[1]}" ${grade?'':'disabled'}`)).join('')}
   </div>
 </div>`
}
function chooseGrade(g){
 const picker=(modal.open?modal:root).querySelector('.gradePicker');
 if(!picker)return;
 const {place,id,value}=picker.dataset;
 let next;
 if(grades.includes(g))next=value[0]===g?'':g;
 else if(value&&modifiers.includes(g))next=value[0]+(value[1]===g?'':g);
 else return;
 if(place==='detail'){
   const e=db.events.find(x=>x.id===id);
   if(!e||!TS.isGame(e))return;
   change(()=>setGrade(e,next));
   // Keep the sheet and unconfirmed payout edits intact.
   if(page==='list')render()
 }else if(place==='form'){setGrade(working,next);preview()}
 else if(place==='live'&&draft()?.id===id)change(()=>setGrade(draft(),next));
 picker.dataset.value=next;
 const label=picker.querySelector('.gradeName');
 label.textContent=next;label.dataset.grade=next[0]||'';
 for(const el of picker.querySelectorAll('button')){
   el.setAttribute('aria-pressed',String(next.includes(el.dataset.grade)));
   el.disabled=!next&&modifiers.includes(el.dataset.grade)
 }
 picker.querySelector('[role="status"]').textContent=place==='detail'?
   T(next?'已保存 · 再点字母可清除':'已清除自评'):T(next?'再点字母可清除':'按决策质量自评')
}
// Round only for display, after summing. Normalize -0 before choosing the sign and color.
const roundEV=value=>Math.round(value)||0;
const evTotal=(net,delta)=>roundEV(net+delta);
function evHandChips(hands){
 if(!hands?.length)return '';
 const limit=hands[0].omaha?1:2;
 const shown=hands.slice(0,limit).map(h=>{
   try{
     const cards=TS.cards(h.hero);
     if(!cards.length)return '';
     return `<span class="evPair">${cards.map(c=>`<span class="cardText ${Odds.suitClass(c)}" aria-label="${H.notation(c)}">${Odds.miniFace(c)}</span>`).join('')}</span>`
   }catch{return ''}
 }).filter(Boolean).join('');
 const more=hands.length>limit?'<span class="evMore" aria-hidden="true">…</span>':'';
 return `<div class="evRow"><span class="evCount">${T('跑马')} ×${hands.length}</span>${shown}${more}</div>`
}
// Preview links use the position in the sample list, never a ledger id.
function entryLink(e,body,cls,suffix=''){
 return btn(body,e.id?'entry:'+e.id+suffix:'tour:entry-'+e.exampleIndex,cls)
}
function ledgerEntry(e){
 const game=TS.isGame(e);
 const time=game?durationText(e.mins,e.kind==='cash'?e:null):'';
 const info=game?time+(e.n?`<span class="metaDot">·</span>${rebuyText(e.n)}`:'')
   :esc(TS.kindOf(e)==='share'?shareDirection(e):e.note||'');
 const next=dayOf(e)!==e.start.slice(0,10);
 const run=TS.adjustment(e),fee=TS.adminFee(e);
 const ev=evHandChips(e.hands),hb=e.id&&game&&e.kind!=='plo'?HandBook.sessionRow(e.id):'';
 const fees=(fee?`<small class="feePaid">${T('行政费')} ${fmt(fee)}</small>`:TS.canRun(e)?`<small class="feeWaived">${T('免服')}</small>`:'')
   +(TS.miscFee(e)?`<small>${T('杂费')} ${fmt(TS.miscFee(e))}</small>`:'');
 const result=run.used?`<div class="entryEV">
   <small>${T(e.cashEstimated?'预估净利':'实际净利')}</small><b>${amt(e.net)}</b>
   <small class="evLabel">${T('EV 净利')}</small><strong class="evNet">${amt(evTotal(e.net,run.delta))}</strong>
  </div>`:`<b>${amt(e.net)}</b>`;
 return entryLink(e,`<div class="entryTime">${next?`<span class="next">${T('次日')}</span>`:''}${e.start.slice(11)}</div>
  <div class="grow">
   ${Venues.context(e)}<div class="entryTitle"><b>${esc(baseName(e))}</b>${game?gradeBadge(gradeOf(e)):''}</div>
   ${info?`<small class="entryMeta">${info}</small>`:''}${ev}
   ${e.arrival?`<small>${T('晚到 {0} 分钟',minuteGap(e.arrival.tableStart,e.start))}${e.arrival.position?' · '+esc(e.arrival.position):''}</small>`:''}
   ${e.kind==='mtt'?`<small>${T('本金')} ${fmt(e.buy+e.rb)}</small>`:''}
  </div>
  <div class="right">${e.cashEstimated?`<span class="estimateTag">${T('待确认')} <span aria-hidden="true">›</span></span>`:''}${result}${fees}</div>${hb}`,'line ledgerEntry'+(hb?' hasHands':''))
}
function sliceDays(days,targetEntries,startIdx=0){
 const items=[];let entries=0,idx=startIdx;
 while(idx<days.length&&(entries<targetEntries||!items.length)){
   items.push(days[idx]);entries+=days[idx][1].length;idx++
 }
 return {items,nextIdx:idx,entries}
}
function dayMarkup([d,g],all,curRange){
 const t=stats(g),ev=TS.evSummary(g),totalLabel=curRange==='last'||!all?T('所选合计'):T('当日总额');
 return `<section class="day" data-day="${d}"><div class="dayHead"><div class="spread">
   <div><h2>${d.slice(0,4)} / ${shortDay(d)}　${weekday(d)}</h2>
     <small>${t.m?sessionCount(t.m)+' · '+dur(t.mins):g.length+` ${T('笔流水')}`}</small></div>
   <div class="dayTotal${ev.used?' hasEV':''}"><span class="dayMain"><span class="dayLabel">${totalLabel}</span>${amt(t.movement)}</span>
    ${ev.used?`<small class="dayEV"><span class="dayLabel evLabel">${T('EV 总额')}</span><strong>${amt(evTotal(t.movement,ev.delta))}</strong></small>`:''}
    ${g.some(e=>e.cashEstimated)?`<small class="dayEst">${T('含预估')}</small>`:''}</div></div></div>
 ${g.map(ledgerEntry).join('')}</section>`
}
function maybeLoadMoreLedger(){
 if(page!=='list'||!ledgerCache||ledgerCache.renderedDays>=ledgerCache.days.length)return;
 if(root.scrollTop+root.clientHeight<root.scrollHeight-480)return;
 const host=$('ledgerDays');if(!host)return;
 const batch=sliceDays(ledgerCache.days,LEDGER_BATCH,ledgerCache.renderedDays);
 if(!batch.items.length)return;
 host.insertAdjacentHTML('beforeend',batch.items.map(x=>dayMarkup(x,ledgerCache.all,ledgerCache.curRange)).join(''));
 ledgerCache.renderedDays=batch.nextIdx;
 ledgerCache.renderedEntries+=batch.entries;
 ledgerState.shown=Math.max(ledgerState.shown,ledgerCache.renderedEntries);
 if(ledgerCache.renderedDays>=ledgerCache.days.length)$('ledgerMore')?.remove()
}
function ledger(){
 const a=filtered(db.events).reverse(),by=daysInOrder(a);
 for(const e of a)by.get(dayOf(e)).push(e);
 const all=scope==='all',curRange=activeRange(),allDays=[...by];
 const first=sliceDays(allDays,Math.max(LEDGER_BATCH,ledgerState.shown),0);
 ledgerCache={days:allDays,renderedDays:first.nextIdx,renderedEntries:first.entries,all,curRange};
 return `${filters()}${ledgerHeader(a,by.size)}<div id="ledgerDays">${first.items.map(x=>dayMarkup(x,all,curRange)).join('')||emptyRange()}</div>${first.nextIdx<allDays.length?`<div id="ledgerMore" class="ledgerMore"><small>${T('继续下滑加载更早记录…')}</small></div>`:''}`
}
// Positive adjustment means the observed result is below All-in EV.
function vsEV(delta){
 if(!delta)return T('与 EV 持平');
 return T(delta>0?'低于 EV {0}':'高于 EV {0}',fmt(Math.abs(delta)))
}
function evRate(v){
 const n=Math.abs(v)<.005?0:v;
 return (n>0?'+':'')+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
}
function evBreakdown({delta,used,unpriced,sessions},{net,mins}){
 if(!used)return '';
 const ev=evTotal(net,delta);
 const items=sessions.slice().reverse().map(e=>e.hands.map((hand,i)=>{
   const result=TS.handResult(hand,e);
   return entryLink(e,`<span class="handRead hole${hand.omaha?' ploFaces':''}">${handFaces(hand.hero)}</span>
    <span class="evWhen">${date(e.start)}${e.hands.length>1?' · #'+(i+1):''}<small>${esc(e.kind==='plo'?nameOf(e):Venues.summary(e))} · ${(hand.eq*100).toFixed(2)}%</small></span>
    <b>${amt(roundEV(result.delta))}</b>`,'evItem',e.hands.length>1?':'+i:'')
 }).join('')).join('');
 return `<details class="evHelp"><summary class="fold">
   <span>All-in EV <strong class="orange">${signed(ev)}</strong></span>
   <span>${T('EV 时薪')} <strong class="evHourly">${mins?evRate((net+delta)*60/mins):'—'}</strong></span>
   <span>EV Diff <strong class="${color(net-ev)}">${signed(net-ev)}</strong></span></summary>
   <div class="spread evContext"><small>${handCount(used)} · ${T('实际 − EV')}</small><b>${vsEV(ev-net)}</b></div>
   <div class="spread evSum"><small>${T('逐手差额（EV − 实际）· NT$')}</small><b>${amt(roundEV(delta))}</b></div>
   <div class="evList">${items}</div>
   <p>${T('实际净利加上各手差额，得到 EV 净利。差额合计后取整，实领不变。')}</p>
   <p>${T('区间内首手 EV 所属牌日 {0}',dayOf(sessions[0]).replaceAll('-','/'))}${unpriced?' · '+T('缺少码值的')+handCount(unpriced):''}</p></details>`
}
// Keep chart navigation out of the persisted view and out of the ledger tab's filters.
let plotSelection=null;
const plotGames=()=>$('plotArea')?.hasAttribute('data-example')?LPL.exampleGames():filtered(games());
function openPlotDay(day,top=0){
 if(page!=='home'||!$('plotArea'))return;
 const rows=plotGames().filter(e=>dayOf(e)===day).reverse();
 if(!rows.length){modal.close();return}
 sheet(T('牌日明细'),`<div id="plotDay">${dayMarkup([day,rows],false,range)}</div>`);
 modal.scrollTop=top
}
function plotParent(trigger){
 const group=trigger?.closest('#plotDay [data-day]');
 return group?{day:group.dataset.day,top:modal.scrollTop}:null
}
function setPlotParent(parent){
 if(!parent)return;
 const head=modal.querySelector('.sheetHead');
 head.plotParent=parent;
 head.querySelector('[data-do="close"]').textContent=T('返回')
}
function drawPlot(){
 const host=$('plotArea');if(!host)return;
 const a=plotGames(),data=TS.series(a,axis,curve);
 if(!data.length)return;
 // A new result in this view supersedes a previously selected point. Detail
 // sheets and redraws of the same list keep the user's selection.
 const rowKey=e=>e.id??e.exampleIndex;
 const context=JSON.stringify([host.hasAttribute('data-example'),Venues.all()?'all':Venues.active(),scope,range,range==='custom'?custom:null,rowKey(a.at(-1))]);
 if(plotSelection?.context!==context)plotSelection=null;
 const w=Math.max(265,Math.floor(host.clientWidth)),mobile=w<470,h=mobile?254:296;
 const hour=curve==='hour',day=axis==='day';
 const name={net:T('净利'),gross:T('毛利'),hour:T('时薪')}[curve],unit=hour?T('元/时'):T('元');
 const points=[{day:data[0].day,n:0,v:0,cost:0,ev:data[0].ev==null?null:0,used:0},...data];
 const end=data.at(-1),evIndex=points.findIndex((p,i)=>i>0&&p.ev!=null);
 const amounts=v=>hour?(v>0?'+':'')+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):signed(v);
 const feeAmount=v=>hour?v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):fmt(v);
 const totals=[{id:'profit',label:T(hour?'净时薪':curve==='net'?'总盈利':'总毛利'),value:end.v,color:'var(--light-mint-ink,#70e8bf)'}];
 if(showEV&&end.ev!=null)totals.push({id:'ev',label:'All-in EV',value:end.ev,color:'var(--orange)'});
 if(showFees)totals.push({id:'fees',label:T(hour?'行政费/时':'总行政费'),value:end.cost,color:'var(--light-violet,#c5a5ff)'});
 const rail=Math.min(w*.3,Math.max(62,...totals.map(t=>amounts(t.value).length*6.8+11)));
 const left=mobile?36:48,right=w-rail,top=mobile?24:33,bottom=h-43;
 const key=v=>Date.parse(v+'T00:00Z')/86400000;
 const first=key(data[0].day)-1,span=key(data.at(-1).day)-first;
 const x=i=>left+(right-left)*(day?(key(points[i].day)-first-(i?0:1))/span:i/data.length);
 const vals=points.flatMap(p=>[p.v,...(showFees?[p.cost]:[]),...(showEV&&p.ev!=null?[p.ev]:[])]);
 const lo=Math.min(...vals),hi=Math.max(...vals),gap=(hi-lo||4)/4,mag=10**Math.floor(Math.log10(gap));
 const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(s=>s*mag>=gap)||10)*mag;
 const min=Math.floor(lo/step)*step,max=lo===hi?step:Math.ceil(hi/step)*step;
 const y=v=>top+(max-v)/(max-min)*(bottom-top);
 const abbr=v=>Math.abs(v)>=1e6?Number((v/1e6).toFixed(1))+'M':Math.abs(v)>=1000?Number((v/1000).toFixed(1))+'k':fmt(v);
 const line=(k,start=0)=>points.slice(start).map((p,i)=>`${i?'L':'M'}${x(start+i).toFixed(1)} ${y(p[k]??p.v).toFixed(1)}`).join(' ');
 const axisText=(tx,ty,txt,anchor='middle',fill='var(--light-muted,#9baebd)')=>`<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="${mobile?10:11}" fill="${fill}">${txt}</text>`;
 let grid='';
 for(let g=min;g<=max+.000001;g+=step){
   grid+=`<path d="M${left} ${y(g)}H${right}" stroke="${Math.abs(g)<.00001?'var(--light-outline,#546879)':'var(--light-rule,#293844)'}" stroke-dasharray="${g?'3 4':'none'}"/>${axisText(left-5,y(g)+4,abbr(g),'end')}`
 }
 const slots=Math.min(Math.floor((right-left)/49)+1,mobile?4:6,data.length);
 let last=-Infinity;
 for(let j=0;j<slots;j++){
   const i=slots===1?data.length:1+Math.round((data.length-1)*j/(slots-1));
   const px=x(i),tx=Math.min(right,Math.max(left,px));
   if(tx-last<44||(i!==data.length&&right-tx<44))continue;
   const p=points[i];
   grid+=axisText(tx,bottom+18,shortDay(p.day))+(day?'':axisText(tx,bottom+34,'#'+p.n,'middle','var(--light-muted,#8298ac)'));
   last=tx;
 }
 const peak=points.reduce((i,p,j)=>j&&p.v>points[i].v?j:i,1);
 const low=points.reduce((i,p,j)=>j&&p.v<points[i].v?j:i,1);
 const dips=TS.drops(points),main=dips[0];
 const shades=dips.filter(d=>d.amount>=main.amount*.6).slice(0,2);
 const tint=shades.map(d=>`<rect x="${x(d.top)}" y="${top}" width="${x(d.bottom)-x(d.top)}" height="${bottom-top}" fill="#ef967c" opacity=".085"/>`).join('');
 // The rail stays pinned to the final values while the cursor inspects other points.
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 totals.sort((a,b)=>b.value-a.value);
 // Pack two or three labels even when actual, EV and fees coincide.
 const spacing=39;
 for(let i=0;i<totals.length;i++){
   const prev=i?totals[i-1].cy+spacing:17;
   totals[i].cy=clamp(y(totals[i].value),prev,bottom-12-(totals.length-i-1)*spacing)
 }
 const ends=totals.map(({id,label,value,color,cy})=>{
   const v=id==='fees'?feeAmount(value):amounts(value),size=Math.min(12,(rail-8)/(v.length*.61));
   return `<g id="${id}End" text-anchor="end" fill="${color}">
    <path d="M${right} ${y(value)}L${right+7} ${cy+3}" stroke="${color}" opacity=".7"/>
    <circle cx="${right}" cy="${y(value)}" r="3.2" stroke="var(--light-surface,#111c24)"/>
    <text x="${w-1}" y="${cy-6}" font-size="10.5">${label}</text>
    <text x="${w-1}" y="${cy+11}" font-weight="700" font-size="${size}">${v}</text></g>`
 }).join('');
 const marks=new Set(),boxes=[];
 const curves=['v',...(showFees?['cost']:[]),...(showEV&&evIndex>0?['ev']:[])];
 function crosses(box){
   for(let i=1;i<points.length;i++){
     if(x(i)<box.l||x(i-1)>box.r)continue;
     for(const k of curves){
       if(points[i][k]==null)continue;
       const a=y(points[i-1][k]??points[i-1].v),b=y(points[i][k]);
       const at=px=>a+(b-a)*clamp((px-x(i-1))/(x(i)-x(i-1)),0,1);
       const v1=at(box.l),v2=at(box.r);
       if(Math.max(v1,v2)>=box.t&&Math.min(v1,v2)<=box.b)return true
     }
   }
   return false
 }
 function mark(i,above,priority=false){
   if(!i||i===data.length||marks.has(i))return '';
   marks.add(i);
   const px=x(i),py=y(points[i].v),color=above?'var(--light-mint-ink,#89efcb)':'var(--light-loss,#ffb09c)';
   const label=fmt(points[i].v),size=mobile?10.5:11.5,half=label.length*size*.31+2;
   const sign=above?-1:1;
   if(!priority&&boxes.some(b=>Math.abs(b.px-px)<27&&Math.abs(b.py-py)<32))return '';
   let pos;
   for(const offset of (priority?[14,29,44,-16,-31,60,-45]:[15,26])){
     const ty=py+sign*offset;
     if(ty<8||ty>bottom-3)continue;
     for(const dx of [0,-half*.65,half*.65,-half,half]){
       const tx=clamp(px+dx,left+half-4,right-half+2);
       const box={l:tx-half,r:tx+half,t:ty-8,b:ty+8,px,py};
       if(boxes.some(b=>b.l<box.r&&box.l<b.r&&b.t<box.b&&box.t<b.b))continue;
       if(crosses(box))continue;
       pos={tx,ty,box};break
     }
     if(pos)break
   }
   if(!pos)return '';
   const {tx,ty,box}=pos;boxes.push(box);
   return `<g class="turn ${above?'peak':'trough'}" data-index="${i}" fill="${color}" aria-label="${T(above?'高点':'低点')} ${label}">
    <path d="M${px} ${py}L${tx} ${ty+Math.sign(py-ty)*7}" stroke="${color}" opacity=".65"/>
    <circle cx="${px}" cy="${py}" r="3" stroke="var(--light-surface,#122029)"/>
    <text x="${tx}" y="${ty+3.5}" text-anchor="middle" font-size="${size}">${label}</text></g>`
 }
 let labels='';
 if(peak!==low){
   labels+=mark(peak,true,true)+mark(low,false,true);
   for(const d of shades)labels+=mark(d.top,true,true)+mark(d.bottom,false,true);
   for(const turn of TS.turns(points)){
     if(boxes.length>=(w<300?6:8))break;
     labels+=mark(turn.i,turn.above)
   }
 }
 const dots=showEV&&evIndex>0?points.map((p,i)=>{
   if(!i||i===points.length-1||p.ev==null||p.used===points[i-1].used||Math.abs(y(p.v)-y(p.ev))<5)return '';
   return `<circle class="evDot" cx="${x(i)}" cy="${y(p.ev)}" r="2.6" fill="var(--orange)" stroke="var(--light-surface,#141c24)"/>`
 }).join(''):'';
 const desc=p=>p.n?(day?p.day:`${shortDay(p.day)} · ${T('第 {0} 场',p.n)}`):T('区间起点');
 const mainLine=line('v');
 const overlap=points.every(p=>p.ev==null||p.v===p.ev);
 const where=i=>!i?T('起点'):day?shortDay(points[i].day):shortDay(points[i].day)+' · #'+i;
 host.innerHTML=`<svg class="chart" id="plot" viewBox="0 0 ${w} ${h}" tabindex="0" role="slider" aria-label="${T('累计')}${name}${T('走势，左右方向键查看')}" aria-valuemin="0" aria-valuemax="${data.length}" aria-valuenow="${data.length}">
 <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--light-mint-ink,#62dfb5)" stop-opacity=".18"/><stop offset="1" stop-color="var(--light-mint-ink,#62dfb5)" stop-opacity=".015"/></linearGradient></defs>
 ${grid}${tint}
 <path d="${mainLine} L${right} ${y(0)} L${left} ${y(0)} Z" fill="url(#fade)"/>
 <path id="actualLine" d="${mainLine}" fill="none" stroke="var(--light-mint-ink,#69e3bb)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
 ${showEV&&evIndex>0?`<path id="evLine" d="${line('ev',evIndex-1)}" stroke="var(--orange)" stroke-width="2.2" stroke-dasharray="${overlap?'3 8':'5 4'}" fill="none" stroke-linejoin="round"/>`:''}
 ${showFees?`<path id="feeLine" d="${line('cost')}" stroke="var(--light-violet,#bc9afa)" stroke-width="2" stroke-dasharray="6 3" fill="none"/>`:''}
 ${dots}<g id="cursor" pointer-events="none"></g>${labels}${ends}</svg>
 <div id="legend"></div>

 <div class="ddrow">${main?shades.map((d,j)=>`<div><span>${j?T('次大'):T('最大')}${curve==='net'?T('回撤'):name+T('降幅')} <b class="neg">−${fmt(d.amount)} ${unit}</b></span><span>${where(d.top)} → ${where(d.bottom)}</span></div>`).join(''):T('区间内没有回撤')}</div>`;
 const svg=$('plot'),legend=$('legend');
 let index=-1;
 // n is the cumulative game count. In day mode each point ends a group in the same filtered list.
 function selectedRow(i){
   const p=points[i],group=a.slice(points[i-1].n,p.n),e=group[0];
   const net=sum(group,g=>g.net),mins=sum(group,g=>g.mins);
   const value=hour?(mins?net*60/mins:null):curve==='gross'?net+sum(group,g=>g.fee):net;
   const metric=day?T(hour?'所选时薪':curve==='gross'?'所选毛利':'所选净利'):
     i===data.length?T(hour?'最近一场时薪':curve==='gross'?'最近一场毛利':'最近一场净利'):
     T(hour?'本场时薪':curve==='gross'?'本场毛利':'本场净利');
   const when=day?sessionCount(group.length)+' · '+dur(mins):[(dayOf(e)!==e.start.slice(0,10)?T('次日')+' ':'')+e.start.slice(11),nameOf(e)].join(' · ');
   const info=`<span class="plotInfo"><b>${desc(p)}</b><small>${esc(when)}</small></span>
    <span class="plotValue"><small>${group.some(g=>g.cashEstimated)?T('含预估')+' · ':''}${metric}</small>
    <strong class="${color(value)}">${value==null?'—':amounts(value)}</strong></span>
    <span aria-hidden="true" class="plotArrow">›</span><span class="srOnly">${T(day?'牌日明细':'牌局详情')}</span>`;
   return day?btn(info,'plotDay:'+p.day,'plotOpen'):entryLink(e,info,'plotOpen')
 }
 function at(i,remember=true){
   i=clamp(i,0,data.length);
   const p=points[i];
   if(remember)plotSelection={context,start:!i,day:p.day,id:i?rowKey(a[p.n-1]):null};
   if(i===index)return;
   index=i;
   $('cursor').innerHTML=`<path stroke="#7b8e9c" stroke-dasharray="2 4" d="M${x(index)} ${top}V${bottom}"/><circle cx="${x(index)}" cy="${y(p.v)}" r="4" fill="var(--light-mint-ink,#69e3bb)" stroke="var(--light-surface,#111c24)" stroke-width="1.5"/>${showEV&&p.ev!=null&&p.ev!==p.v?`<circle cx="${x(index)}" cy="${y(p.ev)}" r="3.5" fill="var(--orange)"/>`:''}${showFees?`<circle cx="${x(index)}" cy="${y(p.cost)}" r="3.5" fill="var(--light-violet,#bc9afa)"/>`:''}`;
   const readout=`<div class="readout"><b class="accent">${T('累计')}${name} ${amounts(p.v)}</b>${showEV&&p.ev!=null?`<b class="orange">EV ${amounts(p.ev)}</b>`:''}${showFees?`<b class="purple">${T(hour?'行政费/时':'行政费')} ${feeAmount(p.cost)}</b>`:''}</div>`;
   legend.innerHTML=readout+(index?selectedRow(index):`<div class="plotStart">${desc(p)}</div>`);
   svg.setAttribute('aria-valuenow',index);svg.setAttribute('aria-valuetext',legend.textContent.trim())
 }
 function point(e,remember=true){
   const rect=svg.getBoundingClientRect(),px=(e.clientX-rect.left)*w/rect.width;
   at(points.reduce((k,p,i)=>Math.abs(px-x(i))<Math.abs(px-x(k))?i:k,0),remember)
 }
 // Scrolling vertically over the chart should not move the cursor. A click pins it for mouse users.
 let drag=null,pinned=!!plotSelection;
 svg.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   drag={pointer:e.pointerId,index,selection:plotSelection};
   if(svg.hasPointerCapture&&!svg.hasPointerCapture(e.pointerId))svg.setPointerCapture(e.pointerId);
   point(e)
 };
 svg.onpointermove=e=>{
   if(e.pointerId===drag?.pointer)point(e);
   else if(!drag&&!pinned&&e.pointerType==='mouse')point(e,false)
 };
 svg.onpointerleave=()=>{if(!drag&&!pinned)at(data.length,false)};
 svg.onpointerup=e=>{
   if(e.pointerId!==drag?.pointer)return;
   point(e);pinned=true;drag=null
 };
 svg.onpointercancel=e=>{
   if(e.pointerId!==drag?.pointer)return;
   plotSelection=drag.selection;at(drag.index,false);drag=null
 };
 svg.onkeydown=e=>{
   if(e.key==='Enter'){e.preventDefault();legend.querySelector('button')?.click();return}
   if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){
     e.preventDefault();
     pinned=true;at(e.key==='Home'?0:e.key==='End'?data.length:index+(e.key==='ArrowRight'?1:-1))
   }
 };
 const selected=plotSelection&&!plotSelection.start?
   data.findIndex(p=>day?p.day===plotSelection.day:rowKey(a[p.n-1])===plotSelection.id)+1:0;
 if(!selected&&!plotSelection?.start){plotSelection=null;pinned=false}
 at(plotSelection?selected:data.length,false)
}
window.addEventListener('resize',()=>{if(page==='home')drawPlot()});

const tones=['#76e0bb','#89bafa','#c29bfb','#f8c67b','#f995a6','#65d7e3','#aace79','#b3becb','#fb715e','#fe9649','#ffde63','#87e555','#27cdac','#51a7f9','#9082ff','#ee81eb','#ffffff'];
// Existing backups store the palette index. Only change the display order.
const noTone=16;
const toneOrder=[8,9,10,11,12,13,14,15,4,3,6,0,5,1,2,7];
const toneNames=()=>[T('薄荷绿'),T('浅蓝'),T('浅紫'),T('杏黄'),T('粉红'),T('青蓝'),T('豆绿'),T('银灰'),T('珊瑚红'),T('橘色'),T('明黄'),T('亮绿'),T('碧绿'),T('天蓝'),T('蓝紫'),T('洋红'),T('未标记')];
const classes={reg:'常客',fun:'娱乐玩家',unknown:'待观察'};
const defaultBasicTags=['偏紧','偏松','主动','被动','爱跟注','常 limp','常 3-bet','常 Bluff','爱慢打','河牌大注','短码','深码','爱 sqz','iso 宽','前位 limp'];
const customRoles=()=>Array.isArray(db.playerRoles)?db.playerRoles:[];
const roleById=id=>id?customRoles().find(r=>r.id===id):null;
const roleKeyOf=p=>(p?.role&&roleById(p.role))?p.role:p.type;
const roleNameOf=p=>{const r=roleById(p?.role);return r?r.name:T(classes[p.type])};
const roleOptions=()=>[...Object.entries(classes).map(([k,l])=>({key:k,name:T(l),base:k,custom:false})),...customRoles().map(r=>({key:r.id,name:r.name,base:r.base,custom:true}))];
const tagPresets=()=>Array.isArray(db.tagPresets)?db.tagPresets:defaultBasicTags;
const tagLabel=t=>defaultBasicTags.includes(t)?T(t):t;
const fields=['tags','traits','actions','examples'];
const isSeatLabel=name=>/^(?:UTG(?:\+[1-4])?|LJ|HJ|CO|BTN|BU|SB|BB|Hero|Villain(?:\s*\d+)?|V\d+|tôi|mình|đối thủ|người chơi|我|本人|自己|[对對]手\s*\d*|玩家\s*\d*|大[盲忙芒]|小[盲忙]|按[鈕钮]|[庄莊][家位]|[枪槍]口(?:加[一二三四])?|荷官|前位|後位|后位|老外|大叔|[鱼魚]|reg|[娱娛][乐樂]玩家|常客)$/i.test(name.trim());
const playerNameKey=name=>name.trim().toLowerCase();
const personById=id=>db.players.find(p=>p.id===id);
// Keep imports and existing ids exact. Script-insensitive matching is for user input only.
function personByName(name){
 const key=nicknameKey(name),matches=db.players.filter(p=>nicknameKey(p.name)===key);
 if(matches.length===1)return matches[0];
 if(matches.length>1){
   const exact=matches.filter(p=>playerNameKey(p.name)===playerNameKey(name));
   if(exact.length===1)return exact[0]
 }
}
const personAt=s=>s.playerId?personById(s.playerId):null;
const newProfile=(name='',type='reg')=>({id:uid(),name,type,tone:noTone,tags:'',traits:'',actions:'',examples:''});
function profileForRole(name,key){
 const custom=roleById(key);
 if(!custom&&!Object.hasOwn(classes,key))throw Error(T('请检查玩家分类设置'));
 return {...newProfile(name,custom?custom.base:key),...(custom?{role:custom.id}:{}),handNotes:[]}
}
function newPlayerButtons(session=false){
 return roleOptions().map((r,idx)=>btn('＋ '+T('新增为')+esc(r.name),session?'':'newRival:'+r.key,
   idx===0?'primary smallbtn':'outline smallbtn'+(idx===1?' accent':''),
   session?`data-ss-new="${esc(r.key)}"`:'')).join('')
}
function avatarMark(name){
 const label=(name||'').trim();
 const text=/^[小阿]/.test(label)?label.slice(1).trimStart()||label:label;
 return Array.from(text)[0]||'♤'
}
const avatar=p=>`<span class="avatar" style="--ink:${tones[p.tone]}">${esc(avatarMark(p.name))}</span>`;
let personFilter='all',searchText='';

// Enrich only matching source IDs. Never replace local values, hands, or notes.
function labelsToAdd(local,source){
 const sources=new Map(source.map(e=>[e.id,e])),changes=[];
 for(const e of local){
   if(!e.id.startsWith('pbt-'))continue;
   const src=sources.get(e.id);
   if(!src||src.kind!==e.kind||src.line!==e.line)continue;
   const key=e.kind==='transfer'?'shareWith':e.kind==='expense'?'note':null;
   if(key&&!e[key]&&typeof src[key]==='string'&&src[key])changes.push([e,key,src[key]])
 }
 return changes
}
function applyLabels(changes){for(const [e,k,v] of changes)e[k]=v}
function validateSetup(book){
 const s=book.setup;
 if(s==null)return;
 const ids=new Set();
 if((book.draft&&!isQuick(book.draft))||!(s.button===null||valid(s.button)&&s.button<10)||
   !Array.isArray(s.seats)||s.seats.length!==10||s.seats.filter(x=>x.type==='me').length!==1||
   activeCount(s.seats)<2)throw Error();
 for(const x of s.seats){
   if(!['me','reg','fun','unknown','out'].includes(x.type)||x.name!=null&&typeof x.name!=='string')throw Error();
   if(!x.playerId)continue;
   if(['me','out'].includes(x.type)||ids.has(x.playerId))throw Error();
   const p=book.players.find(p=>p.id===x.playerId);
   if(!p){delete x.playerId;if(!x.name)Object.assign(x,anonymous());continue}
   ids.add(p.id);Object.assign(x,{name:p.name,type:p.type})
 }
}
function uniqueNames(players){
 const byName=new Map();
 for(const p of players){
   const key=playerNameKey(p.name);
   byName.set(key,byName.has(key)?null:p)
 }
 return byName
}
function syncOrphanHandPlayers(book){
 const byName=uniqueNames(book.players);
 const hands=[...(book.pokerHands||[]),book.pokerDraft?.positionOnly?null:book.pokerDraft].filter(Boolean);
 for(const h of hands){
   if(!Array.isArray(h.seats))continue;
   for(let i=0;i<h.seats.length;i++){
     const s=h.seats[i];
     if(!s||!TS.inPlay(s)||s.type==='me'||s.playerId||typeof s.name!=='string')continue;
     const raw=s.name.trim();
     if(!raw||isSeatLabel(raw))continue;
     const key=playerNameKey(raw);
     let p=byName.get(key);
     if(p===null)continue; // Same name with distinct profile IDs is ambiguous.
     if(p&&h.seats.some((other,j)=>j!==i&&other?.playerId===p.id))continue;
     if(!p){
       const base=['reg','fun','unknown'].includes(s.type)?s.type:'unknown';
       p={...newProfile(raw,base),handNotes:[]};
       book.players.push(p);byName.set(key,p)
     }
     s.playerId=p.id;s.name=p.name;s.type=p.type;delete s.anonymous;
   }
 }
}
function normalizeBook(book){
 if(book.tagPresets!=null){
   if(!Array.isArray(book.tagPresets)||book.tagPresets.some(t=>typeof t!=='string'||!t.trim()||t.trim().length>32))throw Error(T('请检查常用标签设置'));
   book.tagPresets=[...new Set(book.tagPresets.map(t=>t.trim()))]
 }
 if(book.playerRoles!=null){
   if(!Array.isArray(book.playerRoles)||book.playerRoles.some(r=>!r||typeof r.id!=='string'||!/^[a-z0-9_-]+$/.test(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.trim().length>24||!Object.hasOwn(classes,r.base)))throw Error(T('请检查玩家分类设置'));
   if(new Set(book.playerRoles.map(r=>r.id)).size!==book.playerRoles.length)throw Error(T('重复玩家分类编号'));
   book.playerRoles=book.playerRoles.map(r=>({id:r.id,name:r.name.trim(),base:r.base}))
 }
 const roleIds=new Set((book.playerRoles||[]).map(r=>r.id));
 const legacy=book.version===1;
 book.players=book.players.map(x=>{
   if(legacy&&typeof x==='string'&&x.trim())return newProfile(x.trim());
   if(!x||typeof x.id!=='string'||!/^[a-z0-9-]+$/.test(x.id)||typeof x.name!=='string'||!x.name.trim()||!Object.hasOwn(classes,x.type)||!Number.isInteger(x.tone)||!tones[x.tone]||fields.some(k=>typeof x[k]!=='string'))throw Error(T('请检查玩家档案'));
   if(x.role!=null){
     if(typeof x.role!=='string'||!roleIds.has(x.role))delete x.role;
   }
   if(x.preflopRanges!==undefined&&!PlayerRanges.validRanges(x.preflopRanges))throw Error(T('请检查玩家起手牌范围'));
   if(!x.handNotes)x.handNotes=x.examples?[{day:'',body:x.examples}]:[];
   if(!Array.isArray(x.handNotes)||x.handNotes.some(m=>!m||typeof m.body!=='string'||typeof m.day!=='string'||(m.day&&!/^\d{4}-\d\d-\d\d$/.test(m.day))))throw Error(T('请检查玩家手牌记录'));
   return x
 });
 if(new Set(book.players.map(p=>p.id)).size!==book.players.length)throw Error(T('重复玩家编号'));
 if(legacy){
   const names=uniqueNames(book.players);
   for(const e of [...book.events,book.draft].filter(Boolean))for(const l of e.log||[])for(const s of l.seats||[]){
     if(s.name&&!s.playerId)s.playerId=names.get(playerNameKey(s.name))?.id
   }
 }
 for(const e of book.events){
   
   if(e.kind==='cash'&&e.rawHph==null&&e.hph==null)TS.setPace(e)
 }
 validateSetup(book);HandBook.validate(book);FreeNotes.validate(book);syncOrphanHandPlayers(book);book.version=book.venues?.length?3:2;return book
}
function importReview(events,hands,active,merge=false){
 const refs=new Set([...(merge?db.events:[]),...events].filter(TS.isGame).map(e=>e.id));
 if(active)refs.add(active.id);
 const missing=hands.filter(h=>h?.sessionId&&!refs.has(h.sessionId)).length;
 const conflicts=events.filter(e=>TS.settlementDiff(e).length);
 const warnings=[];
 if(conflicts.length){
   warnings.push(T('{0} 场费用或重购不一致，先保留原总额。',conflicts.length));
   for(const e of conflicts.slice(0,3))warnings.push(`${date(e.start)} · ${fmt(e.stake)} · ${T('账本')} ${signed(e.net)} / ${T('明细')} ${signed(TS.calc(e).net)}`)
 }
 if(missing)warnings.push(T('{0} 手缺少关联牌局，保留原编号，可稍后关联。',missing));
 return warnings.length?`<div class="importWarnings gold">${warnings.map(x=>`<div>${esc(x)}</div>`).join('')}</div>`:''
}
function nameConflicts(players){
 const byId=new Set(db.players.map(p=>p.id)),byName=uniqueNames(db.players);
 const reserved=new Set([...byName.keys(),...players.map(p=>playerNameKey(p.name))]);
 const conflicts=[];
 for(const p of players){
   if(byId.has(p.id))continue;
   const local=byName.get(playerNameKey(p.name));
   if(!byName.has(playerNameKey(p.name)))continue;
   let n=2,name;
   do{
     const suffix=' ('+(n++)+')';
     name=p.name.trim().slice(0,32-suffix.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+suffix
   }while(reserved.has(playerNameKey(name)));
   reserved.add(playerNameKey(name));
   conflicts.push({profile:p,local,name})
 }
 return conflicts
}
function conflictChoices(matches){
 if(!matches.length)return '';
 return `<div class="nameMatches"><b>${T('同名玩家，编号不同')}</b><small>${T('默认分开保存。勾选同一人时只保留本机档案。')}</small>
 ${matches.map(({local,name},i)=>!local?`<small>${T('分开保存为 {0}',esc(name))}</small>`:`<label><input type="checkbox" id="combine${i}"><span>${esc(local.name)} · ${T('同一人')}<small>${T('分开保存为 {0}',esc(name))}</small></span></label>`).join('')}</div>`
}
function mergeProfiles(incoming,records,includeSetup,matches){
 if(incoming.tagPresets?.length){
   if(!Array.isArray(db.tagPresets))db.tagPresets=[...defaultBasicTags];
   for(const t of incoming.tagPresets)if(!db.tagPresets.includes(t))db.tagPresets.push(t)
 }
 const roleMap=new Map();
 if(incoming.playerRoles?.length){
   if(!Array.isArray(db.playerRoles))db.playerRoles=[];
   for(const r of incoming.playerRoles){
     const same=db.playerRoles.find(x=>x.id===r.id||playerNameKey(x.name)===playerNameKey(r.name));
     if(same)roleMap.set(r.id,same.id);
     else{db.playerRoles.push({...r});roleMap.set(r.id,r.id)}
   }
 }
 const map=new Map();
 matches.forEach(({profile,local,name},i)=>{
   if(local&&$('combine'+i).checked)map.set(profile.id,local.id);
   else profile.name=name
 });
 for(const p of incoming.players){
   if(!map.has(p.id)&&!personById(p.id)){
     const copy={...p};
     if(copy.role&&roleMap.has(copy.role))copy.role=roleMap.get(copy.role);
     db.players.push(copy)
   }
 }
 if(includeSetup){
   db.setup=incoming.setup;
   for(const s of db.setup.seats)if(s.playerId)s.playerId=map.get(s.playerId)??s.playerId;
   validateSetup(db)
 }
 HandBook.merge(incoming,map);FreeNotes.merge(incoming,map);
 const relink=s=>{
   if(!s.playerId)return;
   s.playerId=map.get(s.playerId)??s.playerId;
   const p=personAt(s);
   if(p)s.name=p.name
 };
 for(const e of records){
   for(const l of e.log||[])for(const s of l.seats||[])relink(s);
   for(const list of e.seatRoster||[])for(const s of list||[])relink(s);
   for(const h of e.hands||[])for(const obj of [h,...(h.opponents||[])])if(map.has(obj.playerId))obj.playerId=map.get(obj.playerId)
 }
}
function playerList(){
 const frag=nicknameKey(searchText),counts=playerSessionCounts();
 if(personFilter!=='all'&&!Object.hasOwn(classes,personFilter)&&!roleById(personFilter))personFilter='all';
 const matches=db.players.filter(p=>(personFilter==='all'||roleKeyOf(p)===personFilter||p.type===personFilter)&&nicknameKey([p.name,roleNameOf(p),...fields.map(k=>p[k]),displayTags(p.tags),...(p.handNotes||[]).map(m=>m.body),...(p.preflopRanges||[]).map(r=>[r.name,r.tag,r.size].join(' '))].join(' ')).includes(frag));
 return matches.sort((a,b)=>a.name.localeCompare(b.name,I18n.current==='vi'?'vi':'zh')).map(p=>{
   const n=counts.get(p.id)||0;
   return btn(`<div class="row">${avatar(p)}<div class="grow"><b>${esc(p.name)}</b><small>${esc(roleNameOf(p))}　${T('·　同桌')} ${sessionCount(n)}</small></div><span>›</span></div>
   ${p.tags?`<div class="tagList">${tagList(p.tags)}</div>`:''}
   <div class="description">${esc(p.traits||p.actions||p.handNotes?.[0]?.body||T('点开编辑笔记和手牌'))}</div>`,'person:'+p.id,'profileCard')
 }).join('')||`<div class="empty">${db.players.length?T('没有匹配的玩家'):T('还没有玩家。可以在这里建档，或在牌桌上输入昵称。')}</div>`
}
function tagList(tags){return pokerTags(tags).split(/[,，、\n]+/).filter(v=>v.trim()).map(t=>`<span>${esc(tagLabel(t.trim()))}</span>`).join('')}
function playersPage(){return HandBook.playerPage(playerDirectory)}
function playerDirectory(){
 const filters=[['all',T('全部')],...roleOptions().map(r=>[r.key,r.name])];
 return `<div class="spread"><div><h2>${T('玩家库')}　<small>${db.players.length} ${T('人')}</small></h2><small>${T('本机私密笔记')}</small></div>${btn(T('＋ 添加玩家'),'personEdit','primary')}</div>
 <div class="playerSearch">${input('personSearch',T('搜索昵称、标签或笔记'),searchText,'search',`placeholder="${T('输入昵称或打法关键词')}"`)}${seg('personType',personFilter,filters,filters.length>4?'seg hscroll roleFilter':'seg')}</div>
 <div class="profileGrid" id="profileGrid">${playerList()}</div>`
}

const pokerTags=s=>s.replaceAll('常跛入','常 limp').replaceAll('常诈唬','常 Bluff');
const displayTags=tags=>tagNames(pokerTags(tags)).map(tagLabel).join(I18n.latin?', ':'，');
const canonicalTag=t=>defaultBasicTags.find(tag=>T(tag)===t)||t;
const tagNames=s=>[...new Set(s.split(/[,，、\n]+/).map(t=>t.trim()).filter(Boolean))];
let editorDirty=false;
function updateTags(){
 const active=tagNames($('tags').value);
 for(const el of modal.querySelectorAll('[data-tag]')){
  const on=active.includes(el.dataset.tag);
  el.classList.toggle('picked',on);el.setAttribute('aria-pressed',String(on))
 }
}
function tagSectionMarkup(){
 const list=tagPresets();
 return `<div class="spread"><small>${T('常用标签 · 单点选，长按删')}</small>${Array.isArray(db.tagPresets)?btn(T('恢复默认'),'tagReset','sub small'):''}</div>
 <div class="tagPicker" id="tagPicker">${list.map((t,i)=>btn(esc(tagLabel(t)),'tag:'+i,'',`data-tag="${esc(tagLabel(t))}" data-raw="${esc(t)}"`)).join('')}${btn('＋ '+T('新增'),'tagAdd','tagManage')}</div>`
}
function refreshTagSection(){
 const host=$('tagSection');if(!host)return;
 host.innerHTML=tagSectionMarkup();
 updateTags()
}
function roleChoicesMarkup(selected){
 return `<div class="choices roleChoices">${roleOptions().map(r=>`<label${r.custom?` data-role-id="${esc(r.key)}" title="${T('长按可删除自定义分类')}"`:''}><input type="radio" name="ptype" value="${esc(r.key)}" ${selected===r.key?'checked':''}><span>${esc(r.name)}</span></label>`).join('')}${btn('＋ '+T('分类'),'roleAdd','roleAddBtn')}</div>
 ${customRoles().length?`<small class="roleHint">${T('长按自定义分类可删除')}</small>`:''}`
}
function refreshRoleChoices(selected){
 const wrap=modal.querySelector('.roleChoicesWrap');
 if(!wrap)return;
 const cur=selected||modal.querySelector('[name="ptype"]:checked')?.value||'reg';
 const validKey=roleOptions().some(r=>r.key===cur)?cur:'reg';
 wrap.innerHTML=roleChoicesMarkup(validKey)
}
function openAddTag(){
 aux.innerHTML=`<div class="stack">
  <div class="spread"><h2>${T('新增常用标签')}</h2>${btn(T('取消'),'auxClose','sub')}</div>
  ${input('newTagName',T('标签名称'),'','text',`required maxlength="20" placeholder="${T('例如：爱 sqz、河牌偏实')}"`)}
  <small>${T('加入后可直接勾选，长按标签可从常用库移除。')}</small>
  <small id="auxErr" class="neg" role="alert"></small>
  <button type="button" id="saveNewTag" class="primary full">${T('加入常用标签')}</button>
 </div>`;
 const box=aux.firstElementChild;
 aux.addEventListener('close',()=>box.remove(),{once:true});
 aux.showModal();
 const field=$('newTagName'),err=$('auxErr');field.focus();
 const commit=()=>{
   err.textContent='';
   const raw=field.value.trim();
   if(!raw){err.textContent=T('请输入标签名称');return}
   if(raw.length>20){err.textContent=T('标签最多 20 字');return}
   if(tagNames(raw).length!==1||tagNames(raw)[0]!==raw){err.textContent=T('标签里不能有逗号或顿号');return}
   const canon=canonicalTag(raw),list=[...tagPresets()];
   try{
     if(!list.some(x=>x.toLowerCase()===canon.toLowerCase()))change(()=>{db.tagPresets=[...list,canon]})
   }catch(e){err.textContent=e.message;return}
   const shown=tagLabel(canon),cur=tagNames($('tags').value);
   if(!cur.includes(shown)){
     $('tags').value=[...cur,shown].join(I18n.latin?', ':'，');
     editorDirty=true
   }
   aux.close();refreshTagSection()
 };
 $('saveNewTag').onclick=commit;
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit()}}
}
function openAddRole(){
 aux.innerHTML=`<div class="stack">
  <div class="spread"><h2>${T('新增玩家分类')}</h2>${btn(T('取消'),'auxClose','sub')}</div>
  ${input('newRoleName',T('分类名称'),'','text',`required maxlength="16" placeholder="${T('例如：老板、上班族')}"`)}
  <div><small>${T('统计归属（用于牌桌计数与分析）')}</small>
   <div class="choices baseChoices">
    <label><input type="radio" name="roleBase" value="fun" checked><span>${T('归属娱乐玩家')}</span></label>
    <label><input type="radio" name="roleBase" value="reg"><span>${T('归属常客')}</span></label>
    <label><input type="radio" name="roleBase" value="unknown"><span>${T('独立不计入')}</span></label>
   </div>
  </div>
  <small id="auxErr" class="neg" role="alert"></small>
  <button type="button" id="saveNewRole" class="primary full">${T('添加分类')}</button>
 </div>`;
 const box=aux.firstElementChild;
 aux.addEventListener('close',()=>box.remove(),{once:true});
 aux.showModal();
 const field=$('newRoleName'),err=$('auxErr');field.focus();
 const commit=()=>{
   err.textContent='';
   const name=field.value.trim();
   if(!name){err.textContent=T('请输入分类名称');return}
   if(roleOptions().some(r=>playerNameKey(r.name)===playerNameKey(name))){err.textContent=T('该分类名称已存在');return}
   const base=aux.querySelector('[name="roleBase"]:checked').value;
   const role={id:'r_'+uid(),name,base};
   try{change(()=>{db.playerRoles=[...customRoles(),role]})}
   catch(e){err.textContent=e.message;return}
   editorDirty=true;
   aux.close();
   refreshRoleChoices(role.id);
   if(page==='players')render()
 };
 $('saveNewRole').onclick=commit;
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commit()}}
}
async function removePresetTag(raw){
 const shown=tagLabel(raw);
 if(!await ask(T('移除常用标签？'),T('将「{0}」从常用标签库移除。已保存玩家身上的标签不会受影响。',shown),T('移除'),true))return;
 const next=tagPresets().filter(t=>t!==raw);
 change(()=>{db.tagPresets=next});
 refreshTagSection()
}
async function removeCustomRole(id){
 const r=roleById(id);if(!r)return;
 if(!await ask(T('删除自定义分类？'),T('将删除分类「{0}」。该分类下已有玩家会保留，并归回「{1}」。',r.name,T(classes[r.base])),T('删除分类'),true))return;
 change(()=>{
   db.playerRoles=customRoles().filter(x=>x.id!==id);
   for(const p of db.players)if(p.role===id)delete p.role
 });
 if(personFilter===id)personFilter='all';
 refreshRoleChoices(r.base);
 if(page==='players')render()
}
function noteRow(item){
 return `<div class="handMemo"><div class="spread">${dateField('memoDay'+uid(),T('手牌日期'),item.day,true)}${btn(T('移除'),'removeMemo','sub small neg')}</div><textarea rows="3" aria-label="${T('手牌记录')}" placeholder="${T('位置、手牌、下注过程或印象…')}">${esc(item.body)}</textarea></div>`
}
function profileOptions(data){
 const names=toneNames(),selected=roleKeyOf(data);
 const swatch=i=>`<label style="--ink:${tones[i]}" title="${names[i]}"><input name="tone" type="radio" value="${i}" aria-label="${names[i]}" ${data.tone===i?'checked':''}><span></span>${i===noTone?names[i]:''}</label>`;
 return `<div class="roleChoicesWrap">${roleChoicesMarkup(selected)}</div>
 <div><div class="spread"><small>${T('标记颜色')}</small><div class="colors noTone">${swatch(noTone)}</div></div>
 <div class="colors palette">${toneOrder.map(swatch).join('')}</div></div>`
}
function profileValues(value,id){
 const name=value.trim();
 if(!name)throw Error(T('请输入昵称'));
 const same=personByName(name);
 if(same&&same.id!==id)throw Error(T('该昵称已使用，请更换昵称'));
 const picked=modal.querySelector('[name="ptype"]:checked').value,tone=+modal.querySelector('[name="tone"]:checked').value;
 const custom=roleById(picked);
 return custom?{name,type:custom.base,role:custom.id,tone}:{name,type:picked,role:null,tone}
}
// One draft per player editor. A zero is an estimate, not a sighting.
// Store the hand notation rather than the grid index so reordering the UI is safe.
const PlayerRanges=(()=>{
 const labels=new Set(Holdem.cells.map(c=>c.label)),limit=999999;
 const presets=['Limp','Open','ISO','3-bet','Squeeze','4-bet'];
 const undo=[];
 let priorExclusions=new Set(),sliding=null;
 let items=[],active=-1,tool='select',share=100,draftRange=null,initial;
 // `weights` lists only hands filled below 100%. Releases before 1.0.15 keep it without reading it,
 // so a name whose hand is gone is ignored here and dropped when the range is next edited.
 const weightOf=(r,k)=>Object.hasOwn(r.hands,k)&&r.weights?.[k]||100;
 const setWeight=(r,k,n)=>{delete r.weights[k];if(n<100)r.weights[k]=n};
 function validRanges(list){
   return Array.isArray(list)&&list.every(r=>r&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=40&&
     typeof r.tag==='string'&&r.tag.length<=24&&typeof r.size==='string'&&r.size.length<=32&&
     r.hands&&typeof r.hands==='object'&&!Array.isArray(r.hands)&&
     Object.entries(r.hands).every(([k,n])=>labels.has(k)&&Number.isInteger(n)&&n>=0&&n<=limit)&&
     (r.weights===undefined||r.weights&&typeof r.weights==='object'&&!Array.isArray(r.weights)&&
       Object.entries(r.weights).every(([k,n])=>labels.has(k)&&typeof n==='number'&&n>0&&n<100))&&
     (r.excluded===undefined||Array.isArray(r.excluded)&&new Set(r.excluded).size===r.excluded.length&&
       r.excluded.every(k=>labels.has(k)&&!Object.hasOwn(r.hands,k))))
 }
 function stats(r){
   const cells=Holdem.cells.filter(c=>Object.hasOwn(r.hands,c.label)),whole=Holdem.size(cells.map(c=>c.i));
   const combos=sum(cells,c=>c.combos.length*weightOf(r,c.label)/100),seen=sum(Object.values(r.hands),n=>n);
   return {pct:(combos/13.26).toFixed(1)+'%',combos,whole,seen}
 }
 const gridLines=Array.from({length:12},(_,i)=>`M${i+1} 0v13M0 ${i+1}h13`).join('');
 function summary(r,i){
   const {pct,seen}=stats(r);
   const map=Holdem.cells.map(({label:k,i:j})=>{
     const color=r.hands[k]?'var(--accent)':r.hands[k]===0?'var(--blue)':r.excluded?.includes(k)?'var(--red)':'';
     const h=weightOf(r,k)/100;
     return color?`<rect x="${j%13}" y="${+(Math.floor(j/13)+1-h).toFixed(2)}" width="1" height="${h}" fill="${color}"/>`:''
   }).join('');
   return btn(`<svg viewBox="0 0 13 13" aria-hidden="true"><path d="M0 0L13 13" stroke="var(--dim)" opacity=".35" stroke-width=".7"/>${map}<path d="${gridLines}" stroke="var(--panel)" stroke-width=".22" opacity=".65"/></svg><strong>${esc(r.name)}</strong>
   ${r.tag||r.size?`<small>${esc([r.tag,r.size].filter(Boolean).join(' · '))}</small>`:''}
   <small>${pct} · ${T('出现 {0} 次',fmt(seen))}</small>`,'pr:open:'+i,'rangeRow')
 }
 function draw(){
   $('profileRanges').innerHTML=`<div class="spread"><h3>${T('起手牌范围')}</h3>${btn(T('＋ 范围'),'pr:new','outline smallbtn accent')}</div>`+
     (items.length?`<div class="prTiles">${items.map(summary).join('')}</div>`:'')
 }
 function panel(r){
   return `<div id="rangeEditor">
   <div class="spread prHead">${btn(T('取消'),'pr:cancel','sub smallbtn')}<h2 id="auxTitle">${T('起手牌范围')}</h2>${btn(T('套用'),'pr:done','primary smallbtn')}</div>
   <div class="prName">${input('prName',T('范围名称'),r.name,'text',`maxlength="40" placeholder="${T('例如：前位 Limp')}"`)}
   ${active<0?'':btn(T('移除'),'pr:remove','sub neg small')}</div>
   <div class="two">${input('prTag',T('范围标签'),r.tag,'text','maxlength="24" placeholder="Limp / ISO"')}
   ${input('prSize',T('下注尺寸'),r.size,'text','maxlength="32" placeholder="3 BB / 1,800"')}</div>
   <div class="prTags">${presets.map((t,i)=>btn(t,'pr:tag:'+i,'outline')).join('')}</div>
   <div class="seg prTools">${[['select','圈选范围'],['exclude','排除'],['add','出现 +1'],['minus','次数 −1']].map(([k,t])=>btn(T(t),'pr:tool:'+k,'')).join('')}</div>
   <label id="prSlider"><span id="prDirection"></span><input type="range" id="prSlide" min="0" max="100" step="0.5" value="0"></label>
   <div class="spread prTotals"><b id="prTotals"></b><small id="prSeen"></small>${btn('↶ '+T('撤回'),'pr:undo','sub smallbtn','id="prUndo" disabled')}</div>
   <div id="prShares">${Odds.shareBar(share,'data-do="pr:share:','prShare')}</div>
   <div id="prGrid" class="odGrid matrix">${Holdem.cells.map(c=>btn(c.label,'pr:cell:'+c.i,c.pair?'pair':c.suited?'suited':'off')).join('')}</div>
   <div class="prLegend"><i></i>${T('推测')}<i></i>${T('已出现')}<i></i>${T('排除')}</div>
   <small id="prHint" role="status"></small>
   </div>`
 }
 function paint(i){
   const label=Holdem.cells[i].label,n=draftRange.hands[label],b=$('prGrid').children[i];
   const out=draftRange.excluded.includes(label),w=weightOf(draftRange,label),part=w<100;
   b.classList.toggle('part',part);b.style.setProperty('--w',w+'%');
   b.classList.toggle('excluded',out);
   b.classList.toggle('chosen',n!=null);
   b.classList.toggle('seen',n>0);
   b.setAttribute('aria-pressed',String(tool==='exclude'?out:n!=null));
   b.setAttribute('aria-label',label+(out?' · '+T('排除'):n==null?'':' · '+(n?T('出现 {0} 次',n):T('推测')))+(part?' · '+w+'%':''));
   b.innerHTML=label+(n?`<small>×${n>99?'99+':n}</small>`:part?`<small>${w}%</small>`:'')
 }
 function update(i){
   const r=draftRange,{combos,whole,seen}=stats(r);
   const count=tool==='exclude'?Holdem.size(Holdem.cells.filter(c=>r.excluded.includes(c.label)).map(c=>c.i)):combos;
   const pct=(count/13.26).toFixed(1);
   const total=pct+'% · '+Odds.combos(count)+' '+T('组合');
   $('prTotals').textContent=total;
   $('prSeen').textContent=T('出现 {0} 次',fmt(seen));
   // The slider stands for how many hands are in, whatever their share.
   if(!sliding)$('prSlide').value=tool==='exclude'?pct:(whole/13.26).toFixed(1);
   $('prSlide').setAttribute('aria-valuetext',total);
   if(i==null)return;
   const label=Holdem.cells[i].label,n=r.hands[label];
   $('prHint').textContent=label+' · '+(r.excluded.includes(label)?T('排除'):n==null?T('已移出范围'):n?T('出现 {0} 次',fmt(n)):T('推测'))+(n!=null&&weightOf(r,label)<100?' · '+weightOf(r,label)+'%':'');
   paint(i)
 }
 function selectTool(key){
   tool=key;sliding=null;
   $('prSlider').hidden=key!=='select'&&key!=='exclude';
   $('prShares').hidden=key!=='select';
   $('rangeEditor').dataset.tool=key;
   $('prDirection').textContent=key==='exclude'?T('由弱到强'):T('由强到弱');
   for(const b of $('rangeEditor').querySelectorAll('.prTools button')){
     const chosen=b.dataset.do==='pr:tool:'+key;
     b.classList.toggle('on',chosen);b.setAttribute('aria-pressed',String(chosen))
   }
   $('prGrid').classList.toggle('painting',key==='select'||key==='exclude');
   Holdem.cells.forEach(c=>paint(c.i));
   update();
   $('prHint').textContent=T(key==='select'?'先选比例，再点按或滑动圈选，不计次数':key==='exclude'?'滑动排除，再涂一次清除。保留已出现的牌。':key==='add'?'每点一次记录一次出现':'点牌扣回一次，归零后保留推测')
 }
 function syncTag(){
   for(const b of $('rangeEditor').querySelectorAll('.prTags button'))
     b.setAttribute('aria-pressed',String(b.textContent.toLowerCase()===$('prTag').value.trim().toLowerCase()))
 }
 function rememberRange(){
   if(undo.length>=60)undo.shift();
   undo.push({hands:{...draftRange.hands},weights:{...draftRange.weights},excluded:[...draftRange.excluded],prior:new Set(priorExclusions)});$('prUndo').disabled=false
 }
 function bindSlider(slider){
   // Rebuild from the start of this gesture, so dragging back restores
   // opposite marks temporarily covered by the thumb. One drag, one undo.
   slider.oninput=()=>{
     if(tool!=='select'&&tool!=='exclude')return;
     const r=draftRange,exclude=tool==='exclude';
     if(!sliding){
       rememberRange();
       sliding=undo.at(-1)
     }
     const base=sliding;
     const seen=new Set(Holdem.cells.filter(c=>base.hands[c.label]>0).map(c=>c.i));
     const picked=new Set(Holdem.preset(+slider.value,{exclude,seen}).map(i=>Holdem.cells[i].label));
     const hands=exclude?{...base.hands}:{},weights=exclude?{...base.weights}:{};
     const excluded=exclude?[...picked]:base.excluded.filter(k=>!picked.has(k));
     for(const k of picked){
       if(exclude){delete hands[k];delete weights[k];continue}
       // Hands already in keep their share. Only the ones the slider adds take the chosen share.
       const had=Object.hasOwn(base.hands,k),w=had?weightOf(base,k):share;
       if(!w){if(base.excluded.includes(k))excluded.push(k);continue}
       hands[k]=base.hands[k]||0;if(w<100)weights[k]=w
     }
     const changed=Holdem.cells.filter(({label:k})=>r.hands[k]!==hands[k]||r.weights[k]!==weights[k]||r.excluded.includes(k)!==excluded.includes(k));
     r.hands=hands;r.weights=weights;r.excluded=excluded;
     for(const c of changed)paint(c.i);
     update();
     $('prHint').textContent=T('按组合占比填入，保留已出现的牌')
   };
   slider.onchange=slider.onblur=slider.onpointercancel=()=>{
     if(!sliding)return;
     sliding=null;
     // Keep keyboard increments even when the nearest whole hand is unchanged.
     const input=+slider.value;
     update();
     if(Math.abs(input-slider.value)<=0.5)slider.value=input
   }
 }
 function brush(i,erase){
   const label=Holdem.cells[i].label,r=draftRange;
   if(tool==='select'&&!share)erase=true;
   if(r.hands[label]>0){
     // A sighting stays counted. Its share may still change.
     if(tool==='select'&&!erase&&weightOf(r,label)!==share){setWeight(r,label,share);update(i)}
     else $('prHint').textContent=label+' · '+T('已出现，保留次数');
     return
   }
   if(erase){
     if(tool==='select'){delete r.hands[label];delete r.weights[label]}
     else r.excluded=r.excluded.filter(k=>k!==label)
   }else if(tool==='select'){
     r.excluded=r.excluded.filter(k=>k!==label);r.hands[label]=0;setWeight(r,label,share)
   }else{
     delete r.hands[label];delete r.weights[label];if(!r.excluded.includes(label))r.excluded.push(label)
   }
   update(i)
 }
 function marked(i){
   const k=Holdem.cells[i].label;
   return tool==='exclude'?draftRange.excluded.includes(k):draftRange.hands[k]===0&&(!share||weightOf(draftRange,k)===share)
 }
 // A drag only paints estimates. Counts change exclusively on a discrete click.
 function bindBrush(grid){
   let stroke=null,dragged=false;
   const index=b=>b?.closest('#prGrid button')?.dataset.do.split(':')[2];
   grid.onpointerdown=e=>{
     const i=index(e.target);dragged=false;
     if(i==null||!e.isPrimary||e.button||!grid.classList.contains('painting'))return;
     stroke={id:e.pointerId,i:+i,erase:marked(+i),x:e.clientX,y:e.clientY,top:aux.scrollTop,touch:e.pointerType==="touch"}
   };
   grid.onpointermove=e=>{
     if(!stroke||stroke.id!==e.pointerId)return;
     if(!e.buttons){stroke=null;return}
     if(stroke.scroll){aux.scrollTop=stroke.top+stroke.y-e.clientY;return}
     const to=index(document.elementFromPoint(e.clientX,e.clientY));
     if(to==null||+to===stroke.i)return;
     if(!dragged&&stroke.touch&&Math.abs(e.clientY-stroke.y)>Math.abs(e.clientX-stroke.x)*1.3&&aux.scrollHeight>aux.clientHeight){
        dragged=true;stroke.scroll=true;grid.setPointerCapture(e.pointerId)
      }
      if(stroke.scroll){aux.scrollTop=stroke.top+stroke.y-e.clientY;return}
      if(!dragged){dragged=true;rememberRange();grid.setPointerCapture(e.pointerId);brush(stroke.i,stroke.erase)}
     const x=stroke.i%13,y=Math.floor(stroke.i/13),dx=to%13-x,dy=Math.floor(to/13)-y,steps=Math.max(Math.abs(dx),Math.abs(dy));
     for(let j=1;j<=steps;j++)brush(Math.round(y+dy*j/steps)*13+Math.round(x+dx*j/steps),stroke.erase);
     stroke.i=+to
   };
   grid.onpointerup=grid.onpointercancel=()=>{stroke=null};
   // Moving implicit touch capture from a cell to the grid fires 'lost' on the cell.
   grid.onlostpointercapture=e=>{if(e.target===grid)stroke=null};
   grid.addEventListener('click',e=>{if(dragged&&e.detail){e.stopPropagation();dragged=false}},true)
 }
 function open(i){
   active=i;
   const r=draftRange=i<0?{name:'',tag:'',size:'',hands:{}}:clone(items[i]);
   undo.length=0;priorExclusions.clear();r.excluded??=[];share=100;
   r.weights=Object.fromEntries(Object.entries(r.weights||{}).filter(([k])=>Object.hasOwn(r.hands,k)));
   initial=JSON.stringify(r);
   aux.innerHTML=panel(r);
   const editor=$('rangeEditor');
   aux.addEventListener('close',()=>{if(draftRange===r)draftRange=null;editor.remove()},{once:true});
   for(const [id,k] of [['prName','name'],['prTag','tag'],['prSize','size']]){
     $(id).oninput=()=>{r[k]=$(id).value;$(id).setCustomValidity('');if(k==='tag')syncTag()}
   }
   $('prShare').oninput=()=>{share=Odds.typedShare($('prShare'))};
   syncTag();selectTool('select');bindSlider($('prSlide'));bindBrush($('prGrid'));
   aux.showModal();aux.scrollTop=0
 }
 function close(){
   draftRange=null;aux.close()
 }
 async function cancel(){
   if(!draftRange||JSON.stringify(draftRange)===initial||await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))close()
 }
 async function handle(cmd,key){
   const r=draftRange,i=Number(key);
   if(cmd==='new'||cmd==='open')return open(cmd==='new'?-1:i);
   if(!r)return;
   if(cmd==='cancel')return cancel();
   if(cmd==='undo'){
     if(undo.length){const {prior,...previous}=undo.pop();priorExclusions=prior;Object.assign(r,previous);selectTool(tool);$('prUndo').disabled=!undo.length}
     return
   }
   if(cmd==='done'){
     if(!r.name.trim()){$('prName').focus();$('prName').setCustomValidity(T('请填写范围名称'));$('prName').reportValidity();return}
     if(initial!==JSON.stringify(r)){
       for(const k of ['name','tag','size'])r[k]=r[k].trim();
       if(!r.excluded.length)delete r.excluded;
       if(!Object.keys(r.weights).length)delete r.weights;
       if(active<0)items.push(r);else items[active]=r;
       editorDirty=true;draw()
     }
     close();return
   }
   if(cmd==='tool')return selectTool(key);
   if(cmd==='share'){share=i;return Odds.showShare($('prShares'),share)}
   if(cmd==='tag'){
     $('prTag').value=r.tag===presets[i]?'':presets[i];
     $('prTag').dispatchEvent(new Event('input',{bubbles:true}));return
   }
   if(cmd==='remove'){
     if(active<0||!await ask(T('移除范围？'),T('保存玩家后生效。'),T('移除'),true))return;
     items.splice(active,1);editorDirty=true;draw();close();return
   }
   if(cmd!=='cell')return;
   const label=Holdem.cells[i].label,n=r.hands[label];
   if(tool==='select'||tool==='exclude'){
     if(!n||tool==='select'&&share&&weightOf(r,label)!==share)rememberRange();
     return brush(i,marked(i))
   }
   if(tool==='add'?n!==limit:!!n)rememberRange();
   if(tool==='add'){
     if(n===limit)return;
     if(r.excluded.includes(label))priorExclusions.add(label);
     r.excluded=r.excluded.filter(k=>k!==label);r.hands[label]=(n||0)+1
   }else{
     if(!n){$('prHint').textContent=label+' · '+T('出现 {0} 次',0);return}
     if(n===1&&priorExclusions.delete(label)){delete r.hands[label];delete r.weights[label];r.excluded.push(label)}
     else r.hands[label]=n-1
   }
   update(i)
 }
 return {validRanges,handle,cancel,editing:()=>!!draftRange,read:()=>items,mount:p=>{items=clone(p.preflopRanges||[]);draw()}}
})();
function editPerson(p,seat=null){
 Usage.begin('profile');
 const data=p||newProfile();
 const records=[...games(),draft()].filter(Boolean).sort((a,b)=>b.start.localeCompare(a.start));
 const stored=records.flatMap(e=>(e.hands||[]).filter(h=>rivals(h).some(r=>r.playerId===data.id)).map(h=>({h,e})));
 const examples=data.handNotes||[];
 const draftText=[data.traits,data.actions].filter(Boolean).join('\n\n');
 editorDirty=false;
 modal.innerHTML=`<div class="stack" id="playerEditor">
 <div class="editHead spread">${btn(T('返回'),'close','sub')}<h2>${p?T('编辑玩家'):T('添加玩家')}</h2>${btn(T('保存'),'personSave:'+(p?.id||''),'primary smallbtn')}</div>
 <div id="err" role="alert"></div>
 ${seat!=null?`<div class="spread seatEditor"><small>${seat+1} ${T('号座位 ·')} ${esc(seatName(seated()[seat]))}</small>${btn(T('管理座位 ›'),'manage:'+seat,'sub small accent')}</div>`:''}
 <div class="row">${avatar(data)}${input('personName',T('昵称'),data.name,'text',`required maxlength="32" placeholder="${T('牌桌上用的名字')}"`)}</div>
 ${profileOptions(data)}
 <div><div id="tagSection">${tagSectionMarkup()}</div>
 <input id="tags" aria-label="${T('已选和自定义标签')}" value="${esc(displayTags(data.tags))}" placeholder="${T('也可以自填，用逗号分隔')}"></div>
 <div id="profileRanges"></div>
 <label>${T('随手记')}<textarea rows="7" id="traits" placeholder="${T('想到什么就写在这里…')}">${esc(draftText)}</textarea></label>
 <div class="spread"><h3>${T('手牌记录')}</h3><div class="row">${btn(T('＋ 添加笔记'),'addMemo','sub smallbtn')+
 (p&&page==='players'?btn(T(db.pokerDraft?'继续草稿':'＋ 记一手'),'hb:profile:'+p.id,'outline smallbtn accent'):'')}</div></div>
 <div id="memos" class="stack">${examples.map(noteRow).join('')}</div>
 ${p?HandBook.linked(p.id):''}
 ${stored.length?`<h3 class="orange">${T('关联的跑马 ·')} ${handCount(stored.length)}</h3>`+stored.map(({h,e})=>`<small>${date(e.start)} · ${esc(e.venueId?nameOf(e):e.kind==='plo'?ploName(e):e.stake)}</small>`+handRows({...e,hands:[h]})).join(''):''}
 ${p?btn(T('删除玩家'),'personDelete:'+p.id,'sub neg'):''}</div>`;
 if(!modal.open)modal.showModal();
 PlayerRanges.mount(data);
 modal.scrollTop=0;document.activeElement?.blur();updateTags()
}
// A payout typed in the details but not confirmed yet. It survives a redraw of the same session.
let typedPayout=null;
async function closeSheet(){
 const paid=$('actualCash');
 if(paid&&paid.value!==paid.defaultValue&&!await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))return;
 if(paid)typedPayout=null;
 const returnToMove=$('seatPool')?.returnToMove;
 if(returnToMove)return returnToMove();
 const parent=modal.querySelector('.sheetHead')?.plotParent;
 if(parent)return openPlotDay(parent.day,parent.top);
 if($('freeNote')||$('freeView'))return FreeNotes.close();
 if($('handChat')&&!await HandText.leave())return;
 if($('runCards')){
   const edit=runout.edit;
   if(runValues()!==runout.initial&&!await (edit?
     ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true):
     ask(T('放弃这手 All-in？'),T('已选的牌、码量和备注尚未记录。'),T('放弃这手'),true)))return;
   Usage.finish('equity','left');
   if(edit)return returnFromRun(edit)
 }
 if(modal.querySelector('#playerEditor')&&editorDirty&&!await ask(T('放弃玩家修改？'),T('尚未保存的玩家资料和范围将丢失。'),T('放弃修改'),true))return;
 const ret=modal.querySelector('#playerEditor')?personReturn:null;
 if(ret)personReturn=null;
 if($('vForm')?.dataset.dirty&&!await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))return;
 if(modal.querySelector('#value,#tGame,#nickname,#livefee,#plan,#lap,#seatedAt')){
   const picker=modal.querySelector('.gradePicker');
   const changed=(picker&&picker.dataset.value!==picker.dataset.initial)||[...modal.querySelectorAll('input,textarea,select')].some(el=>
     el.type==='radio'?el.checked!==el.defaultChecked:el.value!==(el.dataset.initial??el.defaultValue));
   if(changed&&!await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))return
 }
 if($('playerEditor'))Usage.finish('profile','left');
 if(ret?.evId){const ev=db.events.find(x=>x.id===ret.evId);if(ev){detail(ev);if(ret.top!=null)modal.scrollTop=ret.top;return}}
 modal.close()
}
modal.addEventListener('cancel',ev=>{ev.preventDefault();closeSheet()});
aux.addEventListener('cancel',ev=>{if(PlayerRanges.editing()){ev.preventDefault();PlayerRanges.cancel()}});
// Native <dialog> delivers backdrop taps to the dialog itself. Require both
// endpoints outside so a scroll or a tap on padding never dismisses a sheet.
for(const layer of [modal,aux,$('odds'),decision]){
 let outside=false;
 const backdrop=e=>{
   if(e.target!==layer)return false;
   const rect=layer.getBoundingClientRect();
   return e.clientY<rect.top||e.clientY>rect.bottom||e.clientX<rect.left||e.clientX>rect.right
 };
 layer.addEventListener('pointerdown',e=>{outside=e.isPrimary&&e.button===0&&backdrop(e)});
 layer.addEventListener('pointercancel',()=>{outside=false});
 layer.addEventListener('click',e=>{
   const dismiss=outside&&backdrop(e);
   outside=false;
   if(!dismiss)return;
   Usage.note('backdrop');
   e.preventDefault();e.stopPropagation();
   if(layer===decision)$('decline').click();
   else if(layer===modal)closeSheet();
   else if(layer===aux&&PlayerRanges.editing())PlayerRanges.cancel();
   else layer.close()
 })
}
modal.addEventListener('focusin',ev=>{
 if(ev.target.id==='actualCash')ev.target.select();
 if(ev.target.matches('.runBody input'))(ev.target.closest('label')||ev.target).scrollIntoView({block:'nearest'})
});
modal.addEventListener('input',ev=>{
 if(ev.target.matches('.runBody input')){
   const field=ev.target;
   if(field.dataset.chip){
     const {chip,seat}=field.dataset;
     if(chip==='dead')runout.dead=field.value;
     else runout.rows[+seat][chip]=field.value;
     if(runout.manual==='legacy')runout.manual=false;
     syncStacks();return
   }
   if(ev.target.dataset.side!=null)runout.sides[+ev.target.dataset.side].amount=ev.target.value;
   runQuote();return
 }
 if(ev.target.id==='actualCash'){
   const e=db.events.find(x=>x.id===ev.target.dataset.id),cash=ev.target.valueAsNumber;
   typedPayout={id:e.id,value:ev.target.value};
   $('actualPreview').innerHTML=confirmationPreview(e,cash);
   syncAdjust('actualCash');
   ev.target.setAttribute('aria-invalid',String(!valid(cash)));
   modal.querySelector('.confirmFields button').disabled=!valid(cash);
   return
 }
 if(ev.target.id==='nickname'){refreshSeatChoices();return}
 if(!ev.target.closest('#playerEditor'))return;
 editorDirty=true;
 if(ev.target.id==='tags')updateTags();
 const a=modal.querySelector('.avatar');
 if(ev.target.name==='tone')a.style.setProperty('--ink',tones[ev.target.value]);
 if(ev.target.id==='personName')a.textContent=avatarMark(ev.target.value)
});
function savePerson(id){
 const p=id?personById(id):newProfile();
 const {name,type,role,tone}=profileValues($('personName').value,p.id);
 const ranges=PlayerRanges.read();
 change(()=>{
   Object.assign(p,{name,type,tone});
   if(role)p.role=role;else delete p.role;
   p.tags=tagNames($('tags').value).map(canonicalTag).join('，');p.traits=$('traits').value.trim();
   if(ranges.length)p.preflopRanges=ranges;else delete p.preflopRanges;
   p.actions='';p.examples='';
   p.handNotes=[...modal.querySelectorAll('.handMemo')].map(el=>({day:el.querySelector('input').value,body:el.querySelector('textarea').value.trim()})).filter(m=>m.body);
   if(!id)db.players.push(p);
   const pending=db.setup?.seats.find(s=>s.playerId===p.id);
   if(pending)Object.assign(pending,{name,type});
   for(const h of [...(db.pokerHands||[]),db.pokerDraft].filter(Boolean)){
     for(const s of h.seats||[])if(s.playerId===p.id)Object.assign(s,{name,type})
   }
   for(const e of [...db.events,draft()].filter(Boolean)){
     for(const list of e.seatRoster||[])for(const s of list||[])if(s.playerId===p.id)Object.assign(s,{name,type})
   }
   if(draft()&&!isQuick(draft())){
     const seats=clone(seated());
     const s=seats.find(x=>x.playerId===p.id);
     if(s&&(s.name!==name||(s.type==='away'?s.before:s.type)!==type)){
       s.name=name;if(s.type==='away')s.before=type;else s.type=type;
       draft().log.push({type:'seat',seats,at:Date.now(),title:'更新玩家 · '+name})
     }
   }
 });
 HandBook.syncPlayer(p);
 Usage.finish('profile');
 const ret=personReturn;personReturn=null;
 searchText='';personFilter='all';
 if(ret?.evId){const ev=db.events.find(x=>x.id===ret.evId);render();if(ev){detail(ev);if(ret.top!=null)modal.scrollTop=ret.top}else modal.close()}
 else if(page==='notebook'||page==='stats'||page==='list'){modal.close();render()}
 else if(page==='table')go('table');
 else HandBook.showPlayers();
 toast(`${T('已保存')} `+name)
}

function lineup(e,type){
 const hasLogTagged=!!e.log?.some(x=>x.seats?.some(s=>s.type==='reg'||s.type==='fun'));
 if(Array.isArray(e.seatRoster)&&e.seatRoster.length===10&&(!isLiveTrackedLog(e)||!hasLogTagged)){
   const lists=sessionSeatLists(e);
   let tagged=0,matched=0;
   for(const list of lists){
     if(!list.length)continue;
     tagged+=list.filter(s=>s.type==='reg'||s.type==='fun').length/list.length;
     matched+=list.filter(s=>s.type===type).length/list.length
   }
   return tagged>=.5?matched:null
 }
 // A player classified after the session counts by the current profile.
 const now=s=>TS.inPlay(s)?personAt(s)?.type||s.type:s.type;
 if(!e.log?.some(x=>x.seats?.some(s=>['reg','fun'].includes(now(s)))))return null;
 const tagged=TS.meanCount(e.log,ms(e.start),ms(e.end),s=>['reg','fun'].includes(now(s)));
 if(tagged==null||tagged<.5)return null;
 return TS.meanCount(e.log,ms(e.start),ms(e.end),s=>now(s)===type);
}
function companions(a){
 const players=new Map();
 const statFor=(name,id,estimated)=>{
  const key=id?'id:'+id:'n:'+playerNameKey(name);
  if(!players.has(key))players.set(key,{id,name,mins:0,count:0,right:0,left:0});
  const g=players.get(key);
  if(estimated)g.estimated=true;
  return g
 };
 for(const e of a){
  const hasRoster=Array.isArray(e.seatRoster)&&e.seatRoster.length===10;
  if(!e.log?.length&&!hasRoster)continue;
  const seen=new Set(),live=isLiveTrackedLog(e);
  const lists=hasRoster?sessionSeatLists(e):null;
  const allowed=lists?new Set(lists.flat().map(sessionSeatKey).filter(Boolean)):null;
  if(e.log?.length&&(live||!hasRoster)){
   const log=e.log,finish=ms(e.end),times=log.filter(x=>x.seats);
   times.forEach((x,j)=>{
    const mins=(Math.min(finish,times[j+1]?.at??finish)-Math.max(ms(e.start),x.at))/60000;
    if(mins<=0)return;
    const active=x.seats.filter(s=>!['out','away'].includes(s.type)),me=active.findIndex(s=>s.type==='me');
    active.forEach((s,i)=>{
     if(!['reg','fun','unknown'].includes(s.type)||!s.name)return;
     const sk=sessionSeatKey(s);
     if(allowed&&!allowed.has(sk))return;
     const p=personAt(s),label=p?.name||s.name;
     const g=statFor(label,p?.id||s.playerId,!live);g.mins+=mins;
     const who=sk||s.playerId||s.name;if(!seen.has(who)){g.count++;seen.add(who)}
     if(me>=0&&active.length>2){
      if(i===(me+1)%active.length)g.left+=mins;
      if(i===(me+active.length-1)%active.length)g.right+=mins
     }
    })
   })
  }
  if(lists){
   const base=sessionBaseSeats(e);
   const activeIdx=base.map((s,i)=>TS.inPlay(s)||lists[i].length>0?i:-1).filter(i=>i>=0);
   const mePos=activeIdx.findIndex(i=>base[i].type==='me');
   lists.forEach((list,seatIdx)=>{
    if(!list.length)return;
    const pos=activeIdx.indexOf(seatIdx);
    const shareMins=!live&&(e.mins||0)>0?e.mins/list.length:0;
    for(const s of list){
     const p=personAt(s),label=p?.name||s.name,sk=sessionSeatKey(s);
     if(!label)continue;
     const g=statFor(label,p?.id||s.playerId,!live);
     if(shareMins){
      g.mins+=shareMins;
      if(mePos>=0&&activeIdx.length>2&&pos>=0){
       if(pos===(mePos+1)%activeIdx.length)g.left+=shareMins;
       if(pos===(mePos+activeIdx.length-1)%activeIdx.length)g.right+=shareMins
      }
     }
     const who=sk||s.playerId||label;
     if(!seen.has(who)){g.count++;seen.add(who)}
    }
   })
  }
 }
 const show=(m,fn)=>[...m.values()].sort((a,b)=>b.mins-a.mins||b.count-a.count||a.name.localeCompare(b.name,I18n.current==='vi'?'vi':'zh')).map(g=>{
  const {name}=g,p=g.id?personById(g.id):personByName(name);
  const dot=p?`<i class="hbDot" style="background:${tones[p.tone]}" aria-hidden="true"></i>`:'';
  const inner=`<div><span class="companionName">${dot}${esc(name)}</span><small>${fn(g)}</small></div><b>${g.estimated?'≈ ':''}${Math.round(g.mins)} ${T('分')}${p?' ›':''}</b>`;
  return p?btn(inner,'person:'+p.id,'line'):`<div class="line">${inner}</div>`
 }).join('');
 return `<section><h2>${T('同桌玩家')}</h2>${show(players,g=>`${g.count} ${T('场 · 顺号相邻')} ${Math.round(g.left)} ${T('分 · 逆号相邻')} ${Math.round(g.right)} ${T('分')}`)||`<small>${T('在现场牌桌点座位，选玩家后开始计时。')}</small>`}
${[...players.values()].some(g=>g.estimated)?`<small>≈ ${T('含补记时长，同一座位多人按人数平分。')}</small>`:''}</section>`
}
// Points are ordered by session and then by the hand's original index.
// Convert each hand at its own saved rate, rounding only the displayed total.
function runSeries(rows,cash=false){
 let actual=0,ev=0,unpriced=0;
 const seq=[[0,0]];
 for(const {e,h} of rows){
   const r=TS.handResult(h,e),rule=cash?TS.priceRule(e):null;
   if(cash&&(!rule||r.delta==null)){unpriced++;continue}
   const scale=cash?rule.buy/rule.chips:1;
   actual+=r.actualNet*scale;ev+=r.expectedNet*scale;
   seq.push([actual,ev])
 }
 return {seq,actual,ev,unpriced}
}
function runPlot(seq,compact=false){
 if(seq.length<2)return '';
 let lo=0,hi=0;
 for(const [a,b] of seq){lo=Math.min(lo,a,b);hi=Math.max(hi,a,b)}
 const height=compact?82:112,y=v=>hi===lo?height/2:height-8-(height-14)*(v-lo)/(hi-lo);
 const line=i=>seq.map((p,j)=>(8+j*304/(seq.length-1)).toFixed(2)+','+y(p[i]).toFixed(2)).join(' ');
 return `<svg viewBox="0 0 320 ${height}" style="width:100%" role="img" aria-label="${T('实线为实际，虚线为期望')}"><path d="M8 ${y(0)}H312" stroke="#687985"/><polyline points="${line(0)}" stroke="var(--light-mint-ink,#6be1ba)" stroke-width="${compact?3.6:2.3}" fill="none"/><polyline points="${line(1)}" stroke="var(--orange)" stroke-width="${compact?3.4:2}" stroke-dasharray="${compact?'8 6':'5 4'}" fill="none"/></svg>`
}
function runs(a){
 let rows=[];
 // A stake can keep its name after its stack changes. Chips are only comparable at one rate.
 const rates=new Map();
 for(const e of a)if(TS.canRun(e)&&e.hands?.length){
   const name=e.kind==='plo'?nameOf(e):Venues.summary(e),r=TS.priceRule(e),rate=r?fmt(r.buy)+'/'+fmt(r.chips):'';
   if(!rates.has(name))rates.set(name,new Set());
   rates.get(name).add(rate);
   for(const h of e.hands)rows.push({h,e,name,rate})
 }
 for(const r of rows)r.stake=rates.get(r.name).size>1&&r.rate?r.name+' · '+r.rate:r.name;
 if(!rows.length)return '';
 return [...new Set(rows.map(h=>h.stake))].map(s=>{
  const g=rows.filter(h=>h.stake===s);
  const {actual,ev,seq}=runSeries(g);
  return `<div class="stack"><div class="spread"><b>${esc(s)} · ${handCount(g.length)}</b><small>${T('EV − 实际')} ${amt(roundEV(ev-actual))} ${T('码')}</small></div>${runPlot(seq)}
  <div class="spread small"><span class="accent">${T('实线 · 净码')} ${amt(actual)}</span><span class="orange">${T('虚线 · EV')} ${amt(roundEV(ev))}</span></div></div>`
 }).join('')
}
function breakdowns(a){
 if(!a.length)return `<section class="empty">${T('暂无匹配的牌局')}</section>`;
 const days=weekdays(),week=[...days.slice(1),days[0]];
 const hour=h=>String(h%24).padStart(2,'0')+':00';
 const windows=Array.from({length:12},(_,i)=>hour(i*2)+'–'+hour(i*2+2));
 // Keep the midnight sessions next to late evening, in 08:00 poker-day order.
 const timeOrder=[...windows.slice(4),...windows.slice(0,4)];
 const buy=[T('无重购'),T('有重购')],missing=T('未记录');
 const groups=[
   ...(Venues.all()&&Venues.multi()?[[ 'venue',Venues.label() ]]:[]),['stake',T('级别')],['grade',T('发挥'),gradeOrder],['rebuy',T('重购'),buy],
   ['time',T('开场时段'),timeOrder],['week',T('星期'),week],
   ['month',T('月份')],['year',T('年份')],['reg',T('常客')],['fun',T('娱乐玩家')]
 ];
 const buckets=Object.fromEntries(groups.map(([id])=>[id,new Map()]));
 function add(id,label,e){
   const rows=buckets[id];
   if(!rows.has(label))rows.set(label,{label,count:0,mins:0,net:0});
   const item=rows.get(label);
   item.count++;item.mins+=e.mins;item.net+=e.net
 }
 for(const e of a){
   const day=dayOf(e),grade=gradeOf(e);
   if(Venues.all()&&Venues.multi())add('venue',Venues.name(Venues.venue(e)),e);
   add('stake',e.kind==='cash'?Venues.summary(e):nameOf(e),e);
   if(grade)add('grade',grade,e);
   add('rebuy',buy[e.n?1:0],e);
   add('time',windows[Math.floor(Number(e.start.slice(11,13))/2)],e);
   add('week',weekday(day),e);
   add('month',day.slice(0,7),e);add('year',day.slice(0,4),e);
   for(const key of ['reg','fun']){
     const n=lineup(e,key);
     add(key,n==null?missing:`${T('约')} ${Math.round(n)} ${T('人')}`,e)
   }
 }
 return groups.map(([id,title,order])=>{
   const rows=[...buckets[id].values()].sort(({label:x},{label:y})=>{
     if(order)return order.indexOf(x)-order.indexOf(y);
     if(id==='month'||id==='year')return y.localeCompare(x);
     if(x===missing||y===missing)return Number(x===missing)-Number(y===missing);
     return x.localeCompare(y,'zh',{numeric:true})
   });
   if(rows.length===1&&id!=='grade')return '';
   const scale=Math.max(1,...rows.map(g=>Math.abs(g.net)));
   const items=rows.map(({label,count,mins,net})=>{
     const key=id==='grade'?`<strong class="gradeName" data-grade="${label[0]}">${esc(label)}</strong>`:esc(label);
     return `<div class="bar">
       <div>${key}<small>${sessionCount(count)} · ${(mins/60).toFixed(1)}h</small></div>
       <div class="right groupNet">${amt(net)}<div class="track" aria-hidden="true"><i style="width:${Math.abs(net)/scale*50}%;${net<0?'right':'left'}:50%;background:var(${net<0?'--red':'--accent'})"></i></div></div>
       <div class="right groupRate">${mins?amt(net*60/mins):'—'}</div>
     </div>`
   }).join('');
   const note=id==='grade'?T('已自评 {0} / {1} 场 · 仅比较已评场次',sum(rows,g=>g.count),a.length):'';
   return `<section class="breakdown" data-breakdown="${id}">
     <div class="groupHead"><h3>${title}</h3><small>${T('净利')}</small><small>${T('时薪')}</small></div>
     ${note?`<small class="gradeTotal">${note}</small>`:''}
     ${items||`<small>${T('补记时选本场发挥，也可以点明细里的牌局补评。')}</small>`}
     ${id==='fun'?`<small class="groupInfo">${T('按在桌时间加权后取整，只计已标注者。未知身份不能推断为娱乐玩家。')}</small>`:''}
   </section>`
 }).join('')
}
function analysis(){
 const a=filtered(games()),runCharts=runs(a);
 return `${filters()}${analysisMatrix(a)}
 ${breakdowns(a)}
 ${runCharts?`<section class="stack"><h2 class="orange">${T('场内跑马 · 筹码')}</h2>${runCharts}<small>${T('各级别单独累计已录手牌的净码和预期净码，按场次及记录顺序排列。不折算台币。')}</small></section>`:''}${companions(a)}
`
}


// Opening the shared tab returns to whichever half was used last.
let bookHalf='hands';
const bookNames=()=>[['hands',I18n.en?'Hands':T('手牌')],['players',I18n.en?'Players':T('玩家')]];
function headerMid(){
 if(page==='players'&&ClubSync.tab())return seg('nav',HandBook.isHistory()?'hands':'players',bookNames(),'seg headerSeg');
 if(page==='home'||page==='stats'){
   if(page==='home'&&!db.events.length)return '';
   return seg('nav',page==='stats'?'stats':'home',[['home',T('总览')],['stats',T('分析')]],'seg headerSeg');
 }
 if(page==='list'){
   const {curRange,active}=filterMeta();
   return `<div class="headerTools">${btn(T('时间'),'range:custom','minor'+(curRange==='custom'?' selected':''))}${btn(icon('filter')+T('筛选'),'filterMore','minor row '+(active||filterExpanded?'selected':''),`aria-expanded="${filterExpanded}"`)}</div>`;
 }
 if(page==='table'&&!draft()){
   return seg('timing',late?'late':'normal',[['normal',T('准时')],['late',T('晚到入座')]],'seg headerSeg');
 }
 return ''
}
function render(){
 const keepListTop=page==='list'&&$('ledgerDays')?root.scrollTop:null;
 if(storageIssue){
   root.innerHTML=`<main><section class="stack"><h2>${T('账本与备份')}</h2>
     <p class="neg">${T('本机账本读取失败，已暂停写入。请勿卸载。')}</p>
     <small>${T('先另存原文件，再选择完整备份恢复。')}</small>
     ${btn(T('账本与备份'),'settings','primary')}${Vault.panel()}</section></main>`;
   return
 }
 if(page==='notebook'){root.innerHTML=HandBook.view();return}
 if(page!=='list'&&['all','expense','bonus','transfer','share'].includes(scope))scope='cash';
 const links=[['home',T('总览')],['list',T('明细')],['new',T('记账')],...(ClubSync.tab()?[['sessions',ClubSync.name()],['book',I18n.word('手牌/玩家','手牌/玩家','Hands/Players','Bài/Người chơi')]]:bookNames())];
 const title=editing?T('编辑牌局'):T('结算牌局');
 const bars=links.map(([p,l])=>{
   if(p==='new')return btn(icon('plus'),'new','add',`aria-label="${l}" aria-haspopup="dialog"`);
   const on=page==='players'?p===(ClubSync.tab()?'book':HandBook.isHistory()?'hands':'players'):page===p||(p==='home'&&page==='stats');
   return btn(icon({sessions:'clock',book:'hands'}[p]||p)+`<span>${l}</span>`,'nav:'+p,on?'focus':'',`aria-label="${l}" ${on?'aria-current="page"':''}`)
 }).join('');
 const mid=page==='form'?'':headerMid();
 const liveBar=draft()&&page!=='table'&&page!=='form'?btn(`<span>● ${T('牌局进行中')} · ${esc(Venues.summary(draft()))}</span><span>${T('继续记录')} ›</span>`,'nav:table','liveBanner'):'';
 root.innerHTML=`<div class="shell ${page}"><header class="${mid?'hasMid':''}">${Venues.header(page==='form'?working:null)}
 ${page==='form'?`<h2>${title}</h2>${btn(T('返回'),'cancel','sub')}`:`
 ${mid?`<div class="headerMid">${mid}</div>`:''}
 <div class="row actions">
 ${btn(icon('odds')+T('算牌'),'odds','row sub analytics',`aria-label="${T('算牌')}"`)}
 ${window.tsGuide?btn('<span>?</span>','guide','sub guideButton',`aria-label="${T('问题与答复')}" title="${T('问题与答复 ·')} ${window.tsGuide.length} ${T('项')}"`):''}
 ${btn(icon('settings'),'settings','sub',`aria-label="${T('账本与备份')}" title="${T('账本与备份')}"`)}</div>`}</header>
 <main>${liveBar}${page==='home'?ClubSync.card()+Vault.card():''}
 ${({home,table,stats:analysis,list:ledger,players:playersPage,form,sessions:ClubSync.page})[page]()}
 </main>${page==='form'?'':`<nav aria-label="${T('底部导航')}">${bars}</nav>`}</div>`;
 if(page==='form')preview();
 if(page==='table'){mountOrbitPanel();ClubTable.draw()}
 if(page==='home')drawPlot();
 if(page==='home'||page==='stats'){
   const strip=root.querySelector('.toolbar .range'),cur=strip?.querySelector('button.on');
   if(cur){
     const left=cur.offsetLeft-strip.offsetLeft;
     if(left<strip.scrollLeft)strip.scrollLeft=Math.max(0,left-8);
     else if(left+cur.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=left+cur.offsetWidth-strip.clientWidth+8
   }
 }
 if(page==='list'){
   if(keepListTop!=null){root.scrollTo(0,keepListTop);ledgerState.top=root.scrollTop}
   requestAnimationFrame(maybeLoadMoreLedger)
 }
 if(page==='players'&&HandBook.isHistory()){
   requestAnimationFrame(()=>HandBook.maybeLoadMore())
 }
}
const stakes=stakeValues.map(n=>[n,fmt(n)]);
function lastStake(){
 const last=db.events.reduce((prev,e)=>e.kind==='cash'&&Venues.venue(e)===Venues.active()&&Venues.rule(e)&&(!prev||e.start>prev.start)?e:prev,null);
 return Venues.current(last?Venues.key(last):2300)
}
function firstActions(){
 if(!draft()&&!Venues.choices().length)return Venues.addStake();
 return draft()?btn(T('结算本场'),'settle','primary'):
   btn(T('结算一场'),'separate','primary')+`<div class="two">${btn(T('从开局记录'),'nav:table','outline')+btn(T('正在进行的一场'),'quick','outline')}</div>`
}
const addItem=(symbol,label,hint,action,cls='')=>btn(icon(symbol)+`<span><b>${label}</b><small>${hint}</small></span><i>›</i>`,action,'addItem '+cls);
function addMenu(){
 const d=draft();
 const ready=Venues.choices().length>0;
 const shortcuts=`<div class="two quickLinks">${btn('− '+T('开销'),'addMoney:expense','outline')+btn('＋ '+T('收入'),'addMoney:bonus','outline')+btn(icon('trophy')+T('锦标赛'),'mttForm','outline')+btn(icon('omaha')+T('奥马哈'),'ploForm','outline')}</div>`;
 const live=d?`${Venues.summary(d)} · All-in EV × ${d.hands.length}`:'';
 sheet(T('记账'),`<div class="addMenu">${shortcuts}
 ${!ready?Venues.addStake():d?btn(T('另补记一场'),'separate','outline'):addItem('table',T('从开局记录'),T('安排座位、BTN 和 BB 计圈'),'nav:table','fromStart')}
 ${d?addItem('clock',T('继续记录'),isQuick(d)?T('跑马、重购与随手记'):T('返回牌桌，记跑马或计圈'),'nav:table','blue'):!ready?'':addItem('clock',T('正在进行的一场'),T('中途开始记录，离桌再结算'),'quick','inProgress')}
 ${d?addItem('hands',T('结算本场'),esc(live),'settle','primary'):!ready?'':addItem('hands',T('结算一场'),T('离桌后补记时间和实领'),'separate','finished')}
 </div>`,Venues.menu())
}
// A mid-session entry may have a manual roster. A separate opening plan stays parked.
function isQuick(d){return d?.quick==='later'||d?.quick==='timed'}
function quickTimeLabel({start,end}){
 const next=start.slice(0,10)===end.slice(0,10)?'':T('次日')+' ';
 return `${T('开始时间')} ${start.slice(11)} · ${T('预计结束')} ${next}${end.slice(11)}`
}
const quickStake=()=>Venues.token(modal.querySelector('.quickSetup .on[data-do^="quickStake:"]').dataset.do.split(':')[1]);
function timeLeft(){
 const h=$('leftHours').value,m=$('leftMinutes').value;
 if(!h&&!m)return null;
 if(!/^\d{0,2}$/.test(h)||!/^\d{0,2}$/.test(m)||+m>59)return NaN;
 return 60*Number(h)+Number(m)
}
function quickSelection(){
 const stake=quickStake(),left=timeLeft();
 if(left===null)return {stake,quick:'later'};
 if(!Number.isInteger(left)||left>Venues.rule(stake).mins)return null;
 const end=shift($('leftHours').dataset.at||clock(),left);
 return {stake,quick:'timed',start:shift(end,-Venues.rule(stake).mins),end}
}
function setTimeLeft(n,preset=false){
 $('leftHours').dataset.elapsed=preset?String(Venues.rule(quickStake()).mins-n):'';
 $('leftHours').value=n===null?'':Math.floor(n/60);
 $('leftMinutes').value=n===null?'':String(n%60).padStart(2,'0');
 $('leftHours').dataset.at=clock();
 showQuickTime()
}
function remainingKeys(){
 const max=Venues.rule(quickStake()).mins;
 modal.querySelector('.minuteKeys').innerHTML=[15,30,60,90].filter(n=>n<max).map(n=>{
   const left=max-n;
   return btn(left<60?left+T('分'):dur(left),'timeLeft:'+left)
 }).join('')
}
function showQuickTime(){
 const choice=quickSelection(),left=timeLeft(),max=Venues.rule(quickStake()).mins,timed=choice?.quick==='timed';
 for(const b of modal.querySelectorAll('[data-do^="timeLeft:"]')){
   const on=b.dataset.do==='timeLeft:'+left;
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
 }
 for(const b of modal.querySelectorAll('[data-do^="stepLeft:"]')){
   const delta=Number(b.dataset.do.split(':')[1]),next=(left??0)+delta;
   b.disabled=!Number.isInteger(next)||next<0||delta>0&&next>max
 }
 $('clearLeft').hidden=left===null;
 $('quickTimes').textContent=!choice?(Number.isNaN(left)?T('分钟请填 0 到 59'):T('剩余时间不能超过 {0}',dur(max))):timed?quickTimeLabel(choice):T('结算时再确认时长。');
 $('quickTimes').className=!choice?'neg':timed?'accent':''
}
function quickSheet(){
 if(draft())return go('table');
 sheet(T('正在进行的一场'),`<div class="stack quickSetup">
 <div class="spread"><h3>${T('级别')}</h3>${Venues.flag()}</div>${seg('quickStake',lastStake(),Venues.choices(),Venues.stakeClass())}
 <div class="quickTiming">
 <div class="spread"><h3>${optionalLabel('剩余时间')}</h3>${btn(T('清空'),'clearLeft','sub small','id="clearLeft" hidden')}</div>
 <div class="minuteKeys"></div>
 <div class="leftSteps">${btn('−5','stepLeft:-5')+btn('−1','stepLeft:-1')}
 <div class="leftClock"><input id="leftHours" inputmode="numeric" maxlength="2" placeholder="0" aria-label="${T('剩余小时')}">${T('时')}
 <input id="leftMinutes" inputmode="numeric" maxlength="2" placeholder="00" aria-label="${T('剩余分钟')}">${T('分')}</div>
 ${btn('＋1','stepLeft:1')+btn('＋5','stepLeft:5')}</div>
 <small id="quickTimes" aria-live="polite"></small></div>
 ${btn(T('开始记录'),'quickStart','primary full')}</div>`);
 for(const field of [$('leftHours'),$('leftMinutes')]){
   field.onfocus=()=>field.select();
   field.oninput=()=>{$('leftHours').dataset.elapsed='';$('leftHours').dataset.at=clock();showQuickTime()}
 }
 remainingKeys();showQuickTime()
}
function startQuick(){
 if(draft())return go('table');
 const choice=quickSelection();
 if(!choice){showQuickTime();return}
 const {stake,...timing}=choice;
 const d={...fresh(stake,true),...timing};
 change(()=>db.draft=d);go('table')
}
function fresh(stake,live=false){
 const r=Venues.rule(stake),t=clock();
 return {id:uid(),kind:'cash',game:'',...Venues.terms(stake),hph:r.hph??TS.defaultHph,start:live?t:shift(t,-r.mins),end:live?shift(t,r.mins):t,buy:r.buy,entry:r.fee,misc:0,cash:'',chips:'',rebuys:[],note:'',hands:[],log:[]}
}
function freshOmaha(){
 const last=db.events.reduce((prev,e)=>e.kind==='plo'&&Venues.venue(e)===Venues.active()&&(!prev||e.start>prev.start)?e:prev,null);
 const end=clock(),buy=last?.buy??5000;
 return {id:uid(),kind:'plo',...Venues.stamp(),holeCount:last?.holeCount??5,start:shift(end,-120),end,
   buy,entry:last?.entry??300,startChips:last?.startChips??buy,misc:0,cash:'',chips:'',rebuys:[],note:'',hands:[],log:[]}
}
let sessionOrigin;
function leaveSession(saved){
 Usage.finish(mode==='live'?'settle':mode,saved?'completed':'left',saved);
 scope=sessionOrigin.scope;
 if(saved&&mode==='live'&&sessionOrigin.page==='table'){scope='all';go('list',{resetLedger:true})}
 else go(sessionOrigin.page,sessionOrigin);
 sessionOrigin=null;working=null
}
function begin(e,kind){
 Usage.begin(kind==='live'?'settle':kind,kind==='edit'?e:null);
 sessionOrigin={page,scope,top:root.scrollTop,autoZero:e.kind!=='plo'&&e.cash===0&&!e.chips};
 mode=kind;editing=kind==='edit';working=clone(e);
 if(e.arrival)sessionOrigin.delay=minuteGap(e.arrival.tableStart,e.start);
 sessionOrigin.venue=Venues.venue(e);
 if(e.kind==='cash')sessionOrigin.terms=clone({stake:e.stake,buy:e.buy,...(e.venueId?{venueId:e.venueId}:{}),...(e.structure?{structure:e.structure}:{})});
 if(e.kind==='plo')sessionOrigin.followBuy=e.startChips===e.buy;
 else working.hph=TS.handRate(e);
 // Newly appended hands belong only to this form until the session is saved.
 sessionOrigin.storedHands=new WeakSet(kind==='new'?[]:working.hands||[]);
 if(editing&&!e.rebuys){
  const each=Math.floor(e.fee/(1+e.n));
  working.rebuys=Array.from({length:e.n},()=>({buy:e.buy,fee:each}));
  working.entry=e.fee-each*e.n;working.misc=0;working.chips='';working.hands??=[];working.log??=[];working.note??='';
  if(e.rawMins!==e.mins)working.end=shift(e.start,e.mins);
 }
 if(editing){
   sessionOrigin.baseline=clone(working);
   sessionOrigin.conflicts=TS.settlementDiff(working)
 }
 go('form')
}
const costLabel=k=>T(({fee:'总费用',rb:'重购本金',n:'重购次数'})[k]);
function settlementAmounts(d){
 const base=sessionOrigin?.conflicts?.length?sessionOrigin.baseline:null;
 return TS.settlementAmounts(d,base,sessionOrigin?.reconcile)
}
function costWarning(){
 if(!sessionOrigin.conflicts?.length)return '';
 const rows=sessionOrigin.conflicts.map(([k,a,b])=>`<small>${costLabel(k)} · ${T('账本')} ${fmt(a)} / ${T('明细')} ${fmt(b)}</small>`).join('');
 return `<div class="box costWarning"><b class="gold">${T('费用或重购记录不一致')}</b>${rows}
 <small id="costExplanation"></small>${btn('','reconcile','outline smallbtn')}</div>`
}
function sessionChanges(base,cur){
 const rows=[],push=(label,oldVal,newVal)=>{if(oldVal!==newVal)rows.push([label,oldVal,newVal])};
 const normChips=v=>v===''||v==null?'':v;
 const chipText=v=>v===''||v==null?T('空'):Number.isFinite(v)?fmt(v):String(v);
 const cashVal=x=>x.cash===''||x.cash==null?0:x.cash;
 const cashText=x=>(Number.isFinite(cashVal(x))?fmt(cashVal(x)):String(x.cash))+(x.cashEstimated?' ('+T('预估')+')':'');
 const rebuyList=x=>(x.rebuys||[]).map(r=>({buy:r.buy,fee:r.fee}));
 const rebuySummary=list=>{
   if(!list.length)return T('无');
   if(cur.kind==='plo')return list.map(r=>fmt(r.buy)+' + '+fmt(r.fee)).join(' / ');
   return T('{0} 组（行政费 {1}）',list.length,list.map(r=>r.fee===''||r.fee==null?'?':fmt(r.fee)).join(' / '))
 };
 const noteText=s=>{const t=(s||'').trim();return !t?T('空'):t.length>26?t.slice(0,26)+'…':t};
 push(Venues.label(),Venues.name(Venues.venue(base)),Venues.name(Venues.venue(cur)));
 if(cur.kind==='cash'){
   push(T('级别'),Venues.describe(base),Venues.describe(cur));
   push(T('首购本金'),chipText(base.buy),chipText(cur.buy));
   push(T('起始码量'),chipText(Venues.rule(base)?.chips),chipText(Venues.rule(cur)?.chips))
 }
 const m0=Math.round((ms(base.end)-ms(base.start))/60000),m1=Math.round((ms(cur.end)-ms(cur.start))/60000);
 push(T(base.arrival?'入座时间':'开始时间'),date(base.start),date(cur.start));
 push(T('结束时间'),date(base.end),date(cur.end));
 if(Number.isFinite(m0)&&Number.isFinite(m1)&&m0>0&&m1>0)push(T('持续时长'),dur(m0),dur(m1));
 if(base.arrival&&cur.arrival){
   if(onTime(cur))push(T('晚到入座'),T('晚到 {0} 分钟',minuteGap(base.arrival.tableStart,base.start)),T('准时'));
   else push(T('牌局开场时间'),date(base.arrival.tableStart),date(cur.arrival.tableStart))
 }
 if(cur.kind==='plo'){
   push(T('玩法'),'PLO'+base.holeCount,'PLO'+cur.holeCount);
   push(T('首购本金'),chipText(base.buy),chipText(cur.buy));
   push(T('起始码量'),chipText(base.startChips),chipText(cur.startChips))
 }
 if(normChips(base.chips)!==normChips(cur.chips))push(T('结算码量'),chipText(base.chips),chipText(cur.chips));
 if(cashVal(base)!==cashVal(cur)||!!base.cashEstimated!==!!cur.cashEstimated)push(T('实领金额'),cashText(base),cashText(cur));
 const g0=gradeOf(base),g1=gradeOf(cur);
 if(g0!==g1)push(T('本场发挥'),g0||T('未评'),g1||T('未评'));
 const rb0=rebuyList(base),rb1=rebuyList(cur);
 if(JSON.stringify(rb0)!==JSON.stringify(rb1))push(T('重购'),rebuySummary(rb0),rebuySummary(rb1));
 const h0=base.hands||[],h1=cur.hands||[];
 if(JSON.stringify(h0)!==JSON.stringify(h1)){
  push('All-in EV',handCount(h0.length),h1.length===h0.length?T('{0}（已更新）',handCount(h1.length)):handCount(h1.length))
 }
 if((base.entry??0)!==(cur.entry??0))push(T('首购行政费'),chipText(base.entry??0),chipText(cur.entry??0));
 if((base.misc||0)!==(cur.misc||0))push(T('另付杂费'),chipText(base.misc||0),chipText(cur.misc||0));
 if(base.hph!==cur.hph)push(T('手数/h'),String(base.hph),String(cur.hph));
 if((base.note||'').trim()!==(cur.note||'').trim())push(T('牌局备注'),noteText(base.note),noteText(cur.note));
 const c0=base,c1=settlementAmounts(cur);
 if(sessionOrigin?.conflicts?.length){
   for(const key of ['fee','rb','n'])push(costLabel(key),fmt(c0[key]),fmt(c1[key]))
 }
 if(rows.length&&Number.isFinite(c0.net)&&Number.isFinite(c1.net)&&c0.net!==c1.net){
  rows.push([T('本场净利'),signed(c0.net),signed(c1.net)])
 }
 return rows
}
function diffPreview(rows){
 return `<div class="diffBox" role="region" aria-label="${T('改动明细')}">${rows.map(([label,oldVal,newVal])=>
  `<div class="diffRow"><span>${esc(label)}</span><b><s class="diffOld">${esc(oldVal)}</s><i aria-hidden="true">→</i><em class="diffNew">${esc(newVal)}</em></b></div>`
 ).join('')}</div>`
}
function trackingPanel(d,orbit){
 if(!orbit)return `<div class="tracking settleEV"><div class="spread"><h3>All-in EV${d.hands.length?' · '+handCount(d.hands.length):''}</h3>
 ${btn(T('＋ 记跑马'),'hand','outline smallbtn runAction')}</div>${handRows(d,isQuick(d)&&page==='table'?'live':'form')}</div>`;
 return `<div class="tracking liveTracking"><div class="stack">
 <details class="orbitPanel" id="orbitPanel"${orbitDraftId===d.id?' open':''}>
 <summary class="fold"><span>${T('到大盲记圈数')}</span><b>${orbit.hands?T('已记')+' '+handCount(+orbit.hands.toFixed(1)):orbit.taps?T('已记起点'):optionalLabel('估算手数')}</b></summary>
 <small>${T('每次轮到你下大盲时点一次，按每圈人数估算本场手数。')}</small>
 ${counter(d,orbit)}
 </details>
 <div class="two">${btn(T('＋ 记跑马')+(d.hands.length?' · '+handCount(d.hands.length):''),'hand','outline runAction')}${HandBook.entry('outline accent')}</div>
 ${handRows(d,'live')}</div></div>`
}
function adjustButtons(field,value,unit=100){
 return [-unit,unit].map(n=>btn((n<0?'−':'+')+unit,`adjust:${field}:${n}`,'adjustPayout',
   `aria-label="${T(n<0?'实领减 100 元':'实领加 100 元').replace('100',String(unit))}" ${valid(value)&&valid(value+n)?'':'disabled'}`)).join('')
}
function syncAdjust(field){
 const cash=$(field).valueAsNumber;
 for(const el of document.querySelectorAll(`[data-do^="adjust:${field}:"]`))
   el.disabled=!valid(cash)||!valid(cash+Number(el.dataset.do.split(':')[2]))
}
function level3FeeLabel(r){
 if(r.id)return (r.halfFee===r.level3Fee?T('半服')+' / ':'')+Venues.word('后段','後段','Late','Cuối buổi')+' · '+r.level3Fee;
 return (r.halfFee===r.level3Fee?T('半服')+' / ':'')+'Level 3 · '+r.level3Fee
}
// A venue change keeps what was paid. Fees and rebuys only reset for a stake with a different price,
// and choosing the earlier price again brings the recorded amounts back.
async function useTerms(terms,moving=false){
 const w=working,from=Venues.rule(w),r=Venues.rule(terms),buy=terms.buy??r.buy,cost=e=>e.buy+'+'+(e.stake-e.buy);
 const kept=sessionOrigin.paid??={};
 kept[cost(w)]={entry:w.entry,rebuys:w.rebuys,hph:w.hph};
 const recorded=mode!=='new',paid=recorded||moving?kept[cost({buy,stake:terms.stake})]:null;
 if(!paid&&w.rebuys.length&&!await ask(T('切换级别？'),T('重购费用和本金会按新级别重新计算。'),T('切换级别')))return render();
 if(!paid){delete sessionOrigin.previousFee;delete sessionOrigin.beforeWaiver}
 const guessed=!recorded||w.quick==='later',keepStart=!guessed||(ms(w.end)-ms(w.start))/60000!==from?.mins;
 const hph=paid&&recorded?paid.hph:w.hph!==(from?.hph??TS.defaultHph)?w.hph:r.hph??TS.defaultHph;
 const {venueId,structure,...rest}=w;
 working={...rest,...terms,hph,buy,entry:paid?paid.entry:r.fee,start:keepStart?w.start:shift(w.end,-r.mins),
   rebuys:w.rebuys.map((x,i)=>({...x,...paid?.rebuys[i]??{buy,fee:r.fee}}))};
 if(working.cashEstimated||!paid&&!editing)suggestCash();
 render()
}
async function moveSession(id){
 const w=working;
 if(id===Venues.venue(w))return;
 if(w.kind!=='cash'){Venues.assign(w,id,sessionOrigin.venue);return render()}
 // Compare with the terms as recorded, not with whichever venue was tried in between.
 const home=sessionOrigin.terms,recorded=mode!=='new';
 try{
   const terms=recorded&&id===sessionOrigin.venue?clone(home):
     Venues.move(recorded&&w.stake===home.stake&&w.buy===home.buy?home:w,id,!recorded);
   if(Venues.unlisted(terms))sessionOrigin.carried=clone(terms);
   await useTerms(terms,true)
 }catch(e){render();throw e}
}
function stakePicker(d){
 const id=Venues.venue(d),own=sessionOrigin.carried,options=Venues.choices(id);
 for(const e of [own?.venueId===id?own:null,d])if(e&&!options.some(([k])=>k===Venues.key(e)))options.push([Venues.key(e),Venues.describe(e)]);
 const note=Venues.unlistedNote(d);
 return seg('stake',Venues.key(d),options,Venues.stakeClass(id))+(note?`<small class="gold venueNote">${esc(note)}</small>`:'')
}
// Everything written in a session belongs to the same venue.
function followVenue(e){HandBook.follow(e);FreeNotes.follow(e)}
function moveRecord(e,id){
 if(!id||id===Venues.venue(e))return;
 Venues.assign(e,id);followVenue(e)
}
function form(){
 const d=working,r=Venues.rule(d),plo=d.kind==='plo';
 const pickStake=mode==='new'||isQuick(d)&&!d.structure&&Venues.current(d.stake,Venues.venue(d))===d.stake||!plo&&Venues.venue(d)!==sessionOrigin.venue;
 const title=n=>`<h2>${esc(n)} · ${mode==='edit'?T('修订'):T('现场结算')}</h2>`,where=Venues.picker('sessionVenue',d,sessionOrigin.venue,plo||pickStake?undefined:title(baseName(d)));
 const stackInfo=d.structure?`${T('本金')} ${fmt(d.buy)} · ${fmt(r.chips)} ${T('码')}`:r?(I18n.latin?`${T('本金')} ${fmt(d.buy)} · ${r.chips/1000}k`:`${T('本金')} ${fmt(d.buy)} · ${r.chips/10000}${T('万码')}`):`${T('本金')} ${fmt(d.buy)}`;
 return `<div class="stack quickForm">
 ${costWarning()}
 ${where}
 ${plo?`<div class="ploHeader"><b>${T('奥马哈')}</b>${seg('ploMode',d.holeCount,[[5,'PLO5'],[4,'PLO4']])}</div>
 <div class="three ploTerms">${input('ploBuy',T('首购本金'),d.buy,'number','required')}${input('entry',T('行政费'),d.entry)}${input('startChips',T('起始码量'),d.startChips,'number',`placeholder="${T('选填')}"`)}</div>`:
 pickStake?stakePicker(d):where?'':title(nameOf(d))}
 ${d.line&&d.rawMins!==d.mins?`<p class="gold small">${T('原钟点冲突，保留开场时间，按校正时长估算结束时间。请核对起止日期后保存。')}</p>`:''}
 <div class="spread sessionTop"><small id="stackInfo">${stackInfo}</small><div class="durationWrap"><small>${T('持续时长')}</small>${btn('','duration','pill durationKey',`id="duration" title="${T('修改时长')}"`)}</div></div>
 ${d.quick==='later'?`<small id="quickHint" class="gold">${T('已按整场倒推，点时长可改。')}</small>`:''}
 <div class="fastTime">
 ${clockField('start',T(d.arrival?'入座时间 · 台北':'开始时间'),d.start)}
 ${clockField('end',T('结束时间 · 台北'),d.end)}
 </div>
 <div class="row timeAdjust">${btn(T('−5 分'),'shift:-5','grow')}${btn(T('现在'),'now','grow')}${btn(T('＋5 分'),'shift:5','grow')}</div>
 ${d.arrival?`<div class="arrivalForm">
 ${clockField('tableStart',T('牌局开场时间 · 台北'),d.arrival.tableStart)}
 <span id="arrivalLabel" aria-live="polite"></span>
 ${btn('','onTime','outline smallbtn accent','id="arrivalToggle"')}</div>`:''}
 <div class="two cashFields">${input('chips',optionalLabel('结算码量'),d.chips)}${input('cash','<span id="cashTitle"></span>',d.cash,'number',`placeholder="${T('留空按 0 元')}"`)}</div>
 <div class="payoutKeys">${btn('','cashAction','small accent','id="cashAction" hidden')}${adjustButtons('cash',d.cash,d.structure?.round)}</div>
 <div id="quote" hidden></div>
 <small id="diff"></small>
 ${gradePicker(d,'form')}
 <div class="spread"><h3 class="${d.rebuys.length?'rebuyCount':''}">${T('重购')} ${d.rebuys.length} ${T('组')}</h3>${btn(T('＋ 加一组'),'rebuy','outline smallbtn')}</div>
 ${d.rebuys.map((x,i)=>plo?`<div class="row ploRebuy">
    <b>#${i+1}</b>${input('rbBuy'+i,T('重购本金'),x.buy)}${input('r'+i,T('行政费'),x.fee)}${btn(T('移除'),'unbuy:'+i,'sub neg small')}</div>`:`<div class="row"><div class="grow"><small>${T('第')} ${i+1} ${T('组 · 本金')} ${fmt(x.buy)}${x.at?' · '+clock(x.at).slice(11):''}</small>${r?.level3Fee!=null?btn(level3FeeLabel(r),'discount:'+i,'sub small',`aria-pressed="${x.fee===r.level3Fee}"`):''}</div><div style="width:30%">${input('r'+i,T('实付行政费'),x.fee)}</div>${btn(T('移除'),'unbuy:'+i,'sub neg small')}</div>`).join('')}
 ${trackingPanel(d)}
 ${plo?`<div class="two ploExtras">${input('misc',T('另付杂费'),d.misc)}${input('note',T('牌局备注'),d.note,'text')}</div>`:`<details class="quickExtras" ${sessionOrigin.extra===false?'':'open'}>
 <summary class="fold"><span>${T('费用、手数与备注')}</span><span id="extraInfo"></span></summary>
 <div class="stack">
 <div class="feeRow"><div class="feeField"><label for="entry">${T('首购行政费')}</label><div class="feeInline"><input id="entry" type="number" value="${esc(d.entry)}" min="0" step="1" inputmode="numeric">${r?.halfFee?btn(T('半服'),'halfFee','halfKey','aria-pressed="false"'):''}${btn(T('免服'),'waiveFee','waiveKey','aria-pressed="false"')}</div></div>${input('misc',T('另付杂费'),d.misc)}</div>
 <div class="paceRow">
  <label for="hph">${T('手数/h')}</label>
  <input id="hph" type="number" step="any" min="0" inputmode="decimal" value="${esc(d.hph)}">
  <div class="pacePresets">${[25,28,30,32].map(v=>btn(v,'pace:'+v,'','aria-pressed="false"')).join('')}</div>
  <output id="paceEstimate" for="start end hph"></output>
 </div>
 <label>${T('牌局备注')}<textarea id="note" rows="2" placeholder="${T('桌况、位置或想复盘的决策')}">${esc(d.note)}</textarea></label>
 </div></details>`}
 <div class="saveDock"><div class="spread"><div><small id="pnlTitle"></small><h1 id="pnl">—</h1></div>
 ${btn(T('保存牌局'),'save','primary')}</div><small id="formula"></small><small id="editSummary" class="editSummary" hidden></small><small id="warn" class="gold"></small></div>
 </div>`
}
function collect(){
 const d=working;
 if(d.kind!=='plo')sessionOrigin.extra=root.querySelector('.quickExtras').open;
 // Keep an explicit on-time correction in sync with subsequent duration edits.
 if(onTime(d)&&$('tableStart').value===d.start)$('tableStart').value=$('start').value;
 for(const k of ['start','end','note'])d[k]=$(k).value;
 if(d.arrival){
   d.arrival.tableStart=$('tableStart').value;
   if(d.start&&d.log[0])d.log[0].at=ms(d.start)
 }
 const fields=['cash','chips','entry','misc'];
 if(d.kind==='plo'){
   d.buy=$('ploBuy').valueAsNumber;
   fields.push('startChips')
 }else fields.push('hph');
 for(const k of fields){
   const field=$(k);
   d[k]=field.value===''&&!field.validity.badInput?'':field.valueAsNumber
 }
 d.rebuys.forEach((x,i)=>{
   if(d.kind==='plo')x.buy=$('rbBuy'+i).valueAsNumber;
   x.fee=$('r'+i).value===''?'':Number($('r'+i).value)
 });
 return d
}
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<1e10;
// Recalculate only while the payout still belongs to the chip field.
function suggestCash(){
 const cash=$('cash'),chips=$('chips').valueAsNumber;
 if(!working.cashEstimated&&!sessionOrigin.autoZero&&(cash.value!==''||cash.validity.badInput))return;
 sessionOrigin.autoZero=chips===0;
 const estimate=chips===0?0:TS.estimateCash(working,chips);
 working.cash=estimate??'';cash.value=working.cash;
 if(estimate===null||chips===0)delete working.cashEstimated;
 else working.cashEstimated=true
}
// Show the unrounded conversion separately from any actual payout.
const moneyValue=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const cashGap=n=>n===0?T('与码面值一致'):T(n>0?'比码面多 {0} 元':'比码面少 {0} 元',moneyValue(Math.abs(n)));
function quoteSteps(q,e){
 return `<div class="quoteSteps">
   ${stat(T('码面值'),moneyValue(q.face))}
   ${stat(T('扣奖池 {0} 后',moneyValue(q.deduction)),moneyValue(q.after))}
   ${stat(e?.structure&&e.structure.round!==100?T('预估实领'):T('整百预估'),fmt(q.estimate))}
 </div>`
}
function previewCash(d){
 const q=TS.cashQuote(d,d.chips),estimate=q?.estimate??null;
 const steps=$('quote');
 steps.hidden=estimate===null||!d.chips;
 steps.innerHTML=steps.hidden?'':quoteSteps(q,d);
 const auto=d.cashEstimated&&d.chips>0,offer=d.cash===''&&d.chips>0&&estimate!==null;
 const action=$('cashAction'),diff=$('diff');
 $('cashTitle').textContent=auto?T('预估实领 NT$'):`${T('实领 NT')}$ ${T('· 已含名次奖')}`;
 $('cash').classList.toggle('estimated',!!auto);
 $('pnlTitle').textContent=T(auto?'预估净利':'本场净利');
 root.querySelector('[data-do="save"]').textContent=T(auto?'按估算保存':'保存牌局');
 action.hidden=!auto&&!offer;
 action.textContent=auto?T('确认实领'):T('用估算');
 syncAdjust('cash');
 diff.classList.toggle('gold',!!auto);
 if(auto||offer){
   diff.textContent=(auto?'':T('预估实领')+' '+fmt(estimate)+' · ')+(!d.structure?T('未含前三名奖金'):Venues.word('预估仅供参考，以实领为准','預估僅供參考，以實領為準','Estimate only. Confirm your payout.','Chỉ là ước tính. Xác nhận số thực nhận.'))
 }else if(q&&valid(d.cash)){
   const delta=estimate===null?null:d.cash-estimate;
   diff.textContent=cashGap(d.cash-q.face)+(delta===null||!d.chips?'':' · '+
     (delta===0?T('与预估一致'):T(delta>0?'比预估多 {0} 元':'比预估少 {0} 元',fmt(Math.abs(delta)))))
 }else{
   diff.textContent=T(TS.priceRule(d)?'输入码量自动预估':d.kind==='plo'?'填起始码量可估算实领与 EV':'码量和实领分开记')
 }
}
// Keep a Taipei-local ISO value for the ledger. Only the clock is normally edited.
function clockField(id,label,value){
 return `<input type="hidden" id="${id}" value="${esc(value)}" data-label="${esc(label)}">`+
   btn(`<span class="spread"><small>${label}</small>${icon('pencil')}</span><span class="spread" id="${id}Display"></span>`,'clockEdit:'+id,'clockField')
}
// Date and time fields within a sheet keep their parent form mounted while editing.
function dateField(id,label,value,dayOnly=false){
 return `<input type="hidden" id="${id}" value="${esc(value)}" data-initial="${esc(value)}" data-label="${esc(label)}" data-day-only="${dayOnly}">
   ${btn(`<small>${esc(label)}</small><span id="${id}Display">${dateValue(value)}</span>${icon('pencil')}`,'clockEdit:'+id,'clockField dateField')}`
}
function dateValue(t){
 if(!t)return '—';
 return `${esc(t.slice(0,10).replaceAll('-','/'))}${t.length>10?` <b>${esc(t.slice(11,16))}</b>`:''}`
}
function refreshTimes(){
 for(const id of ['start','end','tableStart']){
   const label=$(id+'Display');
   if(!label)continue;
   const t=$(id).value,day=t.slice(0,10);
   label.innerHTML=`<b>${esc(t.slice(11,16))}</b><small>${esc(shortDay(day))}</small>`
 }
}
function changeClock(id,value){
 // The end drags an untouched default start with it, never one the player has set.
 if(id==='start')sessionOrigin.startSet=true;
 if(id==='end'&&!sessionOrigin.startSet&&(mode==='new'||working.quick==='later')&&value&&working.end&&working.start){
   $('start').value=shift(working.start,(ms(value)-ms(working.end))/60000)
 }
 $(id).value=value;preview()
}
function editClock(id){
 const field=$(id),{label,dayOnly}=field.dataset;
 if(!modal.contains(field))return pickTime(label,field.value,value=>changeClock(id,value));
 pickTime(label,field.value,value=>{
   if(value===field.value)return;
   field.value=value;
   $(id+'Display').innerHTML=dateValue(value);
   field.dispatchEvent(new Event('input',{bubbles:true}))
 },dayOnly==='true',!!field.closest('.handMemo'))
}
function pickTime(title,initial,apply,dayOnly=false,clearable=false){
 const pad=n=>String(n).padStart(2,'0'),layer=modal.open?aux:modal;
 if(!Number.isFinite(ms(dayOnly?initial+'T00:00':initial)))initial=clock();
 let day=initial.slice(0,10),month=day.slice(0,7)+'-01';
 const dial=(n,label)=>`<div class="timeWheel" role="group" aria-label="${label}">${Array.from({length:n},(_,i)=>`<button type="button" data-tick="${i}">${pad(i)}</button>`).join('')}</div>`;
 const topBar=dayOnly?
  `<div class="datePicked" id="datePicked" aria-live="polite"></div>`:
  `<div class="dateSteps"><button type="button" aria-label="${T('前一天')}" id="prevDate">‹</button>
  <button type="button" id="dateLabel" aria-expanded="false"></button>
  <button type="button" aria-label="${T('后一天')}" id="nextDate">›</button></div>`;
 const body=`
  ${topBar}
  <div id="dateGrid" ${dayOnly?'':'hidden'}></div>
  ${dayOnly?'':`<div class="timeWheels">${dial(24,T('时'))}<b>:</b>${dial(60,T('分'))}</div>`}
  <div class="row"><button type="button" id="timeNow">${T(dayOnly?'本日':'现在')}</button>
  ${clearable?`<button type="button" id="clearDate" class="sub">${T('清除')}</button>`:''}
  <button type="button" id="applyClock" class="primary grow"></button></div>`;
 if(layer===modal)sheet(title,body);
 else{
   aux.innerHTML=`<div class="stack clockPicker"><div class="spread"><h2 id="auxTitle">${esc(title)}</h2>${btn(T('取消'),'auxClose','sub')}</div>${body}</div>`;
   const picker=aux.firstElementChild;
   aux.addEventListener('close',()=>picker.remove(),{once:true});
   aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
 }
 const grid=$('dateGrid'),dateBtn=$('dateLabel'),datePicked=$('datePicked'),confirm=$('applyClock'),wheels=[...layer.querySelectorAll('.timeWheel')];
 const row=wheels[0]?.firstElementChild.getBoundingClientRect().height;
 function read(w){return Math.max(0,Math.min(w.children.length-1,Math.round(w.scrollTop/row)))}
 function time(){return wheels.map(w=>pad(read(w))).join(':')}
 function refresh(){
   const label=day.replaceAll('-','/')+' · '+weekday(day);
   if(dateBtn)dateBtn.textContent=label;
   if(datePicked)datePicked.textContent=label;
   confirm.textContent=T('确定')+'   '+(dayOnly?shortDay(day):shortDay(day)+' '+time());
   for(const w of wheels){
     w.querySelector('.picked')?.classList.remove('picked');
     w.children[read(w)].classList.add('picked')
   }
 }
 function set(t){
   day=t.slice(0,10);month=day.slice(0,7)+'-01';
   if(dayOnly)calendar();
   else{
     wheels[0].scrollTop=Number(t.slice(11,13))*row;
     wheels[1].scrollTop=Number(t.slice(14,16))*row
   }
   grid.hidden=!dayOnly;
   if(dateBtn)dateBtn.setAttribute('aria-expanded',String(dayOnly));
   refresh()
 }
 function calendar(){
   const year=Number(month.slice(0,4)),mon=Number(month.slice(5,7));
   const todayYear=Number(pokerDay(clock()).slice(0,4));
   const minY=Math.min(2020,year-4,todayYear-5),maxY=Math.max(todayYear+2,year+2);
   const years=Array.from({length:maxY-minY+1},(_,k)=>minY+k);
   const first=new Date(month+'T00:00Z').getUTCDay(),next=TS.addDays(month,32).slice(0,7)+'-01';
   const days=Number(TS.addDays(next,-1).slice(-2));
   grid.innerHTML=`<div class="calBar"><button type="button" data-step="-1" aria-label="${T('上个月')}">‹</button>
    <div class="calYM">
     <select id="calYear" aria-label="${T('年份')}">${years.map(y=>`<option value="${y}" ${y===year?'selected':''}>${I18n.latin?y:y+T('年')}</option>`).join('')}</select>
     <select id="calMonth" aria-label="${T('月份')}">${Array.from({length:12},(_,m)=>`<option value="${m+1}" ${m+1===mon?'selected':''}>${I18n.month(m+1)}</option>`).join('')}</select>
    </div>
    <button type="button" data-step="1" aria-label="${T('下个月')}">›</button></div>
    <div class="dateCells">${weekdays().map(d=>`<small>${d}</small>`).join('')}${'<i></i>'.repeat(first)}${Array.from({length:days},(_,i)=>{
     const date=month.slice(0,8)+pad(i+1);
     return `<button type="button" data-day="${date}" class="${day===date?'on':''}">${i+1}</button>`
    }).join('')}</div>`;
   const syncYM=()=>{month=`${$('calYear').value}-${pad(Number($('calMonth').value))}-01`;calendar()};
   $('calYear').onchange=syncYM;$('calMonth').onchange=syncYM
 }
 if(dateBtn)dateBtn.onclick=()=>{grid.hidden=!grid.hidden;dateBtn.setAttribute('aria-expanded',String(!grid.hidden));if(!grid.hidden)calendar()};
 grid.onclick=e=>{
   const {step,day:date}=e.target.dataset;
   if(step){month=TS.addDays(month,step==='1'?32:-1).slice(0,7)+'-01';calendar()}
   if(date)set(date+'T'+time())
 };
 if($('prevDate'))$('prevDate').onclick=()=>set(TS.addDays(day,-1)+'T'+time());
 if($('nextDate'))$('nextDate').onclick=()=>set(TS.addDays(day,1)+'T'+time());
 for(const w of wheels){
   w.onscroll=refresh;
   w.onclick=e=>{if(e.target.dataset.tick!=null){w.scrollTop=Number(e.target.dataset.tick)*row;refresh()}}
 }
 $('timeNow').onclick=()=>set(dayOnly?pokerDay(clock()):clock());
 function finish(value){
   try{apply(value);layer.close()}
   catch(e){toast(e.message)}
 }
 if(clearable)$('clearDate').onclick=()=>finish('');
 confirm.onclick=()=>finish(dayOnly?day:day+'T'+time());
 set(initial)
}
function durationSheet(){
 const end=working.end,m=(ms(end)-ms(working.start))/60000;
 if(!Number.isFinite(ms(end))){$('end').focus();return toast(T('请先填写结束时间'))}
 const maximum=Venues.rule(working)?.mins??180;
 const presets=[30,60,90,120,150,180].filter(n=>n<maximum).concat(maximum);
 const length=n=>n<60?n+T('分'):dur(n);
 sheet(T('修改时长'),`<div class="spread"><small>${T('固定结束时间')}</small><b>${esc(end.replace('T',' '))}</b></div>
 <div class="timePresets">${presets.map(n=>btn(length(n),'useMinutes:'+n)).join('')}</div>
 <div class="three minuteStep">
   ${btn(T('−5 分'),'adjust:sessionMinutes:-5')}
   <label><span class="srOnly">${T('总分钟数')}</span><input id="sessionMinutes" type="number" inputmode="numeric" min="1" max="1440" value="${Number.isInteger(m)&&m>0?m:''}"><span aria-hidden="true">${T('分')}</span></label>
   ${btn(T('＋5 分'),'adjust:sessionMinutes:5')}
 </div>
 <div class="spread durationStart"><small>${T('开始时间')}</small><b id="proposedStart" class="accent" aria-live="polite"></b></div>
 ${btn(T('应用时长'),'useMinutes','primary')}`);
 const field=$('sessionMinutes'),apply=modal.querySelector('[data-do="useMinutes"]');
 const choices=modal.querySelectorAll('.timePresets button'),[minus,plus]=modal.querySelectorAll('.minuteStep button');
 field.onfocus=()=>field.select();
 field.oninput=()=>{
   const n=field.valueAsNumber,ok=Number.isInteger(n)&&field.validity.valid;
   minus.disabled=!ok||n-5<1;
   plus.disabled=!ok||n+5>1440;
   choices.forEach((el,i)=>el.setAttribute('aria-pressed',String(n===presets[i])));
   $('proposedStart').textContent=ok?shift(end,-n).replace('T',' '):'—';
   apply.textContent=T('应用时长')+(ok?' · '+length(n):'');
   apply.disabled=!ok
 };
 field.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();applyMinutes(field.valueAsNumber)}};
 field.oninput()
}
function applyMinutes(n){
 if(!Number.isInteger(n)||n<1||n>1440||page!=='form'||!$('sessionMinutes'))return;
 $('start').value=shift(working.end,-n);
 modal.close();preview()
}
function preview(){
 const d=collect(),r=Venues.rule(d),m=(ms(d.end)-ms(d.start))/60000,c=settlementAmounts(d);
 refreshTimes();
 $('duration').innerHTML=Number.isFinite(m)&&m>0?durationText(m,d,true):T('核对时间');
 if($('quickHint'))$('quickHint').hidden=m!==r.mins;
 if(d.kind==='plo'){
   $('stackInfo').textContent=T('买入合计')+' '+(valid(d.buy)&&valid(d.entry)?fmt(d.buy+d.entry):'—')
 }else{
 $('paceEstimate').textContent=m>0&&TS.validHph(d.hph)?'≈ '+handCount(fmt(TS.estimatedHands({mins:m,hph:d.hph}))):'—';
 $('extraInfo').textContent=fmt(c.fee)+' · '+d.hph+'/h'+(d.note.trim()?' · ✓':'');
 for(const el of root.querySelectorAll('.pacePresets button'))el.setAttribute('aria-pressed',String(+el.textContent===d.hph));
 if(d.arrival){
   const issue=arrivalIssue(d),label=$('arrivalLabel');
   label.textContent=issue||(onTime(d)?T('准时'):T('晚到 {0} 分钟',minuteGap(d.arrival.tableStart,d.start)));
   label.classList.toggle('neg',!!issue);
   $('arrivalToggle').textContent=T(onTime(d)?'恢复晚到':'改为准时')
 }
 const halfKey=root.querySelector('.halfKey');
 if(halfKey)halfKey.setAttribute('aria-pressed',String(!!(r&&d.entry===r.halfFee)));
 root.querySelector('.waiveKey').setAttribute('aria-pressed',String(d.entry===0));
 }
 // A blank payout only becomes zero on save. An explicit or estimated zero is known.
 const showNet=valid(d.cash)&&Number.isFinite(c.net),admin=c.fee-d.misc;
 $('pnl').innerHTML=showNet?amt(c.net):'—';
 $('formula').textContent=showNet?`${fmt(c.cash)} ${T('− 本金')} ${fmt(d.buy+c.rb)} ${admin===0&&d.entry===0?'· '+T('免服'):T('− 行政费')+' '+fmt(admin)}${d.misc?` ${T('− 杂费')} `+fmt(d.misc):''}`:'';
 if($('costExplanation')){
   const base=sessionOrigin.baseline,unchanged=TS.settlementAmounts(d,base);
   const manual=['fee','n','rb'].some(k=>unchanged[k]!==base[k])||!TS.settlementDiff(d).length;
   const button=root.querySelector('[data-do="reconcile"]');
   button.hidden=manual;
   button.textContent=T(sessionOrigin.reconcile?'保留账本总额':'按明细重算');
   $('costExplanation').textContent=T(manual||sessionOrigin.reconcile?'将按当前明细计算，保存前请确认。':'沿用账本总额。只改备注或时间不会重算费用。');
   if(showNet&&!manual&&!sessionOrigin.reconcile)$('formula').textContent=`${fmt(c.cash)} ${T('− 本金')} ${fmt(d.buy+c.rb)} − ${T('总费用')} ${fmt(c.fee)}`
 }
 previewCash(d);
 let msg=[];
 if(r&&m>r.mins+10)msg.push(`${T('超过标准')} `+(m-r.mins)+` ${T('分钟')}`);
 if(ms(d.end)>Date.now()+600000)msg.push(T('结束时间晚于现在'));
 if(games().some(e=>e.id!==d.id&&e.start<d.end&&e.end>d.start))msg.push(T('与其他牌局时间重叠'));
 $('warn').textContent=msg.join(' · ');
 const summary=$('editSummary');
 if(summary){
  const diffs=editing&&sessionOrigin?.baseline?sessionChanges(sessionOrigin.baseline,d):[];
  summary.hidden=!diffs.length;
  summary.textContent=diffs.length?T('已改动 {0} 项：{1}',diffs.length,diffs.map(x=>x[0]).join('、')):''
 }
}
async function finish(){
 preview();const d=working,amounts=settlementAmounts(d);
 if(d.kind==='plo'){
   if(!valid(d.buy)||!d.buy||d.startChips!==''&&(!valid(d.startChips)||!d.startChips)||d.rebuys.some(x=>!valid(x.buy)||!x.buy))throw Error(T('请核对买入本金与起始码量'))
 }else{
 if(!TS.validHph(d.hph)||!valid(d.entry)||!valid(d.misc))root.querySelector('.quickExtras').open=true;
 if(!TS.validHph(d.hph)){$('hph').focus();throw Error(T('请填写大于 0 的每小时手数'))}
 }
 if(![amounts.cash,d.entry,d.misc,...d.rebuys.map(x=>x.fee)].every(valid)||d.chips!==''&&!valid(d.chips))throw Error(T('请核对实领、码量和费用，金额请填非负整数'));
 const mins=(ms(d.end)-ms(d.start))/60000;
 if(!Number.isInteger(mins)||mins<=0||mins>1440)throw Error(T('请核对开始、结束日期和时长'));
 const issue=arrivalIssue(d);
 if(issue)throw Error(issue);
 if($('warn').textContent&&!await ask(T('核对时间'),$('warn').textContent+T('。仍要按当前时间保存吗？'),T('仍然保存')))return;
 if(d.hph>=100&&!await ask(T('核对手数/h'),T('确认每小时打 {0} 手吗？',d.hph),T('仍然保存')))return;
 if(editing&&sessionOrigin?.baseline){
  const diffs=sessionChanges(sessionOrigin.baseline,d);
  if(diffs.length&&!await ask(T('确认保存以下修改？'),T('共 {0} 项改动，确认后写入账本。',diffs.length),T('确认保存'),false,diffPreview(diffs)))return
 }
 let e={...d,rebuys:d.rebuys.map(({halfAuto,auto,...x})=>x),...amounts,mins};
 if(isQuick(e))delete e.quick;
 // Persist the ordinary on-time shape. Keep the original draft intact until confirmation.
 if(onTime(e))delete e.arrival;
 if(!d.arrival&&Array.isArray(e.log)&&e.log.length){
   const s0=ms(e.start),s1=ms(e.end);
   e.log=e.log.map(x=>x?.type==='seat'&&manualSeat(x)?{...x,at:s0}:
     x?.type==='seat'&&x.title==='换桌/补记阵容'?{...x,at:Math.min(s1,Math.max(s0,x.at))}:x)
 }
 if(e.kind==='cash')TS.setPace(e);
 if(!e.chips||d.cash==='')delete e.cashEstimated;
 const original=editing&&db.events.find(x=>x.id===e.id);
 if(original&&(original.chips!==e.chips||original.cash!==e.cash||e.cashEstimated))delete e.payoutException;
 
 if(e.line){e.flags=['已在本机修改，原账见第 '+e.line+' 行'];e.sourceMins??=e.rawMins;e.rawMins=mins}
 const before=editing?original:mode==='live'?draft():null,session=sessionOrigin.club;
 change(()=>{
   if(session){
     db.club={...Club.marksOf(db),[session.sid]:e.id};
     if(session.figures)db.clubSeen={...Club.seenOf(db),[session.sid]:session.figures}
   }
   if(e.kind==='cash')Venues.adopt(e);
   if(editing)db.events=db.events.map(x=>x.id===d.id?e:x);else db.events.push(e);
   if(before&&Venues.venue(before)!==Venues.venue(e))followVenue(e);
   if(mode==='live')db.draft=null
 });
 Usage.note(e.cashEstimated?'savedEstimate':'savedActual');
 leaveSession(e);toast(`${T(e.cashEstimated?'已保存预估净利':'已保存　本场')} `+signed(e.net)+` ${T('元')}`+Venues.elsewhere(e))
}
const seatTypes={me:'本人',reg:'常客',fun:'娱乐',unknown:'待观察',away:'暂离',out:'空位'};
const storedSeatName=s=>s.anonymous&&s.type==='unknown'?'有人':(s.type==='away'&&s.name?'暂离·':'')+(s.name||seatTypes[s.type]);
const seatName=s=>personAt(s)?.name||s.name||T(s.type==='away'?'空位':storedSeatName(s));
const seated=()=>draft()?TS.tableAt(draft().log):plan.seats;
// Screen coordinates run clockwise, starting just right of the dealer at 12 o'clock.
// Offsets relative to each seat place the dealer disk on the felt, even for a dead BTN.
const dealerOffsets=[[-24,83],[-31,47],[-31,9],[9,-30],[81,-24],[19,-24],[91,-30],[131,9],[131,47],[124,83]];
function buttonChip(i,withBets=false){
 const [x,y]=!withBets&&(i===4||i===5)?[50,-41]:dealerOffsets[i];
 return `<i class="btnChip" style="left:${x}%;top:${y}%" aria-hidden="true">D</i>`
}
const seatsPos=[[72,11],[90.6,30],[90.6,57],[78.5,80],[59.5,89],[40.5,89],[21.5,80],[9.4,57],[9.4,30],[28,11]];
function logEvent(ev){
 change(()=>draft().log.push({...ev,at:Date.now()}));go('table')
}

const anonymous=()=>({type:'unknown',anonymous:true});
const numbers=Array.from({length:9},(_,i)=>i+2);
function fillPlan(count,me=0){
 const seats=Array.from({length:10},()=>({type:'out'}));
 seats[me]={type:'me'};
 for(let i=1;i<count;i++)seats[(me+i)%10]=anonymous();
 return {seats,button:null}
}
let plan=fillPlan(8),planTool='people';
const activeCount=seats=>seats.filter(TS.inPlay).length;
const meIndex=seats=>seats.findIndex(s=>s.type==='me');
// A saved lineup is not a session. It has no clock, blind counter or seat log.
function savePlan(next,player){
 if(activeCount(next.seats)<2)throw Error(T('至少保留两人'));
 change(()=>{
   if(player&&!personById(player.id))db.players.push(player);
   db.setup=next
 });
 plan=next;modal.close();render()
}
function resizePlan(n){
 const {seats,button}=plan,me=meIndex(seats);
 const fixed=seats.map((s,i)=>s.playerId||i===me||i===button&&TS.inPlay(s));
 if(fixed.filter(Boolean).length>n)throw Error(T('请先移走多出的玩家或调整 BTN'));
 const next=seats.map((s,i)=>fixed[i]?s:{type:'out'});
 const free=next.flatMap((s,i)=>s.type==='out'&&(i!==button||n===10)?[i]:[]);
 while(activeCount(next)<n)next[free.splice(Math.floor(Math.random()*free.length),1)[0]]=anonymous();
 savePlan({seats:next,button})
}
function changePlan(i){
 const next=clone(plan),{seats,button}=next,me=meIndex(seats);
 if(planTool==='people'){
   if(i===me){planTool='me';render();return}
   seatNo=i;
   seatSheet(i);
   return
 }
 if(planTool==='fill'){
   if(i===me)throw Error(T('请先点「我坐哪」调整本人位置'));
   seats[i]=seats[i].type==='out'?anonymous():{type:'out'};
 }else if(planTool==='me'){
   [seats[i],seats[me]]=[seats[me],seats[i]];
   planTool='people'
 }else{
   next.button=button===i?null:i;planTool='people'
 }
 savePlan(next)
}
function felt(seats,button,setup,sub,advance=''){
 return `<div class="felt ${setup?'setupFelt':''}">
 <div class="oval"><div><b>${activeCount(seats)} ${T('人在桌')}</b><small>${esc(sub)}</small>${advance}</div></div>
 <div class="dealerMark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2q0-6 8-6t8 6v2"/></svg>${T('荷官')}</div>
 ${seats.map((s,i)=>{
   const p=personAt(s),name=seatName(s),marked=i===button;
   const label=I18n.seat(i+1)+' '+name+(marked?` ${setup?T('· 起始 BTN'):'· BTN'}`:'');
   return btn(`<small>${I18n.seat(i+1)}</small><span>${esc(name)}</span>${marked?buttonChip(i):''}`,
     (setup?'arrange:':'seat:')+i,'seat '+s.type+(p?' linked':''),
     `aria-label="${esc(label)}" style="${p?'--player:'+tones[p.tone]+';':''}left:${seatsPos[i][0]}%;top:${seatsPos[i][1]}%"`)
 }).join('')}</div>`
}
function openingHint(seats,start){
 if(!start)return T('选起始 BTN 可推算首段手数。跳过则从首次 BB 开始计圈。');
 const {button,dead,first}=TS.dealAt(seats,start.button);
 const bb=T(start.hands?'开场 BB 在 {0} 号 · 你到 BB 前打 {1}':'开场 BB 在 {0} 号 · 你从 BB 开始，首圈按整圈计',start.bb+1,handCount(start.hands));
 if(!dead)return bb;
 return '<b>'+T('首手 BTN {0} 号（空位） → 下一手 BTN {1} 号',button+1,first+1)+'</b><br>'+bb
}
// Actual seating is always the session start. The table clock affects
// the planned finish and rebuy window, never the player's duration.
let late=null;
const minuteGap=(a,b)=>(ms(b)-ms(a))/60000;
const lateChoices=[10,15,30,60];
function lateTimes(){
 const start=late.at;
 return {start,tableStart:shift(start,-late.minutes)}
}
function lateControls(){
 const {start,tableStart}=lateTimes();
 const custom=!lateChoices.includes(late.minutes);
 return `<div class="lateClock">
 <div class="spread"><small>${T('已开场（分钟）')}</small>${btn(T('开场 {0} · 入座 {1} ›',tableStart.slice(11),start.slice(11)),'lateEdit','sub')}</div>
 ${seg('elapsed',custom?'custom':late.minutes,[...lateChoices.map(n=>[n,n]),['custom',custom?late.minutes+' ✎':T('自填')]],'lateChoices')}</div>`
}
const lateMax=()=>Math.max(...Venues.choices().map(([k])=>Venues.rule(k)?.mins||0),180)-1;
function lateEditor(){
 const {start}=lateTimes();
 sheet(T('晚到入座'),`${dateField('seatedAt',T('入座时间 · 台北'),start)}
 ${input('elapsedMins',T('入座时已开场几分钟'),late.minutes,'number','required max="'+lateMax()+'"')}
 <small id="clockPreview"></small>${btn(T('保存'),'lateSave','primary')}`);
 const update=()=>{
   const n=$('elapsedMins').valueAsNumber,s=$('seatedAt').value;
   $('clockPreview').textContent=s&&valid(n)&&n>0&&n<=lateMax()?T('牌局开场 {0} · 个人计时从入座开始',date(shift(s,-n))):T('请填 1～{0} 分钟',lateMax())
 };
 $('elapsedMins').oninput=$('seatedAt').oninput=update;update()
}
function lateHint(seats,entry){
 const {seat,position,mode,opening}=entry;
 if(!position)return `<div class="openingHint">${T('点入座时的 BTN 判断位置，跳过则只记时间和座号。')}</div>`;
 const special=mode!=='direct';
 const desc=T('我在 {0} 号 · {1}',seat+1,position);
 let hint=openingHint(seats,opening);
 if(mode==='wait')hint=opening?
   T('首手 CO · BTN {0} 号 · 到 BB 前打 {1}',opening.button+1,handCount(opening.hands)):
   T('当前人数没有 CO，拿牌后请设置首手 BTN。');
 return `<div class="arrivalHint">
   <div class="spread"><b>${desc}</b>${special?seg('post',mode,[['wait',T('等到 CO')],['post',T('补 SB + BB')]],'seg lateMode'):''}</div>
   <div class="openingHint">${hint}</div>
 </div>`
}
const onTime=d=>!!d.arrival&&d.arrival.tableStart===d.start;
function arrivalIssue(d){
 if(!d.arrival)return '';
 const gap=minuteGap(d.arrival.tableStart,d.start);
 if(gap<0)return T('开场不能晚于入座');
 if(gap>=Venues.rule(d).mins)return T('晚到须少于 {0} 分钟',Venues.rule(d).mins);
 if(!onTime(d)&&!validArrival(d))return T('请核对入座时间和已过分钟数');
 if(d.log.slice(1).some(x=>x.at<ms(d.start)))return T('入座不能晚于现场记录');
 return ''
}
function arrivalText(d){
 const a=d.arrival,mins=minuteGap(a.tableStart,d.start);
 if(a.button==null)return T('晚到 {0} 分钟',mins)+' · '+I18n.seat(a.seat+1);
 const mode=a.mode==='wait'?T('等到 CO'):a.mode==='post'?T('补 SB + BB'):T('直接入局');
 const btnInfo=T(' · 入座 BTN {0} 号',a.button+1);
 return T('晚到 {0} 分钟',mins)+' · '+T('我在 {0} 号 · {1}',a.seat+1,a.position||T('未设'))+btnInfo+' · '+mode
}
function arrivalSummary(d){
 if(!d.arrival)return '';
 return `<div class="arrivalSummary"><b>${T('开场 {0} · 入座 {1}',date(d.arrival.tableStart),date(d.start))}</b><small>${esc(arrivalText(d))}</small></div>`
}
function setupTable(){
 if(!Venues.choices().length)return Venues.addStake();
 const {seats,button}=plan,me=meIndex(seats),first=TS.opening(seats,button);
 const help=planTool==='people'?T('单点座位入座或换座，长按编辑玩家'):planTool==='me'?T('点你坐的位置'):planTool==='btn'?T(late?'点入座时的 BTN':'点第一手的 BTN，空位也可以'):T('点座位切换空位和有人');
 return `${late?lateControls():''}
 <div class="spread setupLabel"><b>${T('起始人数')}</b><small>${T('含本人 · 无需填写昵称')}</small></div>
 ${seg('count',activeCount(seats),numbers.map(n=>[n,n]),'seatNumbers')}
 ${felt(seats,button,true,help)}
 ${seg('tool',planTool,[['people',T('排玩家')],['fill',T('调空位')],['me',`${T('我坐哪 ·')} ${me+1}${T('号')}`],['btn',T(late?'入座 BTN':'起始 BTN')+(first?' · '+(button+1)+T('号'):'')]],'seg seatModes')}
 ${late?lateHint(seats,TS.lateEntry(seats,button,late.post)):`<div class="openingHint">${openingHint(seats,first)}</div>`}
 <div class="spread setupLabel"><b>${T(late?'选择级别开桌':'选级别开桌才计时')}</b></div>
 ${Venues.flag()}<div class="stack stakeOptions${late?' lateStakes':''}">${Venues.choices().map(([k,title])=>{
    const left=Venues.rule(k).mins-(late?.minutes||0);
    if(late){
      const time=left>0?T('剩 {0} 分钟',left):T('已结束');
      return btn(`<b>${esc(title)}</b><span>${I18n.chips(Venues.rule(k).chips)}</span><span>${time}</span>`,'start:'+k,'outline',left<=0?'disabled':'')
    }
    const time=Venues.rule(k).mins+' '+T('分钟　›');
    return btn(`<div class="spread"><b>${esc(title)}</b><span>${I18n.chips(Venues.rule(k).chips)} · ${time}</span></div>`,'start:'+k,'outline',left<=0?'disabled':'')
 }).join('')}</div>`
}
function startGame(i){
 const e=fresh(i,true),{seats,button}=plan;
 let first=TS.opening(seats,button);
 if(late){
   const {start,tableStart}=lateTimes();
   if(start>clock()||late.minutes>=Venues.rule(i).mins)throw Error(T('请核对入座时间和已过分钟数'));
   const {opening,...entry}=TS.lateEntry(seats,button,late.post);
   e.arrival={...entry,tableStart};first=opening;
   e.start=start;e.end=shift(tableStart,Venues.rule(i).mins);
   e.entry=Venues.rate(e,Venues.rule(i).mins-late.minutes)
 }
 const title=`${late?'入座':'开桌'} · ${activeCount(seats)} 人 · 本人 ${meIndex(seats)+1} 号`+(button!=null?` · BTN ${button+1} 号`:'');
 e.log.push({type:'seat',source:'live',at:late?ms(e.start):Date.now(),title,seats:clone(seats),opening:first});
 change(()=>{db.draft=e;delete db.setup});
 Usage.note('tableStarted');
 late=null;plan=fillPlan(activeCount(seats),meIndex(seats));planTool='people';go('table')
}
const initialDeal=d=>d.log.filter(e=>e.opening).at(-1)?.opening;
// D can be advanced visually before the first BB tap. A deal never counts as a BB.
function dealMarker(log){
 let opening,button,no=1,seats,atDeal;
 for(const ev of log){
   if(ev.seats)seats=ev.seats;
   if(ev.opening){
     opening=ev.opening;button=opening.button;no=1;atDeal=seats
   }else if(ev.type==='deal'){button=ev.button;no=ev.no;atDeal=seats}
   else if(ev.type==='bb')return null;
 }
 if(!opening||!atDeal)return null;
 // Lock the blinds when a hand starts, but skip new vacancies when moving D.
 const deal=TS.dealAt(atDeal,button);
 if(!deal||(!deal.dead&&no===1))return {button};
 const sub=T('第 {0} 手 · SB {1} · BB {2}',no,deal.sb+1,deal.bb+1);
 const next=no<=(opening.hands||opening.n)?TS.dealAt(seats,button)?.first:null;
 return {button,no,sub,next}
}
function sizeFor(d){
 const n=activeCount(TS.tableAt(d.log));
 return d.wheel?.active===n&&numbers.includes(d.wheel?.n)?d.wheel.n:Math.max(2,n)
}
// Disclosure state belongs to this view, never to the saved ledger.
let orbitDraftId=null;
function mountOrbitPanel(){
 const panel=$('orbitPanel');if(!panel)return;
 const id=draft().id;
 panel.ontoggle=()=>{
   if(!panel.isConnected)return;
   orbitDraftId=panel.open?id:null;
   if(panel.open)mountWheel()
 };
 if(panel.open)mountWheel()
}
function counter(d,o){
 const first=initialDeal(d),initial=!o.taps,partial=initial&&first&&first.hands>0;
 const label=partial?`${T('到大盲 · 记')} ${handCount(first.hands)}`:initial&&!first?T('首次到大盲 · 记起点'):T('又到大盲 · 记一圈');
 const info=initial?(partial?T(d.arrival?.mode==='wait'?'从首手开始计，跳过的牌不计':'按开场座位计算，不含当前 BB'):first?T('开场已在 BB，下次到 BB 时点一次'):T('可先点座位补设起始 BTN')):`${T('已记')} ${handCount(+o.hands.toFixed(1))}`+(o.full?' · '+(I18n.en&&o.full===1?'1 orbit':o.full+` ${T('个整圈')}`):` ${T('· 开场首段')}`)+(o.hph&&o.mins>=3?' · '+o.hph.toFixed(1)+` ${T('手/时')}`:'');
 const left=initial&&(!first||partial)?`<div class="openingCount"><small>${T(d.arrival?'首手 BTN':'起始 BTN')}</small><b>${first?(first.button+1)+` ${T('号')}`:T('未设')}</b></div>`:
 `<div class="wheelFrame"><small>${T('本圈人数')}</small><div id="wheel" role="group" aria-label="${T('本圈人数，左右滑动')}">${numbers.map(n=>btn(n,'roll:'+n,n===sizeFor(d)?'centered':'',`aria-label="${n} ${T('人')}"`)).join('')}</div></div>`;
 return `<div class="counterRow">${left}${btn(label,'bb','primary')}</div>
 <div class="spread counterInfo"><small>${info}</small>${o.laps.length?btn(T('校正上段'),'fix','sub small accent'):initial?btn(T('设置 BTN'),'opening','sub small accent'):`<small>${T('滑动调整人数')}</small>`}</div>`
}
function mountWheel(){
 const w=$('wheel');if(!w||w.readCount)return;
 const d=draft(),buttons=[...w.children],step=buttons[1].offsetLeft-buttons[0].offsetLeft;
 const position=()=>Math.min(10,Math.max(2,2+Math.round(w.scrollLeft/step)));
 let last=sizeFor(d),timer;
 const highlight=()=>{
   last=position();
   buttons.forEach((b,i)=>{b.classList.toggle('centered',i+2===last);b.setAttribute('aria-pressed',String(i+2===last))})
 };
 function remember(){
   if(!w.isConnected||!w.closest('details').open||d!==draft()||decision.open)return;
   const n=position();
   if(n!==sizeFor(d))try{change(()=>d.wheel={active:activeCount(seated()),n})}catch(e){toast(T(e.message))}
 }
 w.setCount=n=>{w.scrollLeft=(n-2)*step;highlight();remember()};
 w.readCount=position;
 w.scrollLeft=(last-2)*step;highlight();
 w.addEventListener('scroll',()=>{highlight();clearTimeout(timer);timer=setTimeout(remember,160)},{passive:true});
 w.onwheel=ev=>{if(Math.abs(ev.deltaY)>Math.abs(ev.deltaX)){ev.preventDefault();w.setCount(Math.max(2,Math.min(10,last+Math.sign(ev.deltaY))))}};
 w.onkeydown=ev=>{if(['ArrowLeft','ArrowRight'].includes(ev.key)){ev.preventDefault();w.setCount(Math.max(2,Math.min(10,last+(ev.key==='ArrowLeft'?-1:1))))}}
}
function openingSheet(){
 const seats=seated();
 sheet(T(draft().arrival?'首手 BTN':'起始 BTN'),`<small>${T('首手从 BTN 顺时针下一位在座玩家开始发牌。BTN 在空位时，下一手才移到这位玩家。你在')} ${meIndex(seats)+1} ${T('号。')}</small>
 <div class="two">${seats.map((s,j)=>btn(`${j+1} ${T('号 ·')} ${esc(seatName(s))}`,'openBtn:'+j,initialDeal(draft())?.button===j?'on':'')).join('')}</div>`)
}
async function logBlind(d){
 const prev=d.log.filter(x=>x.type==='bb').at(-1),first=initialDeal(d),at=Date.now();
 const partial=!prev&&first?.hands>0;
 const hands=partial?first.hands:!prev&&!first?null:($('wheel')?.readCount()??sizeFor(d));
 if(prev&&at-prev.at<180000&&!await ask(T('确认完成一圈？'),`${T('距上次 BB 不足 3 分钟，本圈将计')} ${hands} ${T('手。')}`,T('记录这一圈')))return;
 const title=hands==null?'BB · 起点':partial?'BB · 开场首段':'BB · 完成一圈';
 change(()=>{
   if(hands&&!partial)d.wheel={active:activeCount(seated()),n:hands};
   d.log.push({type:'bb',at,title,hands,partial})
 });go('table',{top:root.scrollTop})
}
function logLabel(ev){
 return esc(logTitle(ev))+(ev.type==='bb'&&ev.hands?` · ${ev.corrected?`${T('校正为')} `:''}${handCount(ev.hands)}`:'')
}
function liveNote(d){
 return `<label class="liveNoteField"><span>${T('本场随手记')}</span><textarea id="liveNote" rows="2" placeholder="${T('随时记下桌况、思路或杂项，结算时自动带入牌局备注…')}">${esc((pendingNote?.id===d.id?pendingNote.value:d.note)||'')}</textarea></label>`
}
function quickTable(d){
 return `<div class="stack liveTools quickLive">
 <div class="spread tableTitle"><h2>${d.venueId||Venues.multi()?esc(Venues.summary(d)):fmt(d.stake)+' '+T('限时')}</h2><span class="pill">${T('●　进行中')}</span></div>
 <small>${d.quick==='timed'?esc(quickTimeLabel(d)):T('结算时再确认时长。')}</small>
 <div class="spread"><h3 class="${d.rebuys.length?'gold':''}">${T('重购')} ${d.rebuys.length} ${T('组')}</h3>${btn(T('＋ 加一组'),'livebuy','outline smallbtn')}</div>
 ${trackingPanel(d)}
 ${HandBook.forSession(d.id,true)}
 ${sessionTableBox(d)}
 ${gradePicker(d,'live')}
 ${liveNote(d)}
 ${btn(T('结束并结算'),'settle','primary full')}
 ${btn(T('放弃本场草稿'),'discard','sub neg')}</div>`
}
function table(){
 const d=draft();if(!d)return setupTable();
 if(isQuick(d))return quickTable(d);
 const seats=seated(),o=TS.orbits(d.log);
 const count=t=>seats.filter(s=>s.type===t).length;
 const marker=dealMarker(d.log);
 const advance=marker?.next!=null?btn(T('下一手 · BTN {0} 号 ›',marker.next+1),'nextDeal','nextDeal'):'';
 const text=o.taps?`${T('已记')} ${handCount(+o.hands.toFixed(1))}`:marker?.sub||T('单点玩家编辑笔记，长按入座或换座');
 return `<div class="spread tableTitle"><h2>${d.venueId||Venues.multi()?esc(Venues.summary(d)):fmt(d.stake)+' '+T('限时')}</h2><span class="pill">${T('●　进行中')}</span></div>
 <div class="spread"><small>${T('限时桌　·')}　${d.start.slice(11)} ${T(d.arrival?'入座':'开场')}</small>${btn(`${T('预计')} `+d.end.slice(11)+` ${T('结束 ›')}`,'planned','sub small')}</div>
 ${d.arrival?`<small class="arrivalLive">${esc(arrivalText(d))}</small>`:''}
 ${felt(seats,marker?.button,false,text,advance)}
 <div class="tableCounts"><span>${T('常客')} <b>${count('reg')}</b></span><span>${T('娱乐')} <b>${count('fun')}</b></span><span>${T('未分类')} <b>${count('unknown')}</b></span><span>${T('空位')} <b>${count('out')}</b></span></div>
 <div class="stack liveTools">
 <div class="two">${btn('Rebuy · '+d.rebuys.length+` ${T('组')}`,'livebuy',d.rebuys.length?'rebuyCount':'')}${btn(T('结束并结算'),'settle','primary')}</div>
 ${trackingPanel(d,o)}
 ${liveNote(d)}
 <div class="spread"><h3>${T('现场记录')}</h3>${d.log.length>1?btn(T('撤回最后一条'),'undo','sub'):''}</div>
 ${d.log.slice().reverse().map(ev=>`<small>${clock(ev.at).slice(11)}　${logLabel(ev)}</small>`).join('')}
 ${btn(T('放弃本场草稿'),'discard','sub neg')}</div>`
}
// Both entry points show the same available players first, then occupied seats.
function seatGroups(seats,query,existing,render,excludeId=null,swapHint=false){
 const at=new Map();
 seats.forEach((s,i)=>{if(s.playerId)at.set(s.playerId,i)});
 return playerGroups(at,query,p=>p===existing||p.id===excludeId,render,T(swapHint?'已在桌 · 点选换座':'已在桌'),swapHint)
}
function playerGroups(at,query,exclude,render,takenLabel,swapHint=false){
 const order=['reg','fun',...customRoles().map(r=>r.id),'unknown','taken'];
 const groups=Object.fromEntries(order.map(k=>[k,[]])),key=nicknameKey(query);
 for(const p of db.players){
   if(exclude(p))continue;
   if(key&&!nicknameKey([p.name,p.tags,displayTags(p.tags),roleNameOf(p),T(classes[p.type])].join(' ')).includes(key))continue;
   const bucket=at.has(p.id)?'taken':roleKeyOf(p);
   (groups[bucket]||groups[p.type]).push(p)
 }
 return Object.entries(groups).map(([type,list])=>{
   if(!list.length)return '';
   const label=type==='taken'?takenLabel:(roleById(type)?.name||T(classes[type]));
   const rows=list.sort((a,b)=>a.name.localeCompare(b.name,I18n.current==='vi'?'vi':'zh-Hant',{numeric:true})).map(p=>{
     const i=at.get(p.id),title=[p.name,roleNameOf(p),displayTags(p.tags)].filter(Boolean).join(' · ');
     const content=`<i aria-hidden="true" style="background:${tones[p.tone]}"></i><span>${esc(p.name)}</span>${i==null?'':`<small>${I18n.seat(i+1)}${swapHint?' ⇄':''}</small>`}`;
     return render(p,content,`title="${esc(title)}"`,i)
   });
   return `<div class="seatGroup${type==='taken'?' taken':''}"><small>${esc(label)} · ${list.length}</small><div class="seatGrid">${rows.join('')}</div></div>`
 }).join('')
}
function seatSheet(i){
 seatNo=i;const s=seated()[i],me=s.type==='me',empty=s.type==='out',d=draft(),current=personAt(s);
 const btnSeat=!d||!TS.orbits(d.log).taps?btn(T(!d&&late?'入座 BTN':d?.arrival?'首手 BTN':'起始 BTN'),'openBtn:'+i,'sub'):'';
 const roleButtons=[['reg','set:reg',T('常客')],['guest','set:guest',T('娱乐玩家')],['unknown','set:unknown',T('待观察')],...customRoles().map(r=>[r.id,'setRole:'+r.id,r.name])];
 sheet(`${i+1} ${T('号 ·')} ${seatName(s)}`,`
 ${!me&&(current||s.name)?`<div class="spread poolCurrent"><div><b>${esc(current?.name||s.name)}</b> <small>${current?esc(roleNameOf(current)):T(seatTypes[s.type])}</small></div>
  <div class="row">${current?btn(T('编辑笔记'),'editSeated:'+i,'sub small accent'):''}${btn(T('取消入座'),'set:anon','sub small neg')}</div></div>`:''}
 ${me?'':`<div class="stack seatSearch"><input id="nickname" type="search" autocomplete="off" enterkeyhint="done" aria-label="${T('昵称')}" placeholder="${T('搜索玩家或输入新昵称')}" maxlength="32">
 <div id="seatQuick" aria-live="polite"></div>
 <div class="seatTypeGrid" id="seatTypes">${roleButtons.map(([key,actKey,label])=>btn(esc(label),actKey,'outline',`data-role-label="${esc(label)}"`)).join('')}</div></div>`}
 <div class="seatTools">${me?'':btn(T('我坐这里'),'set:me','sub')}${btn(T('换座'),'swap','sub')}
 ${me?'':empty?btn(T('设为有人'),'set:anon','sub'):btn(T('设为空位'),'set:out','sub')}${btnSeat}</div>
 ${me?'':`<div id="seatLibrary"><b>${T('从玩家库入座')}</b><div id="seatPlayers"></div></div>`}`);
 if(me)return;
 refreshSeatChoices();
 ClubTable.suggest(i);
 $('nickname').onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return;
   e.preventDefault();
   const found=$('seatQuick').querySelector('button:not([data-swap])');
   if(found)found.click();else e.target.blur()
 }
}
function refreshSeatChoices(){
 const name=$('nickname').value.trim(),existing=name&&personByName(name),seats=seated(),currentId=seats[seatNo]?.playerId;
 const from=existing?seats.findIndex(s=>s.playerId===existing.id):-1,swap=from>=0&&from!==seatNo;
 const quick=$('seatQuick');
 quick.hidden=!name;
 quick.innerHTML=!name?'':existing?
   btn(`<span>${esc(existing.name)} · ${esc(roleNameOf(existing))}</span><b>${swap?I18n.seat(from+1)+' · '+T('换座'):T('选择入座')}</b>`,'player:'+existing.id,'spread primary full',swap?'data-swap':''):
   `<small>${T('新昵称加入玩家库')}</small>`;
 // With a player in the seat and no new name, a class button would only unseat that player.
 $('seatTypes').hidden=!!existing||!name&&!!(currentId||seats[seatNo]?.name);
 for(const b of $('seatTypes').children){
   const label=b.dataset.roleLabel;
   b.textContent=name?'＋ '+T('新增为')+label:label
 }
 const groups=seatGroups(seats,name,existing,(p,content,attrs)=>btn(content,'player:'+p.id,'seatPick',attrs),currentId,true);
 $('seatLibrary').hidden=!groups;
 $('seatPlayers').innerHTML=groups
}

// The same picker links a profile to a hand snapshot or to the current table.
// Seat data only changes after a profile is tapped or a new one is saved.
function openSeatPool(i,seats,assign){
 const s=seats[i],current=personAt(s),taken=new Map();
 seats.forEach((seat,j)=>{if(seat.playerId)taken.set(seat.playerId,j)});
 const action=(key,text,cls='',more='')=>`<button type="button" data-pool="${key}" class="${cls}" ${more}>${text}</button>`;
 const title=I18n.seat(i+1)+' · '+T('从玩家库入座');
 sheet(title,`<div id="seatPool">
   <div class="stack" id="poolPicker">
    ${current||s.name?`<div class="spread poolCurrent"><b>${esc(current?.name||s.name)}</b>${action('anon',T('解除关联'),'sub small')}</div>`:''}
    <div class="row poolSearch"><input type="search" maxlength="32" id="poolQuery" aria-label="${T('搜索昵称或标签')}" placeholder="${T('搜索昵称或标签')}">
     ${action('new','＋ '+T('新建玩家'),'hbLaunch smallbtn')}</div>
    <div class="poolList" id="poolList"></div>
   </div>
   <div id="poolCreate" class="stack" hidden>
    <div class="spread">${action('back','‹ '+T('玩家库'),'sub small accent')}<b>${T('新建玩家')}</b></div>
    ${input('poolName',T('昵称'),'','text',`maxlength="32" placeholder="${T('牌桌上用的名字')}"`)}
    ${profileOptions({type:'unknown',tone:noTone})}
    ${action('save',T('新建并入座'),'primary full')}
   </div>
 </div>`);
 const query=$('poolQuery'),name=$('poolName');
 function showMatches(){
   $('poolList').innerHTML=seatGroups(seats,query.value,null,(p,content,attrs,pos)=>
      action('pick:'+p.id,content,'seatPick',attrs+(pos==null?'':' disabled')))||
      `<div class="empty">${T(db.players.length?'没有匹配的玩家':'尚无玩家档案')}</div>`
 }
 showMatches();query.oninput=showMatches;
 $('seatPool').onclick=e=>{
   const control=e.target.closest('[data-pool]');
   if(!control||control.disabled)return;
   const [k,id]=control.dataset.pool.split(':');
   $('err').textContent='';
   if(k==='new'||k==='back'){
     $('poolPicker').hidden=k==='new';$('poolCreate').hidden=k!=='new';
     modal.scrollTop=0;
     if(k==='new'){
       name.value=query.value.trim()||(!current&&s.name)||'';
       name.focus()
     }
     return
   }
   try{
     let p=null;
     if(k==='save'){
       const values=profileValues(name.value);
       p={...newProfile(values.name,values.type),...values,handNotes:[]};
       if(!p.role)delete p.role
     }else if(k==='pick'){
       p=personById(id);
       if(!p||taken.has(p.id))throw Error(T('这位玩家已在其他座位'))
     }else if(k!=='anon')return;
     assign(p);
     closeSheet()
   }catch(err){toast(err.message)}
 }
}
function holdSeat(el){
 const i=Number(el.dataset.do.split(':').pop());
 if(el.closest('.hbTable'))return HandBook.pickPlayer(i);
 if(draft())return seatSheet(i);
 const seats=seated(),p=personAt(seats[i]);
 if(p)return editPerson(p,i);
 seatSheet(i)
}
// A held pointer can release over a newly opened bottom sheet. Ignore that
// compatibility click, but never swallow the user's next tap or keyboard click.
(()=>{
 let press=null,suppress=false;
 const longTarget=node=>node?.closest?.('.felt:not(.sessionFelt) button.seat, #tagPicker button[data-raw], .choices label[data-role-id]');
 function cancel(){
   if(press)clearTimeout(press.timer);
   press=null
 }
 function open(el){
   cancel();
   if(!el.isConnected||decision.open||aux.open)return;
   if(el.matches('.felt button.seat')&&document.querySelector('dialog[open]'))return;
   suppress=true;
   try{
     if(el.matches('.felt button.seat'))holdSeat(el);
     else if(el.dataset.raw!=null)removePresetTag(el.dataset.raw);
     else if(el.dataset.roleId)removeCustomRole(el.dataset.roleId)
   }catch(err){toast(err.message)}
 }
 document.addEventListener('pointerdown',e=>{
   cancel();
   if(!e.isPrimary)return;
   suppress=false;
   const el=longTarget(e.target);
   if(!el||e.button!==0)return;
   press={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>open(el),480)}
 },true);
 document.addEventListener('pointermove',e=>{
   if(press&&e.pointerId===press.id&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10){
     cancel();suppress=true
   }
 },true);
 for(const event of ['pointercancel','pointerup','scroll'])document.addEventListener(event,cancel,true);
 window.addEventListener('blur',cancel);
 document.addEventListener('contextmenu',e=>{
   const el=longTarget(e.target);
   if(!el)return;
   e.preventDefault();
   if(e.button===2&&e.pointerType!=='touch')open(el)
 });
 document.addEventListener('click',e=>{
   if(!suppress||!e.detail)return;
   suppress=false;e.preventDefault();e.stopImmediatePropagation()
 },true)
})();

function setSeat(type,name='',profile=null){
 const seats=clone(seated()),i=seatNo;
 
 const player=profile||(name?(personByName(name)||profileForRole(name,type)):null);
 if(player)type=player.type;
 const j=seats.findIndex(s=>type==='me'?s.type==='me':player&&s.playerId===player.id);
 if(j>=0&&j!==i)return swapSeats(j);
 if(seats[i].type==='me'&&type!=='me')throw Error(T('请先把本人移到另一个座位'));
 seats[i]=type==='anon'?anonymous():{type,name:player?.name||name,playerId:player?.id};
 if(!draft())return savePlan({...plan,seats},player);
 change(()=>{if(player&&!personById(player.id))db.players.push(player);draft().log.push({type:'seat',seats,at:Date.now(),title:`${i+1} 号 · ${storedSeatName(seats[i])}`})});go('table')
}
function swapSeats(j){
 const seats=clone(seated()),i=seatNo;
 [seats[i],seats[j]]=[seats[j],seats[i]];
 if(!draft())return savePlan({...plan,seats});
 logEvent({type:'seat',seats,title:`${i+1} 号与 ${j+1} 号换座`})
}

function rivals(h){return h.opponents||[{cards:h.villain,playerId:h.playerId}]}
const streetName=n=>T(['翻前','','','翻牌','转牌','河牌'][n]);
const poolName=i=>i?T('边池 {0}',i):T('主池');
function potTable(pots,people,dead,cost){
 const rows=TS.playerEV(pots,dead);
 // For manually specified pots, report gross payouts if equal matched layers
 // don't explain Hero's entered cost. Do not guess opponents' net costs.
 const netKnown=dead>=0&&dead<pots[0].amount&&Math.abs(rows[0].paid-cost)<1e-7&&
   rows.every(r=>r.cells.every(c=>!c||Number.isInteger(c.contribution)));
 const sameStreet=pots.every(p=>p.boardCount===pots[0].boardCount);
 const table=net=>`<div class="evGrid"><table><thead><tr><th>${T('玩家')}</th>
    ${pots.map((p,i)=>`<th>${poolName(i)}${sameStreet?'':`<small>${streetName(p.boardCount)}</small>`}<small>${fmt(p.amount)}</small></th>`).join('')}
    ${pots.length>1?`<th>${T('合计')}</th>`:''}</tr></thead>
    <tbody>${rows.map((r,i)=>`<tr><th>${esc(people[i])}</th>
    ${r.cells.map(c=>c?`<td>${net?amt(roundEV(c.net)):fmt(c.payout)}<small>${equityPct(c.share)}</small></td>`:
      `<td class="dim" aria-label="${T('不参与')}">—</td>`).join('')}
    ${pots.length>1?`<td>${net?amt(roundEV(r.net)):fmt(r.expected)}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
 const skip=rows[0].cells.filter(c=>!c).length;
 return `<div class="evByPot"><div class="spread wrap"><b>${T(netKnown?'各家净 EV · 码':'预期分回 · 码')}</b>
   <small>${sameStreet?streetName(pots[0].boardCount):''}</small></div>
   ${table(netKnown)}
   ${skip?`<small>${T('我不参与')} · ${pots.map((p,i)=>rows[0].cells[i]?'':poolName(i)).filter(Boolean).join('、')}</small>`:''}
   ${netKnown?`<details><summary>${T('预期分回 · 码')}</summary>${table(false)}</details>`:`<small>${T('手填金额无法还原各家成本，仅列预期分回。')}</small>`}</div>`
}
function poolRows(h){
 if(!h.pots&&!h.chipNotes?.autoSplit)return '';
 const players=rivals(h),people=[T('我'),...players.map((x,i)=>personById(x.playerId)?.name||T('对手')+' '+(i+1))];
 const pots=h.pots||[{amount:h.pot,eligible:people.map((_,i)=>i),boardCount:TS.cards(h.board||'').length,
   equities:[h.eq,...players.map(p=>p.eq)]}];
 if(!h.pots&&pots[0].equities.some(eq=>!Number.isFinite(eq)))return '';
 return potTable(pots,people,h.chipNotes?.dead??0,h.cost)
}
function handFaces(cards){
 try{
   return TS.cards(cards).map(c=>`<span class="cardText ${Odds.suitClass(c)}" aria-label="${H.notation(c)}">${Odds.face(c)}</span>`).join(' ')
 }catch{return esc(cards)}
}
const equityPct=eq=>(eq*100).toFixed(2)+'%';
// Hero's share of the money in the pot, which is the equity the hand needs to break even.
const potOdds=(cost,pot,pots)=>valid(cost)&&pot>0&&cost<=pot?
 `<div class="spread potOdds"><span>${T(pots?.some(p=>p.eligible&&!p.eligible.includes(0))?'底池赔率 · 投入 ÷ 可争底池':'底池赔率 · 投入 ÷ 总池')}</span><b>${equityPct(cost/pot)}</b></div>`:'';
// Older multiway records store Hero's equity only. Reconstruct opponent
// shares from the saved cards without changing the ledger or Hero's result.
async function fillSeatEquity(id,h,opponents){
 const row=$(id);
 if(!row)return;
 try{
   const players=[h.hero,...opponents.map(o=>o.cards)].map(s=>({cards:TS.cards(s)}));
   if(players.some(r=>r.cards.length!==2))return;
   const x=await H.calculate(players,TS.cards(h.board||''),10000,()=>{if(!row.isConnected)throw Error()});
   if(!row.isConnected||!x.exact||Math.abs(x.results[0].eq-h.eq)>.0001)return;
   row.querySelectorAll('.seatEquity').forEach((node,j)=>{if(j)node.textContent=equityPct(x.results[j].eq)})
 }catch{/* Old notes may lack complete cards. Leave the missing values blank. */}
}
// Both columns use the same nominal chip value as TS.handResult. Round only for display.
function handMoney(e,res){
 if(res.delta==null)return '';
 const rule=TS.priceRule(e);
 const amount=chips=>amt(roundEV(chips*rule.buy/rule.chips))+' '+T('元');
 return `<div class="two handMoney">${stat(T('本手实际折算'),amount(res.actualNet))}${stat(T('本手 EV 折算'),amount(res.expectedNet))}</div>
   <p>${T('每 {0} 码折 {1} 元，仅用于估算 EV。',fmt(rule.chips),fmt(rule.buy))}${I18n.latin?' ':''}${T('实际净利加上各手差额，得到 EV 净利。实领不变。')}</p>`
}
function handRows(e,context=''){
 return (e.hands||[]).map((_,i)=>handRow(e,i,context)).join('')
}
function handRow(e,i,context=''){
   const h=e.hands[i];
   const opponents=rivals(h),res=TS.handResult(h,e);
   const commands=context?btn(icon('pencil')+T('编辑'),`editHand:${context}:${i}:${e.id}`,'sub editEV',`aria-label="${T('编辑此手')}"`)+
     btn(icon('trash')+T('删除此手'),`dropHand:${context}:${i}:${e.id}`,'sub removeEV'):'';
   const total=opponents.length+1,id='equity-'+uid();
   const seat=(name,cards,eq,j=0)=>{
     const stack=h.chipNotes?.stacks[j],invested=h.chipNotes?.invested[j];
     return `<div class="showSeat"><small>${esc(name)}</small><span class="hole">${cards?handFaces(cards):'—'}</span><b class="seatEquity">${Number.isFinite(eq)?equityPct(eq):'—'}</b>
       ${stack!=null?`<small class="blue">${T('码量')} ${fmt(stack)}</small>`:''}
       ${invested!=null&&!h.chipNotes.autoSplit?`<small>${T('投入')} ${fmt(invested)}</small>`:''}</div>`
   };
   const vs=opponents.map((r,j)=>seat(personById(r.playerId)?.name||T('对手')+' '+(j+1),r.cards,total===2?1-h.eq:r.eq,j+1)).join('');
   if(total>2&&opponents.some(o=>!Number.isFinite(o.eq)))queueMicrotask(()=>fillSeatEquity(id,h,opponents));
   return `<article class="handRead showdown">
    <div class="row evHandHead"><div class="spread showHead"><b>${e.hands.length>1?'#'+(i+1)+' · ':''}${h.pots?T('主池'):h.street?esc(T(h.street)):'All-in'} · ${total} ${T('人')}</b><span>${T('可争底池')} <b class="blue">${fmt(h.pot)}</b> ${T('码')}</span></div>${commands}</div>
    ${h.omaha?`<small class="dim">PLO${h.omaha} · ${omahaMethod(h.simulated,h.count)}</small>`:''}
    <div class="showSeats${h.omaha?' ploFaces':''}" id="${id}" style="--players:${Math.min(total,h.omaha?2:4)}">${seat(T('我'),h.hero,h.pots?.[0].equities[0]??h.eq)}${vs}</div>
    ${h.board?`<div class="showBoard"><small>${T('公共牌')}</small><span class="hole">${handFaces(h.board)}</span></div>`:''}
    ${poolRows(h)}
    <div class="three showResult">${stat(T('实际净码'),amt(res.actualNet))}${stat(T('EV 净码'),amt(roundEV(res.expectedNet)))}${stat(T(res.delta==null?'EV − 实际':'净码差额'),amt(roundEV(res.chips)))}</div>
    <details class="handMath"><summary class="fold"><span>${T('底池明细')}</span>${res.delta==null?'':`<b><span class="evLabel">${T('EV − 实际')}</span> ${amt(roundEV(res.delta))} ${T('元')}</b>`}</summary>
     ${handMoney(e,res)}
     <div class="two">${stat(T('本人净投入'),fmt(h.cost))}${stat(T(h.pots?'加权权益':'我的权益'),equityPct(h.eq))}${stat(T('实际分回'),fmt(h.got))}${stat(T('预期分回'),fmt(res.expected))}</div>
     ${potOdds(h.cost,h.pot,h.pots)}
     ${h.chipNotes?.dead?`<small>${T('额外死钱')} ${fmt(h.chipNotes.dead)} ${T('码')}</small>`:''}
     <p>${T('净码差额 = EV 净码 − 实际净码。按未取整的权益计算。')}</p>
    </details>
    ${h.note?`<p class="showNote">${esc(h.note)}</p>`:''}
    </article>`
}
function pairedRunLog(e,index){
 const h=e.hands[index];
 // Live hands have a paired log entry. Backfilled hands can have none.
 // Match by occurrence as older imports can share a timestamp.
 if(h.at!=null&&e.log?.length){
   const ordinal=e.hands.slice(0,index).filter(x=>x.at===h.at).length;
   let seen=0;
   const logIndex=e.log.findIndex(x=>x.type==='hand'&&x.at===h.at&&seen++===ordinal);
   return logIndex
 }
 return -1
}
function removeEVHand(e,index){
 const logIndex=pairedRunLog(e,index);
 if(logIndex>=0)e.log.splice(logIndex,1);
 e.hands.splice(index,1)
}
const runTarget=(context,id)=>context==='saved'?db.events.find(e=>e.id===id&&TS.canRun(e)):
  context==='live'?draft():context==='form'?working:null;
async function dropHand(context,index,id){
 const target=()=>runTarget(context,id);
 const e=target(),h=e?.hands?.[index];
 if(!h||e.id!==id||decision.open)return;
 const pending=context==='form'&&!sessionOrigin.storedHands.has(h);
 const saved=()=>context!=='form'?target():mode==='live'?draft():db.events.find(x=>x.id===id&&TS.canRun(x));
 const stored=pending?null:saved();
 const cards=[h.hero,...rivals(h).map(o=>o.cards)];
 const preview=`<div class="handRead evDeletePreview">${cards.map(c=>`<span class="hole">${handFaces(c)}</span>`).join('<small>vs</small>')}</div>`;
 const summary=`${e.start.replace('T',' ')} · #${index+1} · ${T('可争底池')} ${fmt(h.pot)}`;
 const isSettled=context==='saved'||context==='form'&&mode==='edit'&&!pending;
 const impact=isSettled&&stored?TS.evSummary([{...stored,hands:[h]}]):null;
 const effect=impact?(impact.used?T('本场 EV 变化 {0} 元，实际净利不变。',signed(roundEV(-impact.delta))):T('仅供复盘，删除不影响总览 EV。')):'';
 const note=pending?T('只移除这手未保存的记录。'):[effect,T('确认后立即删除，保留牌局和其他手牌。')].filter(Boolean).join('\n');
 if(!await ask(T('删除这手 All-in EV？'),summary+'\n'+note,T('删除此手'),true,preview))return;
 if(target()!==e||e.hands[index]!==h)return;
 const top=modal.scrollTop,scroll=root.scrollTop;
 const expanded=root.querySelector('.evHelp')?.open;
 if(!pending){
   // Only touch this hand in storage. Do not commit other pending form edits.
   if(!stored||stored!==saved()||stored.id!==id||JSON.stringify(stored.hands?.[index])!==JSON.stringify(h))
     throw Error(T('手牌已变动，请重新打开牌局。'));
   change(()=>removeEVHand(stored,index))
 }
 if(context==='form'){
   removeEVHand(e,index);
   if(!pending&&stored&&sessionOrigin?.baseline)sessionOrigin.baseline.hands=clone(stored.hands)
 }
 render();
 const list=root.querySelector('.evHelp');
 if(expanded&&list)list.open=true;
 root.scrollTop=scroll;
 const message=pending?T('已移除未保存的手牌'):T('已删除 1 手 All-in EV');
 if(context==='saved'){detail(e,message);modal.scrollTop=top}
 else toast(message)
}
function handSummary(e){
 if(!e.hands?.length)return '';
 const adj=TS.adjustment(e);
 return `<div class="evSession"><div class="spread wrap"><b>All-in EV · ${handCount(e.hands.length)}</b>
 ${adj.used?`<small>${T('本场 EV 净利')} <b>${amt(evTotal(e.net,adj.delta))}</b></small>`:`<small>${T('仅供复盘')}</small>`}</div></div>`
}
// The saved fee already includes each rebuy fee and any miscellaneous costs.
const netAtPayout=(e,cash)=>cash-e.buy-e.rb-e.fee;
function confirmationPreview(e,cash){
 if(!valid(cash))return `<span class="neg">${T('实领须为非负整数')}</span>`;
 const q=TS.cashQuote(e,e.chips);
 return `<span>${cashGap(cash-q.face)}</span><span>${T('确认后净利')} <b>${amt(netAtPayout(e,cash))}</b></span>`
}
function settlementStacks(total){
 if(!total)return '';
 // One white stack = 20 × 5,000. Keep the remainder separate from full stacks.
 const full=Math.floor(total/100000),rest=HandBook.chipGroups(total%100000);
 const piles=[],mountain=full>=6;
 let width,height=48;
 if(mountain){
   // Back to front: six stacks form 1 + 2 + 3. Fill new rows from the front.
   // Cap the illustration at five rows even for very large custom games.
   const shown=Math.min(15,full);
   let rows=3;
   while((rows+1)*(rows+2)/2<=shown)rows++;
   const extra=shown-rows*(rows+1)/2;
   const baseWidth=32+(rows-1+(extra?1:0))*29;
   height+=13*(rows-1);
   for(let row=1;row<=rows;row++){
     const size=row+(row>rows-extra?1:0);
     for(let col=0;col<size;col++){
       piles.push([5000,20,baseWidth/2+(col-(size-1)/2)*29,6.5+13*(row-1)])
     }
   }
   const step=rest.length?Math.min(22,68/rest.length):0;
   width=baseWidth+step*rest.length;
   rest.forEach(([v,n],i)=>piles.push([v,n,baseWidth-16+(i+1)*step,height-6.5-n*1.75]))
 }else{
   const line=[...Array.from({length:full},()=>[5000,20]),...rest];
   const gaps=line.length-1,step=gaps?Math.min(23,70/gaps):0;
   width=32+step*gaps;
   const base=24+Math.max(...line.map(([,n])=>n))*.875;
   line.forEach(([v,n],i)=>piles.push([v,n,16+i*step,base-n*1.75]))
 }
 const badge=full>15?`<i class="endCount" aria-hidden="true">${fmt(full)} ${I18n.word('叠','疊','stacks','chồng')}</i>`:'';
 return `<svg class="endStacks${mountain?' chipMountain':''}" data-full="${full}" width="${width}" height="${mountain?56:48}" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">${piles.map(([value,count,x,y])=>{
   const h=count*1.75;
   return `<g class="endPile" data-value="${value}" data-count="${count}" transform="translate(${x} ${y})">
    <path fill="var(--chip)" stroke="var(--edge)" d="M-15 0h30v${h}a15 5 0 0 1-30 0Z"/>
    <path fill="none" stroke="var(--rim)" stroke-width="3.5" d="M-11 3v${h}M0 5v${h}M11 3v${h}"/>
    <path fill="none" stroke="var(--edge)" opacity=".72" stroke-width=".9" d="${Array.from({length:count},(_,j)=>'M-15 '+((j+1)*1.75)+'a15 5 0 0 0 30 0').join('')}"/>
    <ellipse rx="15" ry="5.5" fill="var(--chip)" stroke="var(--edge)"/>
    <ellipse rx="12.6" ry="4.3" fill="none" stroke="var(--rim)" stroke-width="2.6" stroke-dasharray="4 7.2"/>
    <ellipse rx="9" ry="3" fill="none" stroke="var(--rim)" stroke-width=".8"/>
   </g>`
 }).join('')}</svg>${badge}`
}
function settlementChips(e){
 return `<span class="endChips${e.chips>=1e7?' longCount':''}">${settlementStacks(e.chips)}<span>${T('结算码量')}${e.payoutException?` <em class="outlier">${T('特例')}</em>`:''}<strong class="blue">${fmt(e.chips)}</strong></span></span>`
}
function pendingCash(e){
 return `<div class="pendingCash">
   <div class="spread">${settlementChips(e)}<span class="endStatus gold">${T('待确认')}${e.structure?'':'<span>'+T('未含前三名奖金')+'</span>'}</span></div>
   ${quoteSteps(TS.cashQuote(e,e.chips),e)}
   <div class="confirmFields">
     ${input('actualCash',T('实领 NT$ · 可修改'),e.cash,'number',`required data-id="${esc(e.id)}" aria-describedby="actualPreview"`)}
     ${btn(T('确认实领'),'confirmCash:'+e.id,'primary')}
   </div>
   <div class="row confirmAdjust">${adjustButtons('actualCash',e.cash,e.structure?.round)}</div>
   <output id="actualPreview" for="actualCash">${confirmationPreview(e,e.cash)}</output>
 </div>`
}
function confirmCash(e){
 const field=$('actualCash');
 if(!modal.open||!field||!e?.cashEstimated||!TS.canRun(e)||field.dataset.id!==e.id)return;
 const cash=field.valueAsNumber;
 if(!valid(cash)){field.focus();return}
 change(()=>{
   e.cash=cash;e.net=netAtPayout(e,cash);
   delete e.cashEstimated;
   
 });
 typedPayout=null;
 modal.close();render();toast(T('已确认实领 {0} 元',fmt(cash)))
}
function settlementCheck(e,readOnly=false){
 const check=TS.payoutDetail(e);
 if(!check)return '';
 const {face,estimate,gap,difference}=check;
 if(e.chips===0&&e.cash===0)return `<small>${T('结算')} 0 ${T('码')} · ${T('打光')}</small>`;
 if(e.cashEstimated)return pendingCash(e);
 const label=difference===null?T('码面值')+' '+moneyValue(face)
   :difference===0?T('与预估一致'):T(difference>0?'比预估多 {0} 元':'比预估少 {0} 元',fmt(Math.abs(difference)));
 return `<details class="payCheck">
   <summary class="fold">${settlementChips(e)}<b class="endStatus">${label}</b></summary>
   ${estimate===null?'':quoteSteps(TS.cashQuote(e,e.chips),e)}
   <div class="two">
    ${stat(T('实领 − 码面值'),(gap>0?'+':'')+moneyValue(gap))}
    ${difference===null?'':stat(T('实领 − 预估'),signed(difference))}
   </div>
   <p>${T('本场净利')}　${fmt(e.cash)} − ${fmt(e.buy+e.rb)} − ${fmt(TS.adminFee(e))}${TS.miscFee(e)?' − '+fmt(TS.miscFee(e)):''} = ${signed(e.net)}</p>
   ${!readOnly&&e.chips>0&&difference!=null?`<div class="spread exceptionRow"><small>${T('特例只从估算统计中排除，盈亏照常计入。')}</small>${btn(T(e.payoutException?'恢复常规':'标为特例'),'outlier:'+e.id,'smallbtn')}</div>`:''}
 </details>`
}
const H=Holdem;
let runout,picking,linkIndex;
function editRun(context,index,id){
 const e=runTarget(context,id),h=e?.hands?.[index];
 if(!h||e.id!==id||decision.open)return;
 const edit={context,index,id,original:JSON.stringify(h),top:modal.scrollTop,actual:$('actualCash')?.value,
   pending:context==='form'&&!sessionOrigin.storedHands.has(h)};
 handSheet(context==='saved'?e:null,edit)
}
function returnFromRun(edit,notice=''){
 const e=runTarget(edit.context,edit.id);
 if(!e||edit.context!=='saved'){
   modal.close();if(notice)toast(notice);return
 }
 detail(e,notice);
 if(edit.actual!=null&&$('actualCash')){
   $('actualCash').value=edit.actual;
   $('actualCash').dispatchEvent(new Event('input',{bubbles:true}))
 }
 modal.scrollTop=edit.top;
 const card=modal.querySelectorAll('.showdown')[edit.index];
 if(card&&notice){
   const status=modal.querySelector('.runNotice');
   if(status)card.before(status);
   const top=card.getBoundingClientRect().top-modal.getBoundingClientRect().top;
   if(top<36||top+card.offsetHeight>modal.clientHeight)modal.scrollTop+=top-44
 }
}
function runValues(){
 const s=runout;
 return JSON.stringify([s.rows.map(r=>[r.cards,r.playerId||'',r.stack||'']),s.dead,s.board,s.sides,s.mainStreet,!!s.split,
   ...['pot','cost','got','handnote'].map(k=>$(k).value)])
}
function handSheet(saved,edit=null,prefill=null){
 const session=saved||(prefill?.isLive?draft():page==='form'?working:draft()),h=edit?session.hands[edit.index]:null;
 const read=c=>{try{return TS.cards(c||'')}catch{return []}};
 const board=prefill?prefill.board.slice():read(h?.board),layers=h?.pots;
 const rows=prefill?[{cards:prefill.hero.slice()},...prefill.opps.map(o=>({cards:o.cards.slice(),playerId:o.playerId||''}))]:
   h?[{cards:read(h.hero)},...rivals(h).map(o=>({cards:read(o.cards),playerId:o.playerId||''}))]:[{cards:[]},{cards:[]}];
 const sides=prefill?.sides?prefill.sides.map(p=>({eligible:p.eligible.slice(),amount:String(p.amount),street:p.street??null})):
   (layers||[]).slice(1).map(p=>({eligible:p.eligible.slice(),amount:String(p.amount),street:p.boardCount===board.length?null:p.boardCount}));
 rows.forEach((r,i)=>{
   r.stack=String(h?.chipNotes?.stacks[i]??'');
   r.invested=String(h?.chipNotes?.invested[i]??'')
 });
 runout={rows,board,seats:TS.tableAt(session?.log||[]),roster:session?sessionSeatLists(session):[],version:0,edit,sides,session,holeCount:session?.kind==='plo'?session.holeCount:2,dead:String(h?.chipNotes?.dead??''),
   liveTarget:!!prefill?.isLive,sourceHandId:prefill?.sourceHandId,
   manual:h&&rows.every(r=>+r.stack>0)?(h.chipNotes?.autoSplit==null?'legacy':!h.chipNotes.autoSplit):false,
   mainStreet:prefill?(prefill.mainStreet??null):layers&&layers[0].boardCount!==board.length?layers[0].boardCount:null};
 Usage.begin('equity');
 const plo=runout.holeCount>2;
 sheet((edit?T('编辑跑马')+' · #'+(edit.index+1):'All-in EV')+(plo?' · PLO'+runout.holeCount:''),`<div class="stack runBody${plo?' ploRun':''}" style="--holes:${runout.holeCount}">
 ${edit?`<small class="accent">${T(edit.pending?'随牌局一起保存':'只更新此手，实际净利不变。')}</small>`:saved?`<small>${date(saved.start)} · ${plo?ploName(saved):saved.stake+' '+T('限时 · 保留原场次金额和时间')}</small>`:''}
 <small class="runIntro">${T(plo?'只选全下时已发的牌。比牌用 2 张底牌和 3 张公共牌':'只选 All-in 时已发的牌')}</small>
 <div id="runCards"></div>
 <div id="splitPreview"></div>
 <div id="runEquity" aria-live="polite"></div>
 <div class="potEntry">${input('pot','<span id="potLabel"></span>',prefill?.pot??layers?.[0].amount??h?.pot??'','number','required')}${btn(T('＋ 边池'),'sideAdd','outline smallbtn accent','id="sideAdd"')}</div>
 <div id="potLayers"></div>
 <div class="two"><div id="matchedCost" hidden></div>${input('cost',T('本人净投入'),prefill?.cost??h?.cost??'','number','required')}${input('got','<span id="gotLabel"></span>',prefill?.got??h?.got??'','number','required')}</div>
 <div id="playerResults"></div>
 <div id="runQuote" role="status" hidden></div>
 ${input('handnote',optionalLabel('位置与备注'),prefill?.note??h?.note??'','text')}
 <small>${T('请扣除未跟注退回的码量。未知底牌可记在牌局备注。')}</small></div>
 ${btn(T(edit?'保存修改':'计算权益并记录'),'equity','primary',`id="compute" data-session="${saved?.id||''}" disabled`)}`);
 drawRun();runout.initial=runValues();previewEquity()
}
function runName(i){
 return i?personById(runout.rows[i].playerId)?.name||T('对手')+' '+i:T('我')
}
function chipField(k,i,value,title){
 const label=i===''?title:runName(i)+' '+title;
 return `<label class="quickChips"><span>${title}</span>
  <input id="${k}${i}" type="number" min="0" step="1" inputmode="numeric" data-chip="${k}" data-seat="${i}" aria-label="${esc(label)} · ${T('选填')}" placeholder="${T('选填')}" value="${esc(value)}"></label>`
}
function chipNotes(){
 const read=v=>v==null||v===''?null:Number(v);
 // Preserve the optional contribution notes in 0.8.7 backups. Never use them
 // to calculate a stack split or demand that the user enter them again.
 const stacks=runout.rows.map(r=>read(r.stack)),invested=runout.rows.map(r=>read(r.invested)),dead=read(runout.dead);
 return [...stacks,...invested,dead].some(v=>v!=null)?{stacks,invested,dead,autoSplit:!!runout.split}:null
}
function stackPlan(){
 const s=runout,stacks=s.rows.map(r=>r.stack?Number(r.stack):null);
 return TS.splitPots(stacks,Number(s.dead||0))
}
function syncStacks(redraw=false){
 const s=runout,available=stackPlan(),plan=s.manual?null:available;
 const before=JSON.stringify(poolLayers());
 if(plan){
   // Keep manual entries intact if the last stack is cleared or the user switches back.
   if(!s.split)s.previous={pot:$('pot').value,cost:$('cost').value,mainStreet:s.mainStreet,sides:s.sides};
   $('pot').value=plan.pots[0].amount;$('cost').value=plan.cost;
   s.sides=plan.pots.slice(1).map((p,i)=>({eligible:p.eligible,amount:String(p.amount),
      street:i===plan.pots.length-2?null:s.sides[i]?.street??null}));
   if(!s.sides.length)s.mainStreet=null
 }else if(s.split){
   const old=s.previous;
   $('pot').value=old.pot;$('cost').value=old.cost;
   s.mainStreet=old.mainStreet;s.sides=old.sides;
   if(s.mainStreet>=s.board.length)s.mainStreet=null;
   for(const p of s.sides)if(p.street>=s.board.length)p.street=null;
   s.previous=null
 }
 s.split=plan;
 $('cost').readOnly=!!plan;
 $('cost').closest('label').hidden=!!plan;
 $('matchedCost').hidden=!plan;
 if(plan)$('matchedCost').innerHTML=`<small>${T('本人有效码量')}</small><b class="blue">${fmt(plan.cost)}</b>`;
 $('pot').closest('.potEntry').hidden=!!plan;
 const box=$('splitPreview');
 if(plan){
   const refund=plan.refund?`<small class="gold">${esc(T('退回 {0} {1} 码',runName(plan.refundSeat),fmt(plan.refund)))}</small>`:'';
   box.innerHTML=`<div class="spread"><b class="accent">${T('自动分池')}</b>
      ${btn(T('改为手填'),'poolMode:manual','sub')}</div>
     <div class="splitAmounts">${plan.pots.map((p,i)=>`<span>${poolName(i)} <b class="blue">${fmt(p.amount)}</b></span>`).join('')}</div>
     <div class="splitAmounts">${refund}${+s.dead?`<small>${T('Pot 死钱')} ${fmt(+s.dead)} · ${T('只进主池')}</small>`:''}</div>`
 }else{
   box.innerHTML=`<div class="spread"><small>${T(+s.dead?'手填底池须包含死钱':'填齐码量后自动分池')}</small>
    ${available?btn(T('按码量分池'),'poolMode:auto','sub accent'):''}</div>`
 }
 if(redraw)return;
 drawPools();
 if(before!==JSON.stringify(poolLayers()))previewEquity();
 else{showPoolShares();runQuote()}
}
function poolLayers(){
 const {rows,board,sides,mainStreet}=runout;
 return [{eligible:rows.map((_,i)=>i),boardCount:mainStreet??board.length},
   ...sides.map(p=>({eligible:p.eligible.slice(),boardCount:p.street??board.length}))]
}
function drawPools(){
 const {rows,board,sides,split}=runout,active=sides.length>0;
 $('sideAdd').hidden=rows.length<3||sides.length>=rows.length-2;
 $('potLabel').textContent=T(active?'主池码量 · 不含边池':rows.length>2?'底池码量 · 含本人投入':'可争总池码量 · 含本人投入，扣除未跟注退回');
 $('gotLabel').textContent=T(active?'本人实分合计':'实际分回码量');
 const layers=poolLayers();
 const streetBar=(k)=>!board.length||k===sides.length?'':`<div class="lockStreet"><small>${split?poolName(k)+' ':''}${T('锁定时')}</small>
   ${[0,3,4,5].filter(n=>n<=board.length).map(n=>btn(streetName(n),'lockPot:'+k+':'+n,n===layers[k].boardCount?'on':'')).join('')}</div>`;
 if(split){
   $('potLayers').innerHTML=sides.map((_,i)=>streetBar(i)).join('');
   return
 }
 $('potLayers').innerHTML=active?`${streetBar(0)}
 <small>${T('逐池填码量，点选能争该池的人。公共牌选到最后一池锁定时。')}</small>
 ${sides.map((p,i)=>`<div class="sideBox">
  <div class="sideTop"><b>${poolName(i+1)}${i===sides.length-1?`<small> · ${streetName(board.length)}</small>`:''}</b><input id="side${i}" type="number" inputmode="numeric" min="1" data-side="${i}" value="${esc(p.amount)}" placeholder="${T('码量')}" aria-label="${poolName(i+1)}">
    ${btn('×','sideRemove:'+i,'sub neg',`aria-label="${T('移除边池')} ${i+1}"`)}</div>
  <div class="poolSeats">${rows.map((r,j)=>{
    const label=runName(j);
    return btn(esc(label),'sideSeat:'+i+':'+j,'',`aria-pressed="${p.eligible.includes(j)}" ${layers[i].eligible.includes(j)?'':'disabled'}`)
  }).join('')}</div>${streetBar(i+1)}<small class="poolShare" id="poolShare${i}"></small></div>`).join('')}`:'';
}
function mapRunRows(origins){
 for(const p of runout.previous?.sides||runout.sides)p.eligible=origins.flatMap((old,j)=>p.eligible.includes(old)?[j]:[])
}
function changePool(k,i,j){
 const s=runout,ps=s.sides;
 if(k==='sideAdd'){
   if(ps.length>=s.rows.length-2)return;
   ps.push({eligible:[],amount:'',street:null})
 }else if(k==='sideRemove'){
   // When the last side pot goes away, do not leak later cards into the remaining pot.
   if(i===ps.length-1)s.board=s.board.slice(0,poolLayers()[i].boardCount);
   ps.splice(i,1);
   if(!ps.length)s.mainStreet=null;
   else ps.at(-1).street=null;
   drawRun();previewEquity();return
 }else if(k==='lockPot'){
   const n=j===s.board.length?null:j;
   if(i===0)s.mainStreet=n;else ps[i-1].street=n
 }else{
   const a=ps[i].eligible;
   if(a.includes(j))for(const p of ps.slice(i))p.eligible=p.eligible.filter(x=>x!==j);
   else if(poolLayers()[i].eligible.includes(j)){a.push(j);a.sort((x,y)=>x-y)}
 }
 drawPools();previewEquity();
 if(k==='sideAdd')$('side'+(ps.length-1)).scrollIntoView({block:'center'})
}
function runNumbers(){
 const read=id=>$(id).valueAsNumber;
 const data={pot:read('pot'),cost:read('cost'),got:read('got')};
 if(!valid(data.pot)||!data.pot)return null;
 if(runout.sides.length){
   if(!runout.result?.pots)return null;
   data.pots=runout.result.pots.map((p,i)=>({...p,amount:runout.split?runout.split.pots[i].amount:i?read('side'+(i-1)):data.pot}));
   if(!data.pots.every(p=>valid(p.amount)&&p.amount>0))return null;
   const t=TS.potTotals(data.pots);data.pot=t.pot;data.eq=t.eq
 }else data.eq=runout.result?.results[0].eq;
 return data
}
function runQuote(){
 const s=runout,box=$('runQuote');
 $('runEquity').hidden=!!(s.result&&s.split);
 $('playerResults').innerHTML='';
 box.hidden=true;box.textContent='';
 if(!s.result)return;
 const d=runNumbers();
 if(!d)return;
 const odds=potOdds(d.cost,d.pot,d.pots);
 if(!s.sides.length&&!s.edit&&!s.split){box.hidden=!odds;box.innerHTML=odds;return}
 if(d.pots||s.split){
   const pots=d.pots||[{...s.result.pots[0],amount:d.pot}];
   const method=s.holeCount>2&&s.split?`<small>${omahaMethod(!s.result.exact,s.result.count)}</small>`:'';
   $('playerResults').innerHTML=method+potTable(pots,s.rows.map((_,i)=>runName(i)),Number(s.dead||0),d.cost);
 }
 const validPayout=valid(d.got)&&d.got<=d.pot;
 const r=TS.handResult(d,s.session);
 const delta=validPayout&&r.delta!=null?roundEV(r.delta):null;
 box.hidden=false;
 const old=s.edit&&TS.priceRule(s.session)?roundEV(TS.handResult(JSON.parse(s.edit.original),s.session).delta):null;
 box.innerHTML=`<div class="spread wrap"><small>${T('可争底池')} <b>${fmt(d.pot)}</b></small><small>${T('预期分回')} <b>${fmt(r.expected)}</b></small></div>
 ${odds}
 <div class="spread wrap"><span><span class="evLabel">${T('EV − 实际')}</span> · NT$</span><b>${old!=null&&old!==delta?amt(old)+' → ':''}${delta==null?'—':amt(delta)}</b></div>`
}
function faces(a,n){
 return Array.from({length:n},(_,i)=>a[i]==null?'<i class="miniCard blankCard">＋</i>':`<i class="miniCard ${Odds.suitClass(a[i])}">${Odds.face(a[i])}</i>`).join('')
}
const maxRunSeats=()=>H.maxSeats(runout.holeCount);
function drawRun(){
 const {rows,board}=runout;
 if(runout.mainStreet>=board.length)runout.mainStreet=null;
 for(const p of runout.sides)if(p.street>=board.length)p.street=null;
 syncStacks(true);drawPools();
 $('runCards').innerHTML=rows.map((r,i)=>{
   const name=i?`${T('对手')} `+i:T('我的手牌'),person=personById(r.playerId);
   const id=i===0?'hero':i===1?'villain':'villain'+i;
   return `<div class="runRow">
    ${btn(`<span>${name}</span>${faces(r.cards,runout.holeCount)}`,'pick:'+i,'cardField',`id="${id}" aria-label="${name}" value="${H.describe(r.cards)}"`)}
    ${chipField('stack',i,r.stack,T('码量'))}
    ${i?btn(esc(person?.name||T(I18n.latin||runout.holeCount>2?'关联':'关联玩家'))+' ›','link:'+i,'linkName sub '+(person?'accent':''),`aria-label="${name}${T('关联玩家')}"`):'<small>Hero</small>'}
    ${i&&rows.length>2?btn('×','minusRival:'+i,'sub removeRival',`aria-label="${T('移除对手')} ${i}"`):''}</div>`
 }).join('')+`<div class="spread addRival"><small>${rows.length} ${T('人同池')}</small>${btn(T('＋ 添加对手'),'plusRival','outline smallbtn accent',rows.length>=maxRunSeats()?'disabled':'')}</div>
 <div class="runRow runBoard">
 ${btn(`<span>${T('公共牌')}<small>${board.length?`${T('已发')} `+board.length+` ${T('张')}`:T('翻前留空')}</small></span>${faces(board,5)}`,'pick:-1','cardField community',`id="board" value="${H.describe(board)}"`)}
 ${chipField('dead','',runout.dead,T('Pot 死钱'))}</div>`
}
function pickCards(i){
 const board=i<0;
 picking={i,cards:[...(board?runout.board:runout.rows[i].cards)],max:board?5:runout.holeCount};
 drawPicker();aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
}
function drawPicker(){
 const {i,cards,max}=picking;
 const taken=picking.used??runout.rows.flatMap((r,j)=>j===i?[]:r.cards).concat(i<0?[]:runout.board);
 const name=picking.title??(i<0?T('公共牌'):i===0?T('我的手牌'):`${T('对手')} `+i);
 const guided=picking.fixed!=null;
 const ok=guided?cards.length===max:i<0?[0,3,4,5].includes(cards.length):[0,max].includes(cards.length);
 aux.innerHTML=`<div class="spread"><h2 id="auxTitle">${esc(name)}</h2>${btn(T('取消'),'auxClose','sub')}</div>
 <div class="spread pickedLine"><div class="row">${Array.from({length:max},(_,j)=>btn(faces(cards.slice(j,j+1),1),'unpick:'+j,'pickSlot',cards[j]==null||j<picking.fixed?'disabled':'')).join('')}</div>
 ${btn(T('清空'),'clearCards','sub')}</div>
 <small>${guided?T('选满自动继续，取消会保留已记的行动。'):i<0?T('翻前留空，翻牌 3 张、转牌 4 张、河牌 5 张'):T('选满 {0} 张自动返回',max)}</small>
 ${Odds.keyboard([...taken,...cards],'choose:')}
 ${guided?'':btn(cards.length?`${T('完成 ·')} `+cards.length+` ${T('张')}`:T('确认留空'),'applyPick','primary full',ok?'':'disabled')}`;
}
function applyPick(){
 const {i,cards}=picking;
 if(picking.done){const {done,after}=picking;done(cards.slice());aux.close();after?.();return}
 if(i<0)runout.board=cards;else runout.rows[i].cards=cards;
 aux.close();drawRun();previewEquity()
}
function linkPlayer(i){
 linkIndex=i;
 const roster=new Map();
 (runout.seats||[]).forEach((s,j)=>{if(s.playerId)roster.set(s.playerId,j+1)});
 (runout.roster||[]).forEach((list,j)=>{for(const s of list||[])if(s.playerId&&!roster.has(s.playerId))roster.set(s.playerId,j+1)});
 const current=runout.rows[i].playerId,others=runout.rows.filter((_,j)=>j!==i).map(r=>r.playerId);
 const players=db.players.slice().sort((a,b)=>(roster.get(a.id)||11)-(roster.get(b.id)||11)||(b.type==='reg')-(a.type==='reg')||a.name.localeCompare(b.name,I18n.current==='vi'?'vi':'zh'));
 const roleBtns=newPlayerButtons();
 aux.innerHTML=`<div class="spread"><h2 id="auxTitle">${T('关联对手')} ${i}</h2>${btn(T('取消'),'auxClose','sub')}</div>
 <input type="search" id="rivalSearch" autocomplete="off" maxlength="32" placeholder="${T('搜索玩家或输入新昵称')}" aria-label="${T('搜索玩家或输入新昵称')}">
 <div id="rivalCreate" hidden><small>${T('新增到玩家库并关联')}</small><div class="seatTypeGrid rivalCreateGrid">${roleBtns}</div></div>
 <small id="rivalError" role="alert" class="neg"></small>
 <div class="stack rivalList">${btn(T('不关联'),'opponent:','outline')}
 ${players.map(p=>btn(`<i style="color:${tones[p.tone]}">●</i> ${roster.has(p.id)?roster.get(p.id)+` ${T('号 ·')} `:''}${esc(p.name)}${others.includes(p.id)?` ${T('· 已关联')}`:''}`,'opponent:'+p.id,current===p.id?'accent':'',others.includes(p.id)?'disabled':'')).join('')}</div>`;
 const choices=[...aux.querySelectorAll('.rivalList button')];
 $('rivalSearch').oninput=ev=>{
   const name=nicknameKey(ev.target.value),match=name&&personByName(ev.target.value);
   $('rivalError').textContent='';
   $('rivalCreate').hidden=!name||!!match;
   choices[0].hidden=!!name;
   players.forEach((p,j)=>{
     choices[j+1].hidden=!nicknameKey(p.name).includes(name);
     choices[j+1].style.order=p===match?'-1':''
   });
   aux.scrollTop=0
 };
 aux.showModal();aux.scrollTop=0;document.activeElement?.blur()
}
function createRival(key){
 const name=$('rivalSearch')?.value.trim();
 if(!aux.open||!name||personByName(name))return;
 const player=profileForRole(name,key);
 try{change(()=>db.players.push(player))}
 catch(e){$('rivalError').textContent=e.message;return}
 return act('opponent:'+player.id)
}
function openRunOdds(){
 const state=runout;
 Odds.open([...state.rows.map(r=>H.describe(r.cards)),H.describe(state.board)],(cards,origins)=>{
   state.board=TS.cards(cards.at(-1));
   mapRunRows(cards.slice(0,-1).map((_,i)=>origins[i]));
   state.rows=cards.slice(0,-1).map((s,i)=>({...state.rows[origins[i]],cards:TS.cards(s)}));
   drawRun();previewEquity()
 },state.holeCount)
}
function showPoolShares(){
 const s=runout,layers=poolLayers();
 if(s.split)return;
 s.sides.forEach((p,i)=>{
   const el=$('poolShare'+i),prev=layers[i],curr=layers[i+1];
   const shares=s.result?.pots?.[i+1].equities;
   el.classList.toggle('accent',!!shares);
   el.textContent=shares?shares[0]==null?T('我不参与'):T('我的权益')+' '+equityPct(shares[0]):
     p.eligible.length<2?T('请至少选两人'):p.eligible.length>=prev.eligible.length?T('请排除短码玩家'):
     curr.boardCount<prev.boardCount?T('边池不能早于上一池锁定'):''
 })
}
function omahaMethod(simulated,count){return simulated?T('模拟估算')+' · '+fmt(count):T('精确枚举')}
function previewEquity(){
 const state=runout,id=++state.version,box=$('runEquity');
 state.result=null;
 const ready=state.rows.every(r=>r.cards.length===state.holeCount),layers=poolLayers();
 $('compute').disabled=true;runQuote();showPoolShares();
 if(!ready){box.textContent=T('每人选 {0} 张底牌，补齐后自动计算权益',state.holeCount);return}
 if(!TS.validLayers(layers,state.rows.length,state.board.length)){box.textContent=T('请核对各池玩家和锁定街道');return}
 const current=()=>state===runout&&id===state.version&&modal.open&&box===$('runEquity');
 box.textContent=T('计算权益中…');
 H.calculatePots(state.rows,state.board,layers,p=>{
   if(!current())throw Error(T('已取消'));
   box.textContent=`${T(state.holeCount>2?'计算权益中…':'枚举中')} `+Math.round(p*100)+'%'
 },state.holeCount).then(r=>{
   if(!current())return;
   state.result=r;
   const method=state.holeCount>2?`<small>${omahaMethod(!r.exact,r.count)}</small>`:'';
   box.innerHTML=`<div class="spread"><span>${T(state.sides.length?'主池权益':'我的权益')}</span>${method}<b>${equityPct(r.results[0].eq)}</b></div><div class="equitySet">${r.results.slice(1).map((s,j)=>`<small>${T('对手')} ${j+1} · ${equityPct(s.eq)}</small>`).join('')}</div>`;
   showPoolShares();runQuote();
   $('compute').textContent=T(state.edit?'保存修改':'记录这手 All-in');$('compute').disabled=false
 }).catch(e=>{if(current())box.textContent=T(e.message)})
}
function updateRun(edit,h,title){
 const {context,index,id,original,pending}=edit;
 const target=runTarget(context,id);
 const stored=context!=='form'?target:mode==='live'?draft():runTarget('saved',id);
 const matches=e=>e?.id===id&&JSON.stringify(e.hands?.[index])===original;
 if(!matches(target)||!pending&&!matches(stored))throw Error(T('手牌已变动，请重新打开牌局。'));
 const replace=e=>{
   const log=pairedRunLog(e,index);
   // Keep the original timestamp, metadata and form object identity (WeakSet).
   const hand=e.hands[index];
   if(!h.pots)delete hand.pots;
   if(!h.chipNotes)delete hand.chipNotes;
   Object.assign(hand,h);
   if(log>=0)e.log[log].title=title
 };
 if(!pending)change(()=>replace(stored));
 if(context==='form'){
   replace(target);
   if(!pending&&stored&&sessionOrigin?.baseline)sessionOrigin.baseline.hands=clone(stored.hands)
 }
 Usage.finish('equity');
 const top=root.scrollTop,expanded=root.querySelector('.evHelp')?.open;
 render();
 const list=root.querySelector('.evHelp');
 if(expanded&&list)list.open=true;
 root.scrollTop=top;
 returnFromRun(edit,T(pending?'已更新，随牌局一起保存':'已更新此手 All-in EV'))
}
async function recordHand(){
 const {rows,board,result,edit}=runout;
 if(!modal.open||!$('compute')||!result||!result.exact&&runout.holeCount===2)throw Error(T('请先选齐每位玩家的底牌'));
 const values=runNumbers();
 if(!values||![values.pot,values.cost,values.got].every(valid)||values.cost>values.pot||values.got>values.pot)
   throw Error(T('请核对可争池、净投入和实分码量'));
 const opponents=rows.slice(1).map((r,j)=>({cards:H.describe(r.cards),playerId:r.playerId||'',eq:result.results[j+1].eq}));
 const me=result.results[0];
 const h={...values,hero:H.describe(rows[0].cards),opponents,villain:opponents[0].cards,board:H.describe(board),note:$('handnote').value.trim(),playerId:opponents[0].playerId,
   count:result.count,wins:Math.round(me.win*result.count),ties:Math.round(me.tie*result.count),street:['翻前','','','翻牌','转牌','河牌'][result.pots[0].boardCount]};
 const notes=chipNotes();
 if(notes){
   if(!validChipNotes(notes,rows.length))throw Error(T('码量请填非负整数或留空'));
   h.chipNotes=notes
 }
 if(runout.holeCount>2){h.omaha=runout.holeCount;h.simulated=!result.exact}
 if(runout.sourceHandId)h.sourceHandId=runout.sourceHandId;
 if(!validHand(h,runout.holeCount))throw Error(T('请核对各池玩家和锁定街道'));
 const b=$('compute');
 const title=`${rows.length} 人 · ${h.street} · 权益 ${(100*h.eq).toFixed(2)}% · 调整 ${signed(TS.handResult(h,runout.session).chips)} 码`;
 if(edit)return updateRun(edit,h,title);
 h.at=Date.now();
 if(b.dataset.session){
   const event=db.events.find(e=>e.id===b.dataset.session&&TS.canRun(e));
   if(!event)throw Error(T('未找到原牌局'));
   change(()=>{(event.hands??=[]).push(h)});
   Usage.finish('equity');
   modal.close();render();
   const {delta}=TS.handResult(h,event);
   if(delta!=null)return toast(T('已计入 {0} 牌日 · EV − 实际 {1} 元',dayOf(event).replaceAll('-','/'),signed(roundEV(delta))))
 }else if(page==='form'){working.hands.push(h);Usage.finish('equity');modal.close();render()}
 else{
   change(()=>{
     draft().hands.push(h);
     if(!isQuick(draft()))draft().log.push({type:'hand',at:h.at,title})
   });
   Usage.finish('equity');
   if(runout.liveTarget){modal.close();render()}else go('table')
 }
 toast(logTitle({type:'hand',title}))
}
let personReturn=null;
const sessionSeatsPos=[[71,14],[90.4,32],[90.4,59],[77.5,86],[59,86],[41,86],[22.5,86],[9.6,59],[9.6,32],[29,14]];
function sessionSnapshots(e){
 return (e.log||[]).map((x,idx)=>x?.seats?.length===10?{x,idx}:null).filter(Boolean)
}
const sessionSeatKey=s=>{
 const p=personAt(s);
 if(p)return 'id:'+p.id;
 if(s.playerId)return 'id:'+s.playerId;
 return s.name?'n:'+playerNameKey(s.name):''
};
const manualSeat=x=>x.source==='manual'||(x.source==null&&x.title==='补记阵容');
function isLiveTrackedLog(e){
 const log=e?.log||[];
 if(e?.arrival)return true;
 if(log.some(x=>x.type!=='seat'))return true;
 const snaps=sessionSnapshots(e);
 return snaps.length>1||(snaps.length===1&&!manualSeat(snaps[0].x))
}
function seatHistoryFromLog(e){
 const lists=Array.from({length:10},()=>[]),seen=Array.from({length:10},()=>new Set());
 for(const {x} of sessionSnapshots(e)){
   x.seats.forEach((s,i)=>{
     if(!TS.inPlay(s)||s.type==='me'||(!s.playerId&&!s.name))return;
     const p=personAt(s),name=p?.name||s.name;
     if(!name)return;
     const k=sessionSeatKey(s);
     if(!k||seen[i].has(k))return;
     seen[i].add(k);
     lists[i].push({type:p?p.type:(['reg','fun','unknown'].includes(s.type)?s.type:'unknown'),name,...(p?{playerId:p.id}:s.playerId?{playerId:s.playerId}:{})})
   })
 }
 return lists
}
function sessionSeatLists(e){
 if(Array.isArray(e?.seatRoster)&&e.seatRoster.length===10){
   return e.seatRoster.map(list=>(list||[]).map(s=>{
     const p=personAt(s);
     return p?{type:p.type,name:p.name,playerId:p.id}:{type:s.type,name:s.name,...(s.playerId?{playerId:s.playerId}:{})}
   }))
 }
 return seatHistoryFromLog(e)
}
// Count each session once, even if players change seats.
function playerSessionCounts(){
 const counts=new Map(),byName=uniqueNames(db.players);
 for(const e of games()){
   const ids=new Set();
   for(const list of e.seatRoster||seatHistoryFromLog(e))for(const s of list){
     const id=s.playerId||(s.name&&byName.get(playerNameKey(s.name))?.id);
     if(id)ids.add(id)
   }
   if(e.kind==='plo')for(const h of e.hands)for(const r of rivals(h))if(r.playerId)ids.add(r.playerId);
   for(const id of ids)counts.set(id,(counts.get(id)||0)+1)
 }
 return counts
}
function rosterEquals(a,b){
 return a.length===10&&b.length===10&&a.every((la,i)=>la.length===b[i].length&&la.every((x,k)=>sessionSeatKey(x)===sessionSeatKey(b[i][k])))
}
function sessionBaseSeats(e){
 const snaps=sessionSnapshots(e);
 return snaps.length?clone(snaps.at(-1).x.seats):fillPlan(10,0).seats
}
function sessionSeatMinutes(e){
 const snaps=sessionSnapshots(e),finish=ms(e.end),minsBy=new Map();
 snaps.forEach(({x},j)=>{
   const nextAt=snaps[j+1]?.x.at??finish;
   const mins=Math.max(0,(Math.min(finish,nextAt)-Math.max(ms(e.start),x.at))/60000);
   for(const [i,s] of x.seats.entries()){
     if(!TS.inPlay(s)||s.type==='me'||(!s.playerId&&!s.name))continue;
     const k=i+':'+sessionSeatKey(s);
     if(k)minsBy.set(k,(minsBy.get(k)||0)+mins)
   }
 });
 return minsBy
}
function sessionTableBox(e){
 if(e.kind!=='cash')return '';
 const base=sessionBaseSeats(e),lists=sessionSeatLists(e),live=isLiveTrackedLog(e),rotated=lists.some(list=>list.length>1),minsBy=live&&rotated?sessionSeatMinutes(e):new Map();
 const unique=new Set();
 lists.forEach(list=>list.forEach(s=>{const k=sessionSeatKey(s);if(k)unique.add(k)}));
 const blankTable=!unique.size&&!sessionSnapshots(e).length;
 const inPlayCount=base.filter((s,i)=>TS.inPlay(s)||lists[i].length>0).length;
 const oval=`<div class="felt sessionFelt">
  <div class="oval"><div><b>${blankTable?T('点座位补记'):inPlayCount+' '+T('人在桌')}</b><small>${T('点座位可同位多人')}</small></div></div>
  <div class="dealerMark">${T('荷官')}</div>
  ${base.map((s,i)=>{
    const list=lists[i],me=s.type==='me';
    if(me||!list.length){
      const shown=me?s:(s.type==='out'?s:anonymous());
      const name=seatName(shown);
      return btn(`<small>${i+1}</small><span>${esc(name)}</span>`,'sessSeat:'+e.id+':'+i,'seat '+shown.type,
        `aria-label="${esc(I18n.seat(i+1)+' '+name)}" style="left:${sessionSeatsPos[i][0]}%;top:${sessionSeatsPos[i][1]}%"`)
    }
    const lead=list[0],last=list.at(-1),pLast=personAt(last)||personAt(lead);
    const multi=list.length>1;
    const more=list.length>2?`<em class="seatMore">+${list.length-2}</em>`:'';
    const names=list.slice(0,2).map(x=>`<span class="seatLine">${esc(personAt(x)?.name||x.name)}</span>`).join('');
    const aria=I18n.seat(i+1)+' '+list.map(x=>personAt(x)?.name||x.name).join(' → ');
    return btn(`<small>${i+1}${more}</small>${names}`,'sessSeat:'+e.id+':'+i,'seat '+last.type+(pLast?' linked':'')+(multi?' multi':''),
      `aria-label="${esc(aria)}" style="${pLast?'--player:'+tones[pLast.tone]+';':''}left:${sessionSeatsPos[i][0]}%;top:${sessionSeatsPos[i][1]}%"`)
  }).join('')}</div>`;
 const groups=lists.map((list,i)=>{
   if(!list.length)return '';
   const items=list.map(s=>{
     const p=personAt(s),name=p?.name||s.name,k=sessionSeatKey(s),m=minsBy.get(i+':'+k)||0;
     const dot=`<i class="hbDot" style="background:${p?tones[p.tone]:'#8ea1b2'}" aria-hidden="true"></i>`;
     const time=list.length>1&&live&&m>=1?`<small>${Math.round(m)}${T('分')}</small>`:'';
     return p?btn(`${dot}<span>${esc(name)}</span>${time}`,'sessPerson:'+e.id+':'+p.id,'sessChip'):`<span class="sessChip">${dot}<span>${esc(name)}</span>${time}</span>`
   }).join('<i class="sessArrow" aria-hidden="true">→</i>');
   return `<div class="sessSeatGroup">${btn(I18n.seat(i+1),'sessSeat:'+e.id+':'+i,'sessSeatNo')}${items}</div>`
 }).filter(Boolean).join('');
 if(blankTable)return `<details class="emptySeats"><summary class="fold">${T(isQuick(e)?'同桌阵容':'补记同桌')}<b>${optionalTag()}</b></summary>${oval}</details>`;
 return `<div class="sessTableBox">
  <div class="spread"><h3>${T('同桌阵容')}${unique.size?' · '+unique.size+' '+T('人'):''}</h3>${rotated?`<small class="dim">${T('按先后顺序记录')}</small>`:''}</div>
  ${oval}${groups?`<div class="sessPeople">${groups}</div>`:''}
 </div>`
}
function sessionSeatGroups(lists,seatIdx,query){
 const onThis=new Set(lists[seatIdx].map(s=>s.playerId).filter(Boolean));
 const onThisNames=new Set(lists[seatIdx].filter(s=>!s.playerId&&s.name).map(s=>playerNameKey(s.name)));
 const otherSeat=new Map();
 lists.forEach((list,j)=>{if(j!==seatIdx)for(const s of list)if(s.playerId&&!otherSeat.has(s.playerId))otherSeat.set(s.playerId,j)});
 return playerGroups(otherSeat,query,p=>onThis.has(p.id)||onThisNames.has(playerNameKey(p.name)),
   (p,content,attrs)=>`<button type="button" class="seatPick" data-ss="pick:${p.id}" ${attrs}>${content}</button>`,T('其他座位'))
}
function openSessionSeat(evId,seatIdx){
 const quick=isQuick(draft())&&draft().id===evId;
 const e=quick?draft():db.events.find(x=>x.id===evId&&x.kind==='cash');
 if(!e)return;
 const base=sessionBaseSeats(e),lists=sessionSeatLists(e);
 const s=base[seatIdx],me=s.type==='me',list=lists[seatIdx],empty=s.type==='out'&&!list.length;
 const lockTable=!!(e.arrival||(e.log||[]).some(x=>['bb','deal','opening'].includes(x.type)));
 const roleBtns=newPlayerButtons(true);
 const headTitle=I18n.seat(seatIdx+1)+(me?' · '+T('本人'):list.length?` · ${list.length} ${T('人')}`:' · '+seatName(empty?s:anonymous()));
 const listHtml=list.length?`<div class="sessSeatList"><small class="dim">${T('本座位玩家 · 按入座先后顺序')}</small>${list.map((item,idx)=>{
   const p=personAt(item),name=p?.name||item.name;
   const dot=`<i class="hbDot" style="background:${p?tones[p.tone]:'#8ea1b2'}" aria-hidden="true"></i>`;
   return `<div class="sessSeatItem">
    <span class="sessOrder">${idx+1}</span>${dot}
    <div class="grow"><b>${esc(name)}</b> <small>${p?esc(roleNameOf(p)):T(seatTypes[item.type])}</small></div>
    <div class="row sessItemBtns">
     ${list.length>1?`<button type="button" class="sub small" data-ss="up:${idx}" aria-label="${T('上移')}" ${idx===0?'disabled':''}>↑</button><button type="button" class="sub small" data-ss="down:${idx}" aria-label="${T('下移')}" ${idx===list.length-1?'disabled':''}>↓</button>`:''}
     ${p?`<button type="button" class="sub small accent" data-ss="profile:${p.id}">${T('档案')} ›</button>`:''}
     <button type="button" class="sub small neg" data-ss="rm:${idx}" aria-label="${T('移除')}">×</button>
    </div>
   </div>`
 }).join('')}</div>`:'';
 aux.innerHTML=`<div class="stack sessSeatModal">
  <div class="spread"><h2 id="auxTitle">${esc(headTitle)}</h2>${btn(T('关闭'),'auxClose','sub')}</div>
  ${listHtml}
  ${me?`<small class="dim">${T('点其他座位可将本人换过去，或标记同桌玩家。')}</small>`:`<input type="search" id="ssQuery" maxlength="32" autocomplete="off" placeholder="${T(list.length?'搜索或输入新昵称，按顺序追加到本位':'搜索玩家或输入新昵称')}">
  <div id="ssCreate" hidden><small>${T('新昵称将自动加入玩家库')}</small><div class="seatTypeGrid rivalCreateGrid">${roleBtns}</div></div>`}
  ${!me&&!lockTable?`<div class="seatTools"><button type="button" class="sub" data-ss="me">${T('我坐这里')}</button>
   ${empty?`<button type="button" class="sub" data-ss="anon">${T('设为有人')}</button>`:`<button type="button" class="sub" data-ss="out">${T('设为空位')}</button>`}</div>`:''}
  ${me?'':`<div id="ssList" class="poolList"></div>`}
  <small id="ssErr" class="neg" role="alert"></small>
 </div>`;
 const box=aux.firstElementChild;
 const saveRoster=(mutBase,mutLists,newPlayer=null,keepOpen=false)=>{
   // A failed change() restores a clone. A retry must bind to the current ledger.
   const e=quick&&draft()?.id===evId?draft():db.events.find(x=>x.id===evId&&x.kind==='cash');
   if(!e)throw Error(staleMessage());
   const top=modal.scrollTop;
   const liveLog=isLiveTrackedLog(e);
   const nextBase=clone(sessionBaseSeats(e));
   const nextLists=clone(sessionSeatLists(e));
   if(mutBase)mutBase(nextBase,nextLists);
   if(mutLists)mutLists(nextLists,nextBase);
   if(!validSeatRoster(nextLists))throw Error(T('请核对座位昵称，每个座位最多 30 位玩家。'));
   const testLog=clone(e.log||[]);
   if(!liveLog){
     for(let j=0;j<10;j++){
       if(nextBase[j].type==='me')continue;
       if(nextLists[j].length){
         const first=nextLists[j][0];
         nextBase[j]={type:first.type,name:first.name,...(first.playerId?{playerId:first.playerId}:{})}
       }else if(nextBase[j].type!=='out'){
         nextBase[j]=anonymous()
       }
     }
     if(activeCount(nextBase)<2)throw Error(T('至少保留两人'));
     const snaps=testLog.map((x,idx)=>x?.seats?.length===10?idx:-1).filter(x=>x>=0);
     if(snaps.length)Object.assign(testLog[snaps[0]],{source:'manual',seats:nextBase});
     else testLog.push({type:'seat',source:'manual',at:ms(e.start),title:'补记阵容',seats:nextBase})
   }else if(mutBase){
     if(activeCount(nextBase)<2)throw Error(T('至少保留两人'));
     const snaps=testLog.map((x,idx)=>x?.seats?.length===10?idx:-1).filter(x=>x>=0);
     if(snaps.length)testLog[snaps.at(-1)].seats=nextBase
   }
   if(e.arrival&&!validArrival({...e,log:testLog}))throw Error(T('晚到开场座位不可清空本人'));
   const derived=seatHistoryFromLog({...e,log:testLog});
   const needField=!rosterEquals(nextLists,derived);
   change(()=>{
     if(newPlayer&&!personById(newPlayer.id))db.players.push(newPlayer);
     e.log=testLog;
     if(needField)e.seatRoster=nextLists;
     else delete e.seatRoster
   });
   if(quick){const y=root.scrollTop;render();root.scrollTop=y}
   else{detail(e);modal.scrollTop=top}
   if(page==='stats')render();
   if(newPlayer)toast(T('已将「{0}」加入玩家库',newPlayer.name));
   if(keepOpen)openSessionSeat(evId,seatIdx);
   else aux.close()
 };
 const drawChoices=()=>{
   const q=$('ssQuery');if(!q)return;
   const raw=q.value.trim(),exact=raw&&personByName(raw);
   const alreadyHere=exact&&list.some(x=>x.playerId===exact.id||(!x.playerId&&playerNameKey(x.name)===playerNameKey(exact.name)));
   $('ssCreate').hidden=!raw||!!exact;
   $('ssList').innerHTML=sessionSeatGroups(lists,seatIdx,raw)||
     `<div class="empty">${T(alreadyHere?'已在当前座位':db.players.length?'没有匹配的玩家':'尚无玩家档案')}</div>`
 };
 if(!me){drawChoices();$('ssQuery').oninput=drawChoices}
 box.onclick=ev=>{
   const b=ev.target.closest('[data-ss],[data-ss-new]');
   if(!b||b.disabled)return;
   $('ssErr').textContent='';
   try{
     if(b.dataset.ssNew){
       const raw=$('ssQuery').value.trim();if(!raw)return;
       if(personByName(raw))return;
       const np=profileForRole(raw,b.dataset.ssNew);
       saveRoster(null,nl=>{nl[seatIdx].push({type:np.type,name:np.name,playerId:np.id})},np,false);
       return
     }
     const [cmd,val]=b.dataset.ss.split(':');
     if(cmd==='profile'){
       const p=personById(val);if(!p)return;
       const top=modal.scrollTop;
       aux.close();personReturn={evId:e.id,top};editPerson(p);return
     }
     if(cmd==='pick'){
       const p=personById(val);if(!p)return;
       saveRoster(null,nl=>{
         if(!nl[seatIdx].some(x=>x.playerId===p.id||(!x.playerId&&playerNameKey(x.name)===playerNameKey(p.name))))nl[seatIdx].push({type:p.type,name:p.name,playerId:p.id})
       },null,false);
       return
     }
     if(cmd==='up'||cmd==='down'){
       const idx=Number(val),to=cmd==='up'?idx-1:idx+1;
       saveRoster(null,nl=>{
         const cur=nl[seatIdx];
         if(idx>=0&&to>=0&&idx<cur.length&&to<cur.length)[cur[idx],cur[to]]=[cur[to],cur[idx]]
       },null,true);
       return
     }
     if(cmd==='rm'){
       const idx=Number(val);
       saveRoster(null,nl=>{nl[seatIdx].splice(idx,1)},null,true);
       return
     }
     if(cmd==='me'){
       saveRoster((nb,nl)=>{
         const m=meIndex(nb);
         if(m>=0&&m!==seatIdx){
           [nb[seatIdx],nb[m]]=[nb[m],nb[seatIdx]];
           [nl[seatIdx],nl[m]]=[[],nl[seatIdx]]
         }else{nb[seatIdx]={type:'me'};nl[seatIdx]=[]}
       },null,null,false);
       return
     }
     if(cmd==='anon')saveRoster(nb=>{nb[seatIdx]=anonymous()},null,null,false);
     if(cmd==='out')saveRoster((nb,nl)=>{nb[seatIdx]={type:'out'};nl[seatIdx]=[]},null,null,false)
   }catch(err){$('ssErr').textContent=err.message}
 };
 if(!aux.open){
   aux.addEventListener('close',()=>{aux.innerHTML=''},{once:true});
   aux.showModal();aux.scrollTop=0
 }
 ClubTable.suggest(seatIdx);
 document.activeElement?.blur()
}
function sessionHeader(e,readOnly=false){
 const o=TS.orbits(e.log||[]),end=shift(e.start,e.mins),misc=TS.miscFee(e);
 const day=end.slice(0,10)===e.start.slice(0,10)?'':T('次日')+' ';
 const times=`${e.start.slice(11)} – ${day}${end.slice(11)}`;
 return `<div class="sessionHead">
  <div class="sessionTime"><span>${esc(e.start.slice(0,10).replaceAll('-','/'))}</span><b>${esc(times)}</b>${!readOnly&&TS.canRun(e)?btn(durationText(e.mins,e,true),'duration:'+e.id,'pill durationKey',`title="${T('修改时长')}"`):`<span>${dur(e.mins)}</span>`}</div>
  <div class="sessionHero">
   <small>${T(e.cashEstimated?'预估净利':'本场净利')} · NT$</small>
   <div class="big">${amt(e.net)}</div>
  </div>
  <div class="sessionMoney">
   ${stat(T('本金含重购'),fmt(e.buy+e.rb))}
   ${stat(T('行政费'),TS.canRun(e)&&!TS.adminFee(e)?`<span class="feeWaived">${T('免服')}</span>`:signed(-TS.adminFee(e)||0))}
   ${stat(T(e.cashEstimated?'预估实领':'实领'),fmt(e.cash))}
   ${stat(T('毛利'),amt(e.net+e.fee))}
  </div>
  <div class="sessionMeta">
   ${e.n?rebuyText(e.n):'<span>Rebuy <b>0</b></span>'}
   ${misc?`<span>${T('场内杂费')} <b class="purple">${signed(-misc)}</b></span>`:''}
   ${e.kind==='cash'?`<span>${T('估计手数')} <b>${fmt(TS.estimatedHands(e))}</b> · ${TS.handRate(e)} ${T('手/时')}</span>`:''}
  </div>
  ${o.laps.length?`<small>${T('BB 已计')} ${+o.hands.toFixed(1)} ${T('手 ·')} ${o.full} ${T('整圈')}${o.hph&&o.mins>=3?' · '+o.hph.toFixed(1)+' '+T('手/时'):''} ${T('· 覆盖')} ${Math.round(o.mins)} ${T('分钟')}</small>`:''}
  ${readOnly?`<div class="spread"><strong>${T('本场发挥')}</strong>${gradeBadge(gradeOf(e))}</div>`:gradePicker(e,'detail')}
  ${settlementCheck(e,readOnly)}
 </div>`
}
function detail(e,notice=''){
 const headEdit=TS.canRun(e)?btn(T('编辑'),'edit:'+e.id,'sub accent'):e.kind==='mtt'?btn(T('编辑'),'mttForm:'+e.id,'sub accent'):['expense','bonus'].includes(e.kind)?btn(T('编辑'),'money:'+e.id,'sub accent'):'';
 sheet(nameOf(e),`${e.mins?sessionHeader(e):`<small>${esc(e.start.replace('T',' '))}</small><div class="big">${amt(e.net)}</div>`}
 ${arrivalSummary(e)}
 ${TS.settlementDiff(e).length?`<small class="gold">${T('费用或重购记录不一致')} · ${T('编辑时可核对')}</small>`:''}
 ${TS.kindOf(e)==='share'?`<b>${esc(shareDirection(e))}</b><small>${T('股份结算仅影响总结果，不影响牌局净利。')}</small>`:''}
 ${e.kind==='mtt'?`<small>${T('首购')} ${fmt(e.buy)} ${T('＋ 重购本金')} ${fmt(e.rb)} ${T('＋ 总行政费')} ${fmt(e.fee)}${T('，合计实付')} ${fmt(e.buy+e.rb+e.fee)} ${T('元。')}</small>${btn(T('记手牌'),'hb:forSession:'+e.id,'outline full')}`:''}
 ${e.line?`<small>${T('PBT 原行')} ${e.line}　${esc((e.flags||[]).map(translateFlag).join(' · '))}</small>`:''}
 ${e.note?`<p>${esc(e.note)}</p>`:''}
 ${notice?`<small class="accent runNotice" role="status">${esc(notice)}</small>`:''}
 ${handSummary(e)}${handRows(e,TS.canRun(e)?'saved':'')}
 ${sessionTableBox(e)}
 ${TS.isGame(e)?HandBook.forSession(e.id):''}
 ${e.log?.length?`<details><summary>${T('阵容与现场记录')}</summary>${e.log.map(x=>`<p class="small">${clock(x.at).slice(11)}　${logLabel(x)}</p>${x.seats?`<small>${x.seats.map((s,i)=>(i+1)+' '+esc(seatName(s))).join(' · ')}</small>`:''}`).join('')}</details>`:''}
 ${e.kind==='plo'?`<div class="sessionActions two">${btn(T('补录跑马'),'runFor:'+e.id,'outline runAction')}${btn(T('自由记录'),'note:new:session:'+e.id,'outline')}</div>`:e.kind==='cash'?`<div class="sessionActions two">${btn(T('补录跑马'),'runFor:'+e.id,'outline runAction')}${btn(T('记手牌'),'hb:forSession:'+e.id,'outline')}</div>`:''}${btn(T(TS.canRun(e)?'删除整场牌局':'删除这笔'),'delete:'+e.id,'sub neg')}`,headEdit)
 // Deleting an all-in or changing the lineup redraws this sheet. Keep the payout being typed.
 const paid=$('actualCash');
 if(paid&&typedPayout?.id===e.id&&typedPayout.value!==paid.value){
   paid.value=typedPayout.value;
   paid.dispatchEvent(new Event('input',{bubbles:true}))
 }
}
function moneySheet(e=null,initial='expense'){
 const kind=(e?.kind||initial)==='bonus'?'bonus':'expense',amount=e?Math.abs(e.net):'';
 sheet(T(e?'编辑其他收支':'其他收支'),`${Venues.picker('recordVenue',e||Venues.stamp())||Venues.context(e||Venues.stamp())}
  <div class="moneyType">${[['expense',T('开销')],['bonus',T('收入')]].map(([k,t])=>`<label><input type="radio" name="kind" value="${k}" ${k===kind?'checked':''}><span>${t}</span></label>`).join('')}</div>
  <label>${T('金额')}<span class="signedMoney"><b id="moneySign" aria-hidden="true" class="${kind==='expense'?'neg':'pos'}">${kind==='expense'?'−':'+'}</b><input id="value" type="number" required min="1" step="1" inputmode="numeric" value="${esc(amount)}"></span></label>
  ${dateField('when',T('发生时间'),e?.start||clock())}
  ${input('memo',T('备注'),e?.note||'','text')}<small>${T('名次奖已包含在实领中，请勿重复记账。')}</small>${btn(T(e?'保存修改':'保存'),'saveMoney'+(e?':'+e.id:''),'primary')}`)
}


function guideRows(value=''){
 const needle=value.trim().toLowerCase();
 let previous='',html='';
 for(const [n,group,q,a] of (window.guideLocales?.[I18n.current]||window.tsGuide)){
   if(needle&&![n,group,q,a].join(' ').toLowerCase().includes(needle))continue;
   if(group!==previous){html+=`<h3>${esc(group)}</h3>`;previous=group}
   html+=`<article><b><span>${n}</span> ${esc(q)}</b><p>${esc(a)}</p></article>`
 }
 return html||`<p class="empty">${T('没有匹配的条目，试试「场次」「玩家」或「费用」。')}</p>`
}
function openGuide(){
 sheet(`${T('问题与答复 ·')} `+window.tsGuide.length+` ${T('项')}`,`<div class="guideSearch">${input('guideQuery',T('查找功能、计算口径或待核实的问题'),'','search',`placeholder="${T('例如 重购、回撤、EV')}"`)}</div><div id="guideResults">${guideRows()}</div>`);
 $('guideQuery').oninput=e=>{$('guideResults').innerHTML=guideRows(e.target.value);modal.scrollTop=0}
}

function tournament(e){
 sheet(e?T('编辑锦标赛'):T('补记锦标赛'),`${Venues.picker('recordVenue',e||Venues.stamp())||Venues.context(e||Venues.stamp())}<small>${T('本金与行政费分开填。重购算同场再次买入。')}</small>
 ${input('tGame',T('赛事名称'),e?.game||'','text',`placeholder="${T('锦标赛')}"`)}
 ${dateField('tStart',T('开场时间'),e?.start||clock())}
 <div class="two">${input('tMins',T('时长（分钟）'),e?.mins,'number','required')}${input('tBuy',T('首购本金'),e?.buy,'number','required')}</div>
 <div class="two">${input('tN',T('重购次数'),e?.n??0,'number','required')}${input('tRb',T('重购本金合计'),e?.rb??0,'number','required')}</div>
 <div class="two">${input('tFee',T('行政费合计'),e?.fee,'number','required')}${input('tCash',T('实领奖金'),e?.cash??0,'number','required')}</div>
 ${gradePicker(e,'tournament')}
 ${input('tNote',T('备注'),e?.note||'','text')}
 <div id="tResult" class="spread"></div>${btn(T('保存锦标赛'),'mttSave:'+(e?.id||''),'primary')}`);
 const update=()=>{const a=['tCash','tBuy','tRb','tFee'].map(k=>$(k).valueAsNumber);
 $('tResult').innerHTML=a.every(valid)?`<span>${T('本场净利')}</span>`+amt(a[0]-a[1]-a[2]-a[3]):''};
 modal.querySelectorAll('input').forEach(el=>el.oninput=update);update()
}
function saveTournament(e){
 const [mins,buy,n,rb,fee,cash]=['tMins','tBuy','tN','tRb','tFee','tCash'].map(k=>$(k).valueAsNumber);
 const start=$('tStart').value;
 if(![mins,buy,n,rb,fee,cash].every(valid)||!mins||mins>525600||n>500||!Number.isFinite(ms(start)))throw Error(T('请核对时间和各项金额，无行政费填 0'));
 if((n===0)!==(rb===0))throw Error(T('请核对重购次数与重购本金'));
 const item={game:$('tGame').value.trim()||'锦标赛',start,end:shift(start,mins),mins,buy,n,rb,fee,cash,net:cash-buy-rb-fee,note:$('tNote').value.trim()};
 const grade=modal.querySelector('.gradePicker').dataset.value;
 const venue=$('recordVenue')?.value;
 let game;
 change(()=>{
   game=e||{id:uid(),kind:'mtt',...Venues.stamp(venue)};
   Object.assign(game,item);
   if(e)moveRecord(e,venue);
   if(grade!==gradeOf(game))setGrade(game,grade);
   if(!e)db.events.push(game)
 });
 modal.close();render();toast(`${T('已保存锦标赛')} `+signed(item.net)+` ${T('元')}`+Venues.elsewhere(game))
}

function viewPrefs(){return {curve,axis,showFees,showEV,monthlyExtra}}
function saveView(){change(()=>db.view=viewPrefs())}
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
const themePref=()=>['dark','light'].includes(db.theme)?db.theme:'system';
function applyTheme(){
 const dark=themePref()==='system'?(native?.isNightMode?.()??systemTheme.matches):themePref()==='dark';
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=dark?'#0b1015':'#f1f5f7';
 native?.applyAppearance?.(!dark)
}
systemTheme.addEventListener('change',applyTheme);
window.ledgerThemeChanged=applyTheme;
window.addEventListener('pageshow',applyTheme);
function configureBook(){
 plotSelection=null;
 applyTheme();
 plan=db.setup||fillPlan(8);planTool='people';late=null;
 HandBook.reset();
 I18n.set(db.language || LPL.locale);
 const v=db.view||{};
 curve=['net','gross','hour'].includes(v.curve)?v.curve:'net';
 axis=v.axis==='day'?'day':'idx';showFees=v.showFees!==false;showEV=v.showEV!==false;monthlyExtra=!!v.monthlyExtra;
 Odds.configure(db.odds,data=>{
   try{change(()=>db.odds=data)}catch(e){toast(T(e.message))}
 })
}
function inventory(book){
 const hands=[...book.events,book.draft].filter(Boolean).reduce((n,e)=>n+(e.hands?.length||0),0);
 return `${book.events.length} ${T('笔流水 ·')} ${book.players.length} ${T('位玩家 ·')} ${hands} ${T('手跑马')}${HandBook.counts(book)}${FreeNotes.counts(book)}${book.draft?` · ${T('牌局进行中')}`:''}${book.setup?T(' · 开桌前座位'):''}`
}
function estimateHistory(){
 const rows=[...stakes,['plo',T('奥马哈')]].map(([stake,title])=>{
   const sample=db.events.filter(e=>stake==='plo'?e.kind==='plo':!e.venueId&&e.stake===stake);
   const check=TS.payoutCheck(sample);
   const excluded=sample.filter(e=>e.payoutException&&e.chips>0&&TS.payoutDetail(e)?.difference!=null);
   if(!check&&!excluded.length)return '';
   return `<div class="estimateHistory"><b>${T(stake==='plo'?'{0} · 实领核对':'{0} 档 · 实领核对',title)}</b>
   ${check?`<small>${T('已核对 {0} 场，估中 {1} 场',check.count,check.hits)}</small>
   <small>${T('平均实领与码面差')} NT$${signed(check.avgGap)} · ${T('平均绝对误差')} NT$${fmt(check.avgError)}</small>`:''}
   ${excluded.length?`<small class="gold">${T('另有 {0} 场特例，未计入误差',excluded.length)}</small>`:''}
   </div>`
 }).join('');
 return rows?`<div id="estimateHistory">${rows}<small>${T('只计有结算码量、可估算且实领已确认的牌局。')}</small></div>`:''
}
const hasRecovery=()=>typeof LPL!=='undefined';
function previousControls(){
 const upgrade=native?.hasUpgrade?.()?`<details><summary>${T('升级前副本')}</summary><div class="spread">${btn(T('下载副本'),'upgradeBackup','sub accent')+btn(T('删除副本'),'upgradeDelete','sub neg')}</div></details>`:'';
 return upgrade+restoreControls()
}
function restoreControls(){
 const exists=native?native.hasPrevious?.():hasRecovery()?LPL.hasPrevious():!!localStorage.getItem(key+'.previous');
 if(!exists)return '';
 return `<details><summary>${T('替换前副本')}</summary><small>${T('下载后，点「导入数据」选择这份副本。')}</small>
   <div class="spread">${btn(T('下载副本'),'previous','sub accent')+btn(T('删除副本'),'previousDelete','sub neg')}</div></details>`
}
async function previousAction(remove){
 const name='Poker-Ledger-before-restore-'+clock().replace(':','-')+'.json';
 if(remove&&!await ask(T('删除替换前副本？'),T('只删除这份副本，保留当前账本。'),T('删除副本'),true))return;
 if(native){
   if(!remove){Vault.exporting(false);return native.exportPrevious(name)}
   if(!native.deletePrevious())throw Error(staleMessage())
 }else if(hasRecovery())await LPL.managePrevious(remove,name);
 else if(remove)localStorage.removeItem(key+'.previous');
 else{
   const raw=localStorage.getItem(key+'.previous');
   if(!raw)throw Error(copyError());
   const a=document.createElement('a');a.download=name;
   a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 if(remove&&$('restoreCopy'))$('restoreCopy').innerHTML=previousControls()
}
async function replaceLedger(incoming,expected){
 const next=JSON.stringify(incoming);
 if(!fitsLedger(next))throw Error(T('账本超过 12 MB，未保存。请先导出备份。'));
 checkBook(JSON.parse(next));
 if(loadedBook!==expected||readStored()!==expected)throw Error(staleMessage());
 if(storageIssue&&(!expected||expected==='!')&&!(expected==='!'&&native?.canRecoverRaw?.()))throw Error(copyError());
 if(expected&&!native){
   try{
     if(hasRecovery())await LPL.savePrevious(expected);
     else localStorage.setItem(key+'.previous',expected)
   }catch{throw Error(copyError())}
   if(loadedBook!==expected)throw Error(staleMessage())
 }
 if(native&&expected&&!native.saveChecked)throw Error(copyError());
 change(()=>db=incoming,true)
}
function settings(){
 sheet(I18n.word('设置','設定','Settings','Cài đặt'),`<div class="languagePicker"><h3>${T('界面语言 · Language')}</h3>${seg('language',I18n.current,I18n.choices)}</div>
 <div class="languagePicker"><h3>${T('外观')}</h3>${seg('theme',themePref(),[['system',T('跟随系统')],['light',T('浅色')],['dark',T('深色')]])}</div>
 ${storageIssue?'':ClubSync.panel()}
 <h3>${T('账本与备份')}</h3><div class="box stack setBook"><div><b>${inventory(db)}</b><br><small>${T('导出包含全部记录和草稿。导入前会先预览。')}</small></div>
 <small>${T('账本只存在本机，不会自动同步。备份含账目和玩家笔记，请妥善保管。')}</small>
 ${storageIssue?`<small class="neg">${T('账本无法解析。原文件仅供修复，请勿覆盖已有备份。')}</small>`:saveFailed?`<small class="gold">${T('只导出上次保存成功的内容，未写入的修改不包含在内。')}</small>`:''}
 <div class="two">${btn(T(storageIssue?'另存原文件（待修复）':saveFailed?'导出上次保存的账本':'导出备份'),'export','primary')}${btn(T('导入数据'),'import','outline')}</div>
 ${LPL.backupHelp()}<small id="fileStatus" role="status" hidden></small>
 ${Vault.panel()}<div id="restoreCopy">${previousControls()}</div>

 </div><h3>${I18n.word('其他','其他','More','Khác')}</h3>${Usage.entry()}
 <details><summary>${T('结算口径')}</summary>${db.venues?.length?`<small>${Venues.word('下列为 TS 初始预设。已修改和新增的级别按开场时保存的规则结算。','下列為 TS 初始預設。已修改和新增的級別按開場時儲存的規則結算。','The original TS presets are shown below. Edited and new stakes use the terms saved at buy-in.','Dưới đây là mức TS ban đầu. Mức mới hoặc đã sửa áp dụng quy tắc khi vào bàn.')}</small>`:''}${estimateHistory()}<p class="dim">${T('现金兑出已含名次奖励。扣除各组本金、实付行政费和场内杂费后得到净利。按各级别本金与起始码量换算，扣买入的 1% 作为前三名奖池，再四舍五入到整百。1,200 扣 12 元，2,300 扣 23 元，6,600 扣 66 元，11,000 扣 110 元。预估未含前三名奖金，实际领到的金额可直接修改。6,600 第三级（最后 50 分钟）入座及重购行政费默认 300。限时桌沿用 PBT 分类。跑马支持 2～10 人。按各池锁定时已知的牌枚举，只有本人能争的池计入 EV。橙线按每码本金估算，实际结算不变。')}</p></details>
 ${LPL.help()}`)
}
function exportFile(download=false){
 // Read the saved file directly. Export must work even when a write fails.
 let stored;
 try{stored=readStored()}catch{stored=null}
 if((!stored||stored==='!')&&(native||saveFailed||storageIssue||loadedBook!=null)&&!(storageIssue&&stored==='!'&&native?.canRecoverRaw?.()))
   throw Error(T('无法读取已保存的账本，未导出空文件。'));
 // Use the actual Taipei export time, even before the 08:00 poker-day boundary.
 const [day,hour,minute]=clock().split(/[T:]/);
 const filename=(storageIssue?T('待修复原件')+'-':'')+T('牌账备份 {0} {1}时{2}分.json',day,hour,minute);
 if(native){if($('fileStatus'))$('fileStatus').hidden=true;Vault.exporting(!storageIssue&&!saveFailed);native.exportFile(filename);return}
 const s=stored&&(saveFailed||storageIssue||stored!==loadedBook)?stored:JSON.stringify({...db,view:viewPrefs()});
 const whole=!storageIssue&&!saveFailed;return LPL.exportJSON(filename,s,download).then(ok=>{if(ok!==false&&whole)Vault.exported()})

}

function validOrbit(x){
 if(x.type==='deal')return valid(x.button)&&x.button<10&&valid(x.no)&&x.no>=2&&x.no<=11;
 if(x.type==='bb'&&x.hands!=null&&!valid(x.hands))return false;
 if(x.opening==null)return true;
 const {n,button,me,bb,hands}=x.opening;
 return numbers.includes(n)&&[button,me,bb].every(k=>Number.isInteger(k)&&k>=0&&k<10)&&valid(hands)&&(hands<n||(n===2&&hands===2))
}
function validLog(log){
 return Array.isArray(log)&&log.every(v=>v&&validOrbit(v)&&validTime(v.at)&&typeof v.title==='string'&&(!v.seats||(v.seats.length===10&&v.seats.every(s=>Object.hasOwn(seatTypes,s.type)&&(!s.name||typeof s.name==='string')))))
}
const validTime=t=>Number.isSafeInteger(t)&&t>0&&t<1e14;

function validChipNotes(notes,n){
 const ok=x=>x===null||valid(x);
 return ok(notes.dead)&&[notes.stacks,notes.invested].every(a=>Array.isArray(a)&&a.length===n&&a.every(ok))
}
function validHand(h,holeCount=2){
 if(!h||![h.pot,h.cost,h.got].every(valid)||!Number.isFinite(h.eq)||h.eq<0||h.eq>1)return false;
 if(h.sourceHandId!=null&&(typeof h.sourceHandId!=='string'||!/^[a-z0-9-]+$/.test(h.sourceHandId)))return false;
 if(holeCount===2?h.omaha!=null:h.omaha!==holeCount||!Array.isArray(h.opponents)||!h.pot||h.cost>h.pot||h.got>h.pot||
     typeof h.simulated!=='boolean'||!Number.isSafeInteger(h.count)||h.count<1)return false;
 if(!TS.validPots(h))return false;
 if(h.chipNotes!=null&&!validChipNotes(h.chipNotes,1+rivals(h).length))return false;
 if(h.opponents==null&&(!h.hero||!h.villain))return true; // Historical totals may not include both hands.
 const players=rivals(h);
 if(!Array.isArray(players)||players.length<1||players.length>9)return false;
 if(players.some(o=>!o||o.eq!=null&&(!Number.isFinite(o.eq)||o.eq<0||o.eq>1)))return false;
 const hands=[h.hero,...players.map(o=>o.cards)].map(TS.cards),board=TS.cards(h.board??'');
 const all=hands.flat().concat(board);
 return hands.length*holeCount+5<=52&&hands.every(a=>a.length===holeCount)&&[0,3,4,5].includes(board.length)&&new Set(all).size===all.length
}
function validArrival(e){
 const a=e.arrival;
 if(a==null)return true;
 const gap=minuteGap(a.tableStart,e.start);
 const original=e.log?.[0]?.seats;
 if(!Array.isArray(original)||original.length!==10||!Venues.rule(e)||e.kind!=='cash'||
    typeof a.tableStart!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(a.tableStart)||
    !valid(gap)||gap<1||gap>=Venues.rule(e).mins||
    !(a.button===null||valid(a.button)&&a.button<10))return false;
 const check=TS.lateEntry(original,a.button,a.mode==='post');
 return check.seat>=0&&a.seat===check.seat&&a.position===check.position&&a.mode===check.mode
}
function validSeatRoster(r){
 return Array.isArray(r)&&r.length===10&&r.every(list=>Array.isArray(list)&&list.length<=30&&list.every(s=>
   s&&['reg','fun','unknown'].includes(s.type)&&typeof s.name==='string'&&s.name.trim().length>0&&s.name.length<=32&&
   (s.playerId==null||typeof s.playerId==='string'&&/^[a-z0-9-]+$/.test(s.playerId))))
}
const validStamp=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)&&Number.isFinite(ms(t))&&clock(ms(t))===t;
function validOmaha(e){
 return [4,5].includes(e.holeCount)&&e.stake==null&&valid(e.buy)&&e.buy>0&&valid(e.entry)&&valid(e.misc)&&
    (e.startChips===''||valid(e.startChips)&&e.startChips>0)&&(e.chips===''||valid(e.chips))&&
    Array.isArray(e.hands)&&Array.isArray(e.rebuys)&&e.rebuys.every(r=>r&&valid(r.buy)&&r.buy>0&&valid(r.fee))&&
    e.n===e.rebuys.length&&e.rb===sum(e.rebuys,r=>r.buy)&&e.fee===e.entry+e.misc+sum(e.rebuys,r=>r.fee)
}
function validGame(e){
 return e&&/^[a-z0-9-]+$/.test(e.id)&&typeof e.id==='string'&&Number.isSafeInteger(e.net)&&['cash','mtt','plo','bonus','expense','transfer'].includes(e.kind)&&
 (e.kind!=='plo'||validOmaha(e))&&
 (e.hph==null||TS.validHph(e.hph))&&
 (e.payoutException==null||typeof e.payoutException==='boolean')&&
 (!e.cashEstimated||e.cashEstimated===true&&TS.canRun(e)&&e.cash===TS.estimateCash(e,e.chips))&&
 (e.line==null||valid(e.line))&&(e.stake==null||valid(e.stake))&&(!e.grade||grades.includes(e.grade))&&
 (e.gradeMod==null||grades.includes(e.grade)&&modifiers.includes(e.gradeMod))&&
 [e.buy,e.cash,e.fee,e.mins,e.rb,e.n].every(valid)&&e.cash-e.buy-e.fee-e.rb===e.net&&e.n<=500&&
 [e.start,e.end].every(validStamp)&&[e.game,e.note,e.shareWith].every(v=>v==null||typeof v==='string')&&
 (!TS.isGame(e)||e.mins>0)&&
 (e.kind!=='cash'||(e.venueId?!!e.structure:stakeValues.includes(e.stake)))&&
 (!e.hands||Array.isArray(e.hands)&&e.hands.every(h=>validHand(h,e.kind==='plo'?e.holeCount:2)))&&
 (!e.seatRoster||validSeatRoster(e.seatRoster))&&
 (!e.log||validLog(e.log))&&validArrival(e)&&(!e.flags||Array.isArray(e.flags))&&(!e.rebuys||Array.isArray(e.rebuys)&&e.rebuys.every(r=>r&&valid(r.fee)&&valid(r.buy)&&(!r.at||validTime(r.at))))
}
function validDraft(d){
 if(!d||typeof d.id!=='string'||!/^[a-z0-9-]+$/.test(d.id)||!(d.venueId?d.structure:stakeValues.includes(d.stake))||
    (d.hph!=null&&!TS.validHph(d.hph))||!validLog(d.log)||!validArrival(d)||
    !validStamp(d.start)||!validStamp(d.end)||(d.note!=null&&typeof d.note!=='string')||
    !Array.isArray(d.hands)||!d.hands.every(h=>validHand(h))||!Array.isArray(d.rebuys)||
    !d.rebuys.every(r=>r&&valid(r.fee)&&valid(r.buy)&&(!r.at||validTime(r.at))))return false;
 return isQuick(d)?!d.arrival&&(!d.seatRoster||validSeatRoster(d.seatRoster))&&(!d.log.length||
   d.log.length===1&&d.log[0].type==='seat'&&d.log[0].source==='manual'&&TS.tableAt(d.log).length===10):TS.tableAt(d.log).length===10
}
// Validate both entry paths before they can affect the active ledger.
function checkBook(book){
 if(!book||![1,2,3].includes(book.version)||!Array.isArray(book.events)||!Array.isArray(book.players)||
    !book.events.every(validGame)||new Set(book.events.map(e=>e.id)).size!==book.events.length||
    (book.draft!=null&&(!validDraft(book.draft)||book.events.some(e=>e.id===book.draft.id)))||
    (book.odds!=null&&!Odds.validState(book.odds)))throw Error(T('未知账本格式'));
 Venues.validate(book);
 return normalizeBook(book)
}
function changedDuplicates(local,other){
 const index=new Map((local||[]).map(x=>[x.id,x]));
 const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
   Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
 return (other||[]).filter(x=>index.has(x.id)&&canonical(index.get(x.id))!==canonical(x)).length
}
// The ledger as it is now is stored before an import may change it. This comes before the question,
// so that nothing else can write between the answer and the import. A store that hangs is not waited for.
async function keptFirst(){
 flushLiveNote();
 return Promise.race([Vault.capture('c').then(()=>Vault.safe()),new Promise(done=>setTimeout(()=>done(false),3000))]);
}
const withoutPoint=()=>ask(I18n.word('没能先留恢复点','沒能先留恢復點','No restore point','Chưa lưu được điểm khôi phục'),I18n.word('现在合并的话，之后没办法退回合并前的账本。建议先取消，导出一份备份再试。','現在合併的話，之後沒辦法退回合併前的帳本。建議先取消，匯出一份備份再試。','If you merge now, you cannot go back to the ledger as it was. Cancel and export a backup first.','Nếu gộp ngay, bạn sẽ không thể quay lại sổ trước khi gộp. Nên hủy và xuất bản sao lưu trước.'),I18n.word('仍然合并','仍然合併','Merge anyway','Vẫn gộp'),true);
async function confirmReplacement(incoming){
 if(!Object.hasOwn(incoming,'draft'))return;
 if(!storageIssue)flushLiveNote();
 const expected=loadedBook;
 Vault.capture('c');
 const review=importReview(incoming.events,[...(incoming.pokerHands||[]),incoming.pokerDraft,...(incoming.freeHands||[])],incoming.draft);
 if(!await ask(T('替换本机账本？'),`${T('整本恢复会替换本机全部记录、玩家与现场草稿。')}\n${T('当前')}　${storageIssue?T('本机账本无法读取'):inventory(db)}\n${T('备份')}　${inventory(incoming)}\n${T('请先另存当前备份。确定替换吗？')}`,T('替换账本'),true,review))return;
 try{await replaceLedger(incoming,expected)}catch(e){toast(e.message);return}
 clearTimeout(liveNoteTimer);pendingNote=null;
 configureBook();
 scope='cash';filterExpanded=false;range=statsRange=listRange='all';ledgerState={top:0,shown:LEDGER_BATCH};personFilter='all';searchText='';go('home');
 toast(T('已恢复整本备份'));return
}
window.receiveLedger=async function(s){
 try{
  if(!s||typeof s!=='string'||!fitsLedger(s))
    return toast(T('请使用不超过 12 MB 的账本文件。'));
  const file=JSON.parse(s);
  // Full exports in every supported version have a draft slot, even when
  // it is null. Classify before normalization can supply any defaults.
  const full=file!=null&&Object.hasOwn(file,'draft');
  const incoming=checkBook(file);
  if(storageIssue){
    if(!full)return toast(T('本机账本无法读取，暂时不能合并。请先另存原文件，再选择完整备份。'));
    return await confirmReplacement(incoming)
  }
  const kept=await keptFirst();
  const ids=new Set(db.events.map(e=>e.id)),fresh=[];
  if(draft())ids.add(draft().id);
  for(let e of incoming.events){if(!ids.has(e.id)){fresh.push(e);ids.add(e.id)}}
  const labels=labelsToAdd(db.events,incoming.events);
  const canDraft=!!incoming.draft&&!draft()&&(!db.setup||isQuick(incoming.draft))&&!ids.has(incoming.draft.id);
  const canSetup=!!incoming.setup&&!db.setup&&(!draft()||isQuick(draft()));
  const hands=HandBook.incoming(incoming),moreHands=hands.length;
  if(incoming.pokerDraft&&!db.pokerDraft&&!db.pokerHands?.some(h=>h.id===incoming.pokerDraft.id))hands.push(incoming.pokerDraft);
  const matches=nameConflicts(incoming.players),notes=FreeNotes.incoming(incoming);
  const review=importReview(fresh,[...hands,...notes],canDraft?incoming.draft:draft(),true)+conflictChoices(matches);
  const conflicts=changedDuplicates(db.events,incoming.events)+changedDuplicates(db.pokerHands,incoming.pokerHands)+changedDuplicates(db.players,incoming.players)+changedDuplicates(db.freeHands,incoming.freeHands);
  const extra=(conflicts?T('有 {0} 笔同编号内容不同，保留本机版本。',conflicts):'')+(moreHands?T('新增独立手牌 {0} 手。',moreHands):'')+(notes.length?T('新增自由记录 {0} 条。',notes.length):'')+
   (incoming.pokerDraft?T(!db.pokerDraft&&!db.pokerHands?.some(h=>h.id===incoming.pokerDraft.id)?'同时恢复手牌草稿。':'保留本机记录，跳过传入的手牌草稿。'):'');
  const message=[
    T('保留本机记录，只添加新内容。'),
    T('新增 {0} 笔流水，跳过 {1} 笔同编号流水。',fresh.length,incoming.events.length-fresh.length),
    draft()&&incoming.events.some(e=>e.id===draft().id)?T('备份里有一场已结算，但本机还在进行中。保留本机现场，结算后不会重复。'):'',
    labels.length?T('补齐 {0} 笔缺少的股份对象或费用备注。',labels.length):'',
    canDraft?T('另恢复一张进行中的牌桌。'):canSetup?T('另恢复开桌前的座位。'):incoming.draft||incoming.setup?T('保留本机牌桌安排。'):'',
    extra
  ].filter(Boolean).join('\n');
  const replaceOption=full?`<button type="button" data-choice="replace" class="sub neg full replaceOption">${T('用备份替换整个账本…')}</button>`:'';
  const info=full||incoming.players.length||moreHands||notes.length?`<small class="fileInventory">${esc(inventory(incoming))}</small>`:'';
  const choice=await decisionDialog(T(full?'导入完整备份':'导入历史记录'),message,
    confirmButtons(T('合并导入'))+replaceOption,false,info+review);
  if(choice==='replace'&&full)return await confirmReplacement(incoming);
  if(choice!==true||!kept&&!await withoutPoint())return;
  flushLiveNote();
  change(()=>{Venues.merge(incoming);applyLabels(labels);
    if(!db.language&&incoming.language)db.language=incoming.language;
    if(!db.view&&incoming.view)db.view=incoming.view;
    if(!db.odds&&incoming.odds)db.odds=incoming.odds;
    // The figures a record was compared with belong to its link. Ours win where both have one.
    if(incoming.clubSeen)db.clubSeen={...Object.fromEntries(Object.entries(Club.seenOf(incoming)).filter(([sid])=>!Object.hasOwn(Club.marksOf(db),sid))),...Club.seenOf(db)};
    if(incoming.club)db.club={...Club.marksOf(incoming),...Club.marksOf(db)};
    mergeProfiles(incoming,canDraft?[...fresh,incoming.draft]:fresh,canSetup,matches);db.events.push(...fresh);if(canDraft)db.draft=incoming.draft;
  });configureBook();
  scope='cash';range=statsRange=listRange='all';ledgerState={top:0,shown:LEDGER_BATCH};go('home');toast(`${T('已新增')} `+fresh.length+` ${T('笔')}`+(moreHands?' · '+T('独立手牌 {0} 手',moreHands):''))
 }catch{toast(T('导入失败，请核对文件格式和可用空间'))}
};
$('import').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
   if(f.size>maxBookBytes)return toast(T('请使用不超过 12 MB 的账本文件。'));
   await window.receiveLedger(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()))
 }catch{toast(T('导入失败，请核对文件格式和可用空间'))}
 finally{e.target.value=''}
};
window.notifyLedger=msg=>{
 if(msg==='已导出本机备份'&&Vault.waiting())Vault.exported();
 const status=$('fileStatus');
 if(!modal.open||!status){toast(T(msg));return}
 status.textContent=T(msg);
 status.className=msg.startsWith('已')?'accent':'neg';
 status.hidden=false;status.scrollIntoView({block:'nearest'})
};
function back(){
 if(decision.open){$('decline').click();return true}
 if(aux.open){if(PlayerRanges.editing())PlayerRanges.cancel();else aux.close();return true}
 if($('odds').open){$('odds').close();return true}
 if(modal.open){closeSheet();return true}
 if(page==='notebook'){HandBook.back();return true}
 if(filterExpanded&&$('filterPanel')){filterExpanded=false;render();return true}
 if(page==='form'){
  collect();
  if(editing&&sessionOrigin?.baseline){
    const diffs=sessionChanges(sessionOrigin.baseline,working);
    if(!diffs.length){leaveSession();return true}
    ask(T('放弃以下修改？'),T('已修改 {0} 项内容，离开结算页将不会保存。',diffs.length),T('放弃修改'),true,diffPreview(diffs)).then(ok=>{if(ok)leaveSession()});
    return true
  }
  ask(T('离开结算页？'),T('未保存的更改会丢失。')+(mode==='live'?T('现场草稿仍会保留。'):''),T('离开'),true).then(ok=>{if(ok)leaveSession()});
  return true
 }
 if(page!=='home'){go('home');return true}return false
}
window.ledgerBack=()=>{Usage.note('systemBack');return back()};
function editWithPayout(e){
 const actual=$('actualCash')?.value;
 typedPayout=null;begin(e,'edit');
 if(actual!=null&&actual!==$('cash').value){$('cash').value=actual;delete working.cashEstimated;preview()}
}
async function act(action,trigger){
 const [k,v]=action.split(':'),i=Number(v),d=draft(),find=()=>db.events.find(e=>e.id===v);
 if(page==='form'&&!modal.open)collect();
 if((k==='quick'||k==='separate'||k==='nav'&&v==='table'&&!d)&&!Venues.choices().length)return Venues.handle('tierEdit',Venues.active());
 switch(k){
 case 'vault':return Vault.handle(v,action.split(':')[2]);
 case 'club':return ClubSync.handle(v,...action.split(':').slice(2));
 case 'note':return FreeNotes.handle(v,...action.split(':').slice(2));
 case 'hb':return HandBook.handle(v,...action.split(':').slice(2));
 case 'ht':return HandText.handle(v);
 case 'nav':{
   if(v==='home')plotSelection=null;
   if(v==='players'||v==='hands'||v==='book'){
     const history=(v==='book'?page==='players'?HandBook.isHistory()?'hands':'players':bookHalf:v)==='hands',same=page==='players'&&HandBook.isHistory()===history;
     filterExpanded=false;go('players',{history,top:same?0:null});break
   }
   if(v==='list'&&page!=='list'){scope='all'}
   if((v==='home'||v==='stats')&&page==='list'){scope='cash'}
   filterExpanded=false;go(v,v==='list'&&page==='list'?{top:0}:{});break
 }
 case 'flow':listRange=statsRange;listCustom=[...statsCustom];scope=v;filterExpanded=false;go('list',{resetLedger:true});break;
 case 'resetScope':scope=defaultScope();filterExpanded=false;if(page==='list'){ledgerState={top:0,shown:LEDGER_BATCH};root.scrollTop=0}render();break;
 case 'odds':if(v==='hand')openRunOdds();else Odds.open();break;
 case 'auxClose':aux.close();break;
 case 'pick':pickCards(i);break;
 case 'unpick':picking.cards.splice(i,1);drawPicker();break;
 case 'clearCards':picking.cards.length=picking.fixed??0;drawPicker();break;
 case 'applyPick':applyPick();break;
 case 'link':linkPlayer(i);break;
 case 'plusRival':if(runout.rows.length<maxRunSeats()){runout.rows.push({cards:[]});drawRun();previewEquity()}break;
 case 'minusRival':if(runout.rows.length>2){
   mapRunRows(runout.rows.map((_,j)=>j).filter(j=>j!==i));
   runout.rows.splice(i,1);drawRun();previewEquity()
 }break;
 case 'sideAdd':case 'sideRemove':case 'sideSeat':case 'lockPot':
   changePool(k,i,Number(action.split(':')[2]));break;
 case 'poolMode':
   runout.manual=v==='manual';
   if(runout.manual&&runout.split&&!runout.previous.pot&&!runout.previous.sides.length){
     runout.previous={pot:$('pot').value,cost:$('cost').value,mainStreet:runout.mainStreet,sides:runout.sides}
   }
   syncStacks();break;
 case 'close':closeSheet();break;
 case 'guide':openGuide();break;
 case 'pickVenue':case 'pickedVenue':case 'venues':case 'venue':case 'chooseVenue':case 'venueNew':case 'venueSave':case 'venueRename':case 'tierEdit':
 case 'copyTier':case 'addBlind':case 'removeBlind':case 'tierSave':case 'catalogRemove':case 'catalogRestore':
   return Venues.handle(k,v,action.split(':')[2],trigger);
 case 'settings':settings();break;
 case 'usage':await Usage.handle(v);break;
 case 'theme':
   if(['system','light','dark'].includes(v)){
     change(()=>db.theme=v);applyTheme();settings()
   }
   break;
 case 'language':
   if(I18n.choices.some(([key])=>key===v)){
     change(()=>db.language=v);I18n.set(v);render();settings()
   }
   break;
 case 'upgradeBackup':Vault.exporting(false);native.exportUpgrade('Poker-Ledger-before-upgrade-'+clock().replace(':','-')+'.json');break;
 case 'upgradeDelete':
   if(await ask(T('删除升级前副本？'),T('只删除这份副本，保留当前账本。'),T('删除副本'),true)){
     if(!native.deleteUpgrade())throw Error(staleMessage());
     $('restoreCopy').innerHTML=previousControls()
   }
   break;
 case 'previous':case 'previousDelete':await previousAction(k==='previousDelete');break;
 case 'import':native?native.importFile():$('import').click();break;
 case 'tryWeb':LPL.openWeb();break;
 case 'tour':{const parent=plotParent(trigger);LPL.tour(v);setPlotParent(parent);break}
 case 'downloadJSON':await exportFile(true);break;
 case 'downloadCopy':case 'deleteCopy':await LPL.manageCopy(k==='deleteCopy');break;
 case 'updateWeb':await LPL.checkUpdate();break;
 case 'export':await exportFile();break;

 case 'players':HandBook.showPlayers();break;
 case 'personType':personFilter=v;render();break;
 case 'pr':return PlayerRanges.handle(v,action.split(':')[2]);
 case 'person':editPerson(personById(v));break;
 case 'tag':{
   const raw=tagPresets()[i];if(!raw)break;
   const tag=tagLabel(raw),t=tagNames($('tags').value);
   $('tags').value=(t.includes(tag)?t.filter(x=>x!==tag):[...t,tag]).join(I18n.latin?', ':'，');
   editorDirty=true;updateTags();break
 }
 case 'tagAdd':openAddTag();break;
 case 'tagReset':
   if(await ask(T('恢复默认常用标签？'),T('将恢复全部 15 个默认常用标签，不会修改已保存玩家的标签。'),T('恢复默认'))){
     change(()=>{delete db.tagPresets});refreshTagSection()
   }
   break;
 case 'roleAdd':openAddRole();break;
 case 'addMemo':{
   $('memos').insertAdjacentHTML('afterbegin',noteRow({day:page==='table'&&d?dayOf(d):pokerDay(clock()),body:''}));
   const box=$('memos').querySelector('textarea');box.focus();box.scrollIntoView({block:'center'});break
 }
 case 'personEdit':editPerson(personById(v));break;
 case 'personSave':savePerson(v);break;
 case 'personDelete':{
   const p=personById(v);
   if(await ask(T('删除玩家？'),`${T('将删除「')}${p.name}${T('」的档案和笔记。已记录的阵容快照和手牌仍保留。')}`,T('删除玩家'),true)){
     change(()=>{
       FreeNotes.forgetPlayer(v);
       db.players=db.players.filter(x=>x.id!==v);
       if(db.setup)db.setup.seats=db.setup.seats.map(s=>s.playerId===v?anonymous():s)
     });
     if(plan?.seats)plan={...plan,seats:plan.seats.map(s=>s.playerId===v?anonymous():s)};
     const ret=personReturn;personReturn=null;
     if(ret?.evId){const ev=db.events.find(x=>x.id===ret.evId);render();if(ev){detail(ev);if(ret.top!=null)modal.scrollTop=ret.top}else modal.close()}
     else if(page==='notebook'||page==='stats'||page==='list'){modal.close();render()}
     else if(page==='table')go('table');
     else HandBook.showPlayers()
   }
   break
 }

 case 'runFor':handSheet(find());break;
 case 'monthly':monthlyExtra=!monthlyExtra;saveView();render();break;
 case 'filterMore':
   filterExpanded=!filterExpanded;
   render();break;
 case 'scope':scope=v;filterExpanded=false;if(page==='list'){ledgerState={top:0,shown:LEDGER_BATCH};root.scrollTop=0}render();break;
 case 'range':
   if(v==='custom'){
     const dates=activeRange()==='custom'?activeCustom():period('30');
     sheet(T('选择牌日区间'),`${dateField('firstDay',T('开始牌日'),dates[0],true)}${dateField('lastDay',T('结束牌日'),dates[1],true)}<small>${T('含首尾两天，次日 08:00 前的牌局归到前一天。')}</small>${btn(T('应用区间'),'applyDates','primary')}`)
   }else{setActiveRange(v);Vault.keepRange(page,v);filterExpanded=false;if(page==='list'){ledgerState={top:0,shown:LEDGER_BATCH};root.scrollTop=0}render()}
   break;
 case 'applyDates':{
   const a=$('firstDay').value,b=$('lastDay').value;
   if(!a||!b||a>b)throw Error(T('请选择有效的起止日期'));
   setActiveRange('custom',[a,b]);filterExpanded=false;if(page==='list'){ledgerState={top:0,shown:LEDGER_BATCH};root.scrollTop=0}modal.close();render();break
 }
 case 'curve':curve=v;saveView();render();break;
 case 'axis':axis=v;saveView();render();break;
 case 'more':ledgerState.shown+=LEDGER_BATCH;maybeLoadMoreLedger();break;
 case 'all':scope='all';listRange='all';filterExpanded=false;go('list',{resetLedger:true});break;
 case 'plotDay':openPlotDay(v);break;
 case 'entry':{
   const parent=plotParent(trigger);
   detail(find());setPlotParent(parent);
   const index=action.split(':')[2];
   if(index!=null)modal.querySelectorAll('.showdown')[+index]?.scrollIntoView({block:'center'});
   break
 }
 case 'confirmCash':confirmCash(find());break;
 case 'outlier':{
   const e=find(),top=modal.scrollTop;
   change(()=>e.payoutException=!e.payoutException);
   detail(e);modal.querySelector('.payCheck').open=true;modal.scrollTop=top;break
 }
 case 'edit':editWithPayout(find());break;
 case 'clockEdit':editClock(v);break;
 case 'duration':
   if(v){
     editWithPayout(find())
   }
   durationSheet();break;
 case 'useMinutes':applyMinutes(v?i:$('sessionMinutes').valueAsNumber);break;
 case 'delete':{
   const e=find(),game=TS.canRun(e);
   const message=`${date(e.start)} · ${nameOf(e)} · ${signed(e.net)} ${T('元。删除后无法撤销。')}`+
     (e.hands?.length?'\n'+T('本场的 All-in EV 记录也会全部删除。'):'');
   if(await ask(T(game?'删除整场牌局？':'删除这笔记录？'),message,T(game?'删除整场':'删除记录'),true)){
     change(()=>{
       db.events=db.events.filter(e=>e.id!==v);
       Club.deleted(db,v);
       for(const h of [...(db.pokerHands||[]),db.pokerDraft].filter(Boolean))if(h.sessionId===v)delete h.sessionId;
       FreeNotes.forgetSession(v)
     });modal.close();render()
   }
   break
 }
 case 'ploForm':begin(freshOmaha(),'new');break;
 case 'ploMode':
   if(working.kind!=='plo'||![4,5].includes(i)||working.holeCount===i)break;
   if(working.hands.length)throw Error(T('已有跑马，不能切换底牌张数'));
   working.holeCount=i;render();break;
 case 'mttForm':tournament(find());break;
 case 'mttSave':saveTournament(find());break;
 case 'money':moneySheet(v?find():null);break;
 case 'addMoney':moneySheet(null,v);break;
 case 'saveMoney':{
  const start=$('when').value,t=modal.querySelector('[name=kind]:checked').value,n=$('value').valueAsNumber,note=$('memo').value,venue=$('recordVenue')?.value;
  if(!['expense','bonus'].includes(t)||!valid(n)||!n||!Number.isFinite(ms(start)))throw Error(T('请填正确的金额和时间'));
  const net=t==='expense'?-n:n,cash=Math.max(0,net),buy=Math.max(0,-net);
  if(v){
    const target=find();if(!target)throw Error(T('未找到原记录'));
    change(()=>{
      Object.assign(target,{start,end:start,kind:t,cash,buy,net,note});
      moveRecord(target,venue);
      if(target.line)target.flags=['已在本机修改，原账见第 '+target.line+' 行']
    });
    modal.close();render();toast(T('已保存修改')+Venues.elsewhere(target));break
  }
  change(()=>db.events.push({id:uid(),...Venues.stamp(venue),start,end:start,mins:0,kind:t,n:0,rb:0,fee:0,cash,buy,net,note}));
  sessionOrigin=null;working=null;await act('all');
  if(Venues.elsewhere(db.events.at(-1)))toast(T('已保存')+Venues.elsewhere(db.events.at(-1)));
  break
 }
 case 'new':addMenu();break;
 case 'quick':quickSheet();break;
 case 'quickStake':
   for(const b of modal.querySelectorAll('[data-do^="quickStake:"]'))b.classList.toggle('on',b.dataset.do===action);
   remainingKeys();
   if($('leftHours').dataset.elapsed){
     const left=Venues.rule(Venues.token(v)).mins-Number($('leftHours').dataset.elapsed);
     setTimeLeft(left<0?null:left,left>=0)
   }
   else showQuickTime();
   break;
 case 'timeLeft':setTimeLeft(i,true);break;
 case 'stepLeft':setTimeLeft((timeLeft()??0)+i);break;
 case 'clearLeft':setTimeLeft(null);break;
 case 'quickStart':startQuick();break;
 case 'separate':begin(fresh(lastStake()),'new');break;
 case 'adjust':{
   const field=$(v),n=Number(action.split(':')[2]);
   if(!field||!valid(field.valueAsNumber)||!valid(field.valueAsNumber+n))break;
   field.value=field.valueAsNumber+n;
   field.dispatchEvent(new Event('input',{bubbles:true}));break
 }
 case 'stake':if(Venues.key(working)!==Venues.token(v)){
  const own=sessionOrigin.carried;
  await useTerms(own?.structure.id===v?clone(own):Venues.terms(Venues.token(v)))
 }break;
 case 'onTime':
  changeClock('tableStart',onTime(working)?shift(working.start,-sessionOrigin.delay):working.start);break;
 case 'shift':case 'now':{
  changeClock('end',k==='now'?clock():shift(working.end,i));break
 }
 case 'pace':$('hph').value=i;preview();break;
 case 'grade':chooseGrade(v);break;
 case 'halfFee':{
   const r=Venues.rule(working);if(!r?.halfFee)break;
   if(working.entry===r.halfFee){
     const restore=sessionOrigin.previousFee&&sessionOrigin.previousFee!==r.halfFee?sessionOrigin.previousFee:r.fee;
     working.entry=restore;$('entry').value=restore;
     let changed=false;
     for(const x of working.rebuys)if(x.fee===r.halfFee&&x.halfAuto){x.fee=r.fee;delete x.halfAuto;changed=true}
     if(changed)render();else preview();
   }else{
     if(working.entry>0&&working.entry!==r.halfFee)sessionOrigin.previousFee=working.entry;
     working.entry=r.halfFee;$('entry').value=r.halfFee;
     let changed=false;
     for(const x of working.rebuys)if(x.fee===r.fee){x.fee=r.halfFee;x.halfAuto=true;changed=true}
     if(changed)render();else preview();
   }
   break
 }
 case 'waiveFee':{
   const r=Venues.rule(working);
   if(working.entry>0)sessionOrigin.beforeWaiver=working.entry;
   $('entry').value=working.entry===0?(sessionOrigin.beforeWaiver??r?.fee??200):0;
   preview();break
 }
 case 'cashAction':
   if(working.cashEstimated)delete working.cashEstimated;
   else suggestCash();
   preview();break;
 case 'rebuy':{
   const r=Venues.rule(working),half=!!(r?.halfFee&&working.entry===r.halfFee);
   working.rebuys.push({buy:working.buy,fee:working.kind==='plo'?working.entry:half?r.halfFee:(r?.fee??200),...(half?{halfAuto:true}:{})});
   render();break
 }
 case 'discount':delete working.rebuys[i].halfAuto;working.rebuys[i].fee=Venues.rule(working).level3Fee;render();break;
 case 'unbuy':{const r=working.rebuys.splice(i,1)[0];if(r.at)working.log=working.log.filter(x=>!(x.type==='buy'&&x.at===r.at));render();break}
 case 'reconcile':sessionOrigin.reconcile=!sessionOrigin.reconcile;preview();break;
 case 'save':await finish();break;
 case 'cancel':back();break;
 case 'timing':
   if(v==='late')late??={minutes:15,at:clock(),post:false};
   else late=null;
   planTool='people';render();break;
 case 'elapsed':
   if(v==='custom'){lateEditor();break}
   late.minutes=i;render();break;
 case 'lateEdit':lateEditor();break;
 case 'lateSave':{
   const at=$('seatedAt').value,minutes=$('elapsedMins').valueAsNumber;
   if(!valid(minutes)||minutes<1||minutes>lateMax())throw Error(T('请填 1～{0} 分钟',lateMax()));
   if(!Number.isFinite(ms(at))||at>clock())throw Error(T('入座时间不能晚于现在'));
   Object.assign(late,{at,minutes});modal.close();render();break
 }
 case 'post':late.post=v==='post';render();break;
 case 'count':resizePlan(i);break;
 case 'tool':planTool=v;render();break;
 case 'arrange':changePlan(i);break;
 case 'start':startGame(Venues.token(v));break;
 case 'seat':{
   seatNo=i;const p=personAt(seated()[i]);if(p)editPerson(p,i);else seatSheet(i);break
 }
 case 'editSeated':{
   const p=personAt(seated()[i]);if(p)editPerson(p,i);break
 }
 case 'manage':
   if(editorDirty&&!await ask(T('转到座位管理？'),T('编辑中的修改尚未保存。可以先取消并保存笔记。'),T('放弃修改'),true))return;
   seatSheet(i);break;
 case 'opening':openingSheet();break;
 case 'nextDeal':{
   const marker=dealMarker(d.log);
   if(marker?.next==null)return;
   const no=marker.no+1,button=marker.next;
   logEvent({type:'deal',no,button,title:'第 '+no+' 手 · BTN '+(button+1)+' 号'});break
 }
 case 'openBtn':{
   if(!d){savePlan({...plan,button:i});break}
   const first=TS.opening(seated(),i);
   if(!first||TS.orbits(d.log).taps)throw Error(T('请先核对在座人数和 BTN'));
   logEvent({type:'opening',opening:first,title:'起始 BTN '+(i+1)+' 号 · '+first.n+' 人'});break
 }
 case 'roll':$('wheel').setCount(i);break;
 case 'set':{
  const name=['reg','guest','unknown'].includes(v)?$('nickname').value.trim():'';
  setSeat(v==='guest'?'fun':v,name);break
 }
 case 'setRole':{
  const r=roleById(v);if(!r)break;
  const name=$('nickname').value.trim();
  const profile=name?(personByName(name)||profileForRole(name,r.id)):null;
  setSeat(r.base,name,profile);break
 }
 case 'player':{const p=personById(v);setSeat(p.type,p.name,p);break}
 case 'swap':sheet(T('选择目标座位'),`<div class="two">${seated().map((s,j)=>seatNo===j?'':btn((j+1)+' · '+esc(seatName(s)),'swapWith:'+j)).join('')}</div>`);break;
 case 'swapWith':swapSeats(i);break;

 case 'planned':sheet(T('计划结束时间'),`${arrivalSummary(d)}${dateField('plan',T('用于判断重购阶段'),d.end)}${btn(T('保存'),'planSave','primary')}`);break;
 case 'planSave':if(!(ms($('plan').value)>ms(d.start)))throw Error(T('请核对结束时间'));change(()=>d.end=$('plan').value);go('table');break;
 case 'bb':await logBlind(d);break;
 case 'fix':sheet(T('校正最近一段'),`${input('lap',T('实际完成手数'),Math.round(TS.orbits(d.log).laps.at(-1).hands),'number','required')}${btn(T('保存校正'),'lapSave','primary')}`);break;
 case 'lapSave':{
   const n=+$('lap').value;if(!valid(n)||!n)throw Error(T('请输入正整数'));
   change(()=>Object.assign(d.log.filter(x=>x.type==='bb').at(-1),{hands:n,corrected:true}));go('table');break
 }
 case 'undo':if(await ask(T('撤回上一条？'),logTitle(d.log.at(-1)),T('撤回'),true)){change(()=>{let ev=d.log.pop();if(ev.type==='buy')d.rebuys.pop();if(ev.type==='hand')d.hands.pop()});render()}break;
 case 'sessSeat':openSessionSeat(v,Number(action.split(':')[2]));break;
 case 'sessPerson':{
  const pid=action.split(':')[2],p=personById(pid);
  if(p){personReturn={evId:v,top:modal.scrollTop};editPerson(p)}break
 }
 case 'livebuy':{
  const r=Venues.rule(d),t=Math.ceil((ms(d.end)-Date.now())/60000);
  const feeBtns=[
    r.halfFee&&r.halfFee!==r.level3Fee?btn(`${T('半服')} ${r.halfFee}`,'liveFee:'+r.halfFee,'outline smallbtn'):'',
    r.level3Fee!=null?btn(level3FeeLabel(r),'liveFee:'+r.level3Fee,'outline smallbtn'):'',
    btn(T('免服'),'liveFee:0','outline smallbtn')
  ].filter(Boolean).join('');
  const left=d.quick==='later'?'':`<small>${t>=0?`${T('预计剩余')} `+t+` ${T('分钟')}`:T('已过预计结束时间，请核对费用')}${!d.structure&&TS.isLevel3(d.stake,t)?' · Level 3':''}</small>`;
  sheet(T('重购一组'),`<h3>${T('本金')} ${fmt(d.buy)} · ${fmt(r.chips)} ${T('码')}</h3>${left}${input('livefee',T('实付行政费'),d.quick==='later'?r.fee:Venues.rate(d,t),'number','required')}<div class="liveFeeKeys">${feeBtns}</div>${input('before',optionalLabel('重购前剩余码量'))}${btn(T('确认重购'),'saveBuy','primary')}`);
  const syncKeys=()=>{const val=$('livefee').value;for(const b of modal.querySelectorAll('.liveFeeKeys button'))b.setAttribute('aria-pressed',String(val!==''&&val===b.dataset.do.split(':')[1]))};
  $('livefee').oninput=syncKeys;syncKeys();
  break
 }
 case 'liveFee':$('livefee').value=i;$('livefee').dispatchEvent(new Event('input',{bubbles:true}));break;
 case 'third':$('livefee').value=200;$('livefee').dispatchEvent(new Event('input',{bubbles:true}));break;
 case 'saveBuy':{
  const fee=+$('livefee').value,left=$('before').value===''?null:+$('before').value,at=Date.now();
  if(!$('livefee').value||!valid(fee)||left!==null&&!valid(left))throw Error(T('核对行政费和码量'));
  change(()=>{d.rebuys.push({buy:d.buy,fee,left,at});if(!isQuick(d))d.log.push({type:'buy',at,title:'重购 · 行政费 '+fee+(left===null?'':' · 余 '+left+' 码')})});go('table');break
 }
 case 'newRival':return createRival(v);
 case 'opponent':runout.rows[linkIndex].playerId=v;aux.close();drawRun();showPoolShares();runQuote();break;
 case 'hand':handSheet();break;
 case 'editHand':{
   const [,,index,id]=action.split(':');
   editRun(v,Number(index),id);break
 }
 case 'equity':await recordHand();break;
 case 'dropHand':{
   const [,,index,id]=action.split(':');
   await dropHand(v,Number(index),id);break
 }
 case 'settle':{
  flushLiveNote();
  const w=clone(d);w.end=clock();
  if(w.quick==='later')w.start=shift(w.end,-Venues.rule(w).mins);
  if(isQuick(w)&&w.log[0]?.source==='manual')w.log[0].at=ms(w.start);
  begin(w,'live');break
 }
 case 'discard':if(await ask(T('放弃本场草稿？'),T('本场的座位、计圈、重购和跑马记录将一并删除。已结算的牌局会保留。'),T('放弃草稿'),true)){
   change(()=>{db.draft=null;for(const h of [...(db.pokerHands||[]),db.pokerDraft].filter(Boolean))if(h.sessionId===d.id)delete h.sessionId;FreeNotes.forgetSession(d.id)});
   if(isQuick(d))go('home');else render()
 }break;
 }
}
document.addEventListener('click',async ev=>{
 const key=ev.target.closest('#aux [data-od]')?.dataset.od;
 if(key?.startsWith('choose:')){
   const p=picking;
   if(p.cards.length===p.max)p.cards=[];
   p.cards.push(+key.split(':')[1]);
   try{if((p.i>=0||p.fixed!=null)&&p.cards.length===p.max)applyPick();else drawPicker()}catch(e){aux.close();toast(T(e.message))}
   return
 }
 const a=ev.target.closest('[data-do]');if(!a)return;
 if(a.dataset.do==='removeMemo'){
   const row=a.closest('.handMemo');
   if(!row.querySelector('textarea').value.trim()||await ask(T('移除手牌记录？'),T('保存玩家后生效。'),T('移除'),true)){row.remove();editorDirty=true}
   return
 }
 act(a.dataset.do,a).catch(e=>{Usage.note('actionError');toast(T(e.message))})
});

document.addEventListener('input',ev=>{HandBook.inputEvent(ev.target);FreeNotes.inputEvent(ev.target)});
document.addEventListener('change',ev=>{
 if(ev.target.name==='kind'&&$('moneySign')){
  const minus=ev.target.value==='expense';
  $('moneySign').className=minus?'neg':'pos';
  $('moneySign').textContent=minus?'−':'+'
 }
 if(ev.target.closest('#playerEditor'))editorDirty=true;
 if(ev.target.id==='evToggle'){showEV=ev.target.checked;drawPlot();try{saveView()}catch(e){toast(T(e.message))}}
 if(ev.target.id==='costToggle'){showFees=ev.target.checked;drawPlot();try{saveView()}catch(e){toast(T(e.message))}}
 if(ev.target.id==='liveNote')tryFlushLiveNote();
 if(ev.target.id==='sessionVenue'&&page==='form')moveSession(ev.target.value).catch(e=>toast(T(e.message)))
});
root.addEventListener('scroll',()=>{
 if(page==='list'){ledgerState.top=root.scrollTop;maybeLoadMoreLedger()}
 else if(page==='players'&&HandBook.isHistory()){HandBook.rememberScroll(root.scrollTop);HandBook.maybeLoadMore()}
},{passive:true});
// Use the same destinations and scroll handling for taps and swipes.
(()=>{
 const tabs=()=>['nav:home',...(db.events.length?['nav:stats']:[]),'nav:list',...(ClubSync.tab()?['nav:sessions']:[]),'hb:section:records','hb:section:runs','nav:players'];
 const current=()=>page==='players'&&HandBook.isHistory()?'hb:section:'+HandBook.section():'nav:'+page;
 let start=null;
 root.addEventListener('touchstart',e=>{
   start=null;
   const from=current();
   if(e.touches.length!==1||document.querySelector('dialog[open]')||!tabs().includes(from))return;
   if(e.target.closest('.hscroll,#plot,#wheel,.tablewrap,input,textarea,select,.felt'))return;
   const strip=e.target.closest('.seg,.roleFilter');
   if(strip&&strip.scrollWidth>strip.clientWidth+1)return;
   const t=e.touches[0];
   start={from,id:t.identifier,x:t.clientX,y:t.clientY,at:Date.now()}
 },{passive:true});
 root.addEventListener('touchcancel',()=>{start=null},{passive:true});
 root.addEventListener('touchend',e=>{
   const origin=start;start=null;
   if(!origin||e.touches.length||e.changedTouches.length!==1||current()!==origin.from||document.querySelector('dialog[open]'))return;
   const t=e.changedTouches[0],dx=t.clientX-origin.x,dy=t.clientY-origin.y,dt=Date.now()-origin.at;
   if(t.identifier!==origin.id||dt>550||Math.abs(dx)<68||Math.abs(dx)<Math.abs(dy)*1.6)return;
   const list=tabs(),idx=list.indexOf(origin.from),next=list[idx+(dx<0?1:-1)];
   if(idx<0||!next)return;
   if(e.cancelable)e.preventDefault();
   act(next).catch(err=>toast(T(err.message)))
 },{passive:false})
})();
let liveNoteTimer,pendingNote;
function flushLiveNote(){
 clearTimeout(liveNoteTimer);
 const d=draft();
 const value=d&&pendingNote?.id===d.id?pendingNote.value:null;
 if(d&&value!=null&&value!==(d.note||''))change(()=>{d.note=value});
 pendingNote=null
}
function tryFlushLiveNote(){
 try{flushLiveNote()}catch(e){toast(T(e.message))}
}
window.addEventListener('pagehide',tryFlushLiveNote);
document.addEventListener('visibilitychange',()=>{if(document.hidden)tryFlushLiveNote()});
window.flushLedgerDraft=tryFlushLiveNote;
root.addEventListener('input',ev=>{
 if(ev.target.id==='personSearch'){searchText=ev.target.value;$('profileGrid').innerHTML=playerList();return}
 if(ev.target.id==='liveNote'&&draft()){
   clearTimeout(liveNoteTimer);
   pendingNote={id:draft().id,value:ev.target.value};
   liveNoteTimer=setTimeout(tryFlushLiveNote,320);
   return
 }
 if(page!=='form')return;
 if(ev.target.id==='cash'){delete working.cashEstimated;sessionOrigin.autoZero=false}
 if(working.kind==='plo'&&['ploBuy','entry','startChips'].includes(ev.target.id)){
   if(ev.target.id==='startChips')sessionOrigin.followBuy=false;
   if(ev.target.id==='ploBuy'&&sessionOrigin.followBuy)$('startChips').value=ev.target.value;
   collect();suggestCash()
 }
 if(ev.target.id==='chips')suggestCash();
 preview()
});
// Opening an existing ledger never rewrites its bytes. Convert legacy fields in memory only.
try{
 checkBook(db);configureBook();
 ({home:range=range,stats:statsRange=statsRange}=Vault.ranges());
 render()
}catch{
 storageIssue=true;db=blank();configureBook();render()
}
HandText.watchLater();
Vault.start();
ClubSync.start();
Usage.init();
LPL.start()
