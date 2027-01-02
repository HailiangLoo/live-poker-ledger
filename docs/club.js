'use strict';
// Sessions from the association's member page. Android keeps that login in a page of its own and
// only hands over two read-only answers. Nothing in the ledger is ever sent.
// New sessions are added by themselves. A record that is already there only changes after a tap.
const Club=((TS)=>{
 const hour=3600000,prefix='in52-',own=sid=>prefix+sid;
 const clubDay=t=>TS.clock(t-6*hour).slice(0,10); // Its day starts at 06:00, the ledger's at 08:00.
 // The desk's clock hands out fractions of a millisecond, so a time need not be a whole number.
 const whole=n=>Number.isSafeInteger(n)&&n>=0&&n<1e10,moment=t=>Number.isFinite(t)&&t>1.7e12&&t<4e12;
 const day=g=>g.sid.replace(/^P?(....)(..)(..).*/,'$1-$2-$3');
 const known=sid=>typeof sid==='string'&&/^P?\d{8}-[^<>"'&`\\:\u0000-\u001f\u007f-\u009f]{1,60}-\d{1,4}$/.test(sid);
 const title=g=>g.tour+(g.no>1?` 第${g.no}場`:''),first=s=>s.replace(/ 第1場$/,''); // The first one may be named either way.
 const list=a=>Array.isArray(a)?a:[];
 // book.club maps a session to the record it belongs to, so a deleted record is not added again.
 // '-' means its open table was created once, 'x' means the owner left it out.
 // Settled by hand and deleted before the club had a result: it stays deleted then, too.
 const deleted=(book,id)=>{const sid=id.startsWith(prefix)?id.slice(prefix.length):'';if(sid&&marksOf(book)[sid]==='-')book.club[sid]=id};
 const mapOf=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},marksOf=book=>mapOf(book?.club);
 // book.clubSeen keeps the figures a record was compared with. When the desk corrects them later, the owner is asked once more.
 const seenOf=book=>mapOf(book?.clubSeen),figures=g=>g.settled&&whole(g.payout)?[g.groups,g.spend,g.payout].join('/'):'';
 // Its notices keep the minute of every entry and settlement, long after the live list drops them.
 const notesOf=mine=>list(mine?.log).filter(l=>l&&moment(l.at)&&typeof l.t==='string'&&typeof l.b==='string').sort((a,b)=>a.at-b.at);
 const entriesOf=notes=>notes.map(l=>({at:l.at,m:l.k==='ok'&&l.t==='報名成功'&&/^(.+?)，第 (\d+) 組，/.exec(l.b)})).filter(x=>x.m).map(({at,m})=>({at,name:first(m[1]),n:+m[2]}));
 // Skip any row that does not look exactly as expected. A changed page must never become a wrong entry.
 function read(mine,rec){
   const out=new Map();
   const put=(sid,tour,no,rest)=>{
     if(!known(sid)||typeof tour!=='string'||!tour||tour.length>40||!whole(no))return;
     if(![rest.groups,rest.players??0,rest.chips??0,rest.rank??0].every(whole)||rest.groups<1||rest.groups>50)return;
     const stake=+/^(\d{3,6})TLT$/.exec(tour)?.[1]||0;
     const g={...out.get(sid),sid,tour,no,...rest,stake:TS.rules[stake]&&/^\d{8}-\d+-\d{1,3}$/.test(sid)&&sid.split('-')[1]===String(stake)?stake:0};
     out.set(sid,g)
   };
   const money=(s,p)=>whole(s)&&whole(p)?{spend:s,payout:p}:{};
   for(const r of list(rec?.rows))if(Array.isArray(r)){
     const [sid,,tour,no,players,groups,chips,rank,spend,payout]=r;
     put(sid,tour,no,{players,groups,chips,rank,settled:true,...money(spend,payout)})
   }
   for(const x of list(mine?.games)){
     const m=typeof x?.name==='string'&&/^(.+?)(?: 第(\d+)場)?$/.exec(x.name),r=x?.res;
     if(!m)continue;
     put(x.sid,m[1],+(m[2]||1),r?{players:r.np,groups:r.n,chips:r.c,rank:r.r,settled:true,...money(r.s,r.p),...(moment(x.t)?{end:x.t}:{})}:{groups:x.n});
     const g=out.get(x.sid);
     if(g&&moment(x.at))g.at=x.at
   }
   const notes=notesOf(mine),entries=entriesOf(notes);
   const ends=notes.map(l=>({at:l.at,m:l.k==='res'&&/^(.+) 結算了$/.exec(l.t)})).filter(x=>x.m).map(({at,m})=>({at,name:first(m[1])}));
   for(const g of out.values()){
     const name=title(g),named=entries.filter(x=>x.name===name),mineAll=named.filter(x=>clubDay(x.at)===day(g)),next=TS.addDays(day(g),1);
     // A night may run past six. What follows still belongs to it, unless the next day has a session of that name.
     if(![...out.values()].some(x=>title(x)===name&&day(x)===next))
       mineAll.push(...named.filter(x=>clubDay(x.at)===next&&TS.clock(x.at).slice(11)<'10:00'&&x.at<(g.end??Infinity)&&(x.n>1||!mineAll.length)));
     // A cancelled entry starts again at group 1. Only the last start counts.
     const from=mineAll.map(x=>x.n).lastIndexOf(1),used=from<0?[]:mineAll.slice(from);
     g.buyins=Array.from({length:g.groups},(_,i)=>used.find(x=>x.n===i+1)?.at??null);
     if(g.groups===1)g.buyins[0]??=g.at??null;
     g.start=g.buyins[0];
     g.firsts=[...new Set([...mineAll.filter(x=>x.n===1).map(x=>x.at),g.start].filter(Boolean))];
     if(g.settled&&!g.end&&g.start)g.end=ends.find(x=>x.name===name&&x.at>g.start&&x.at-g.start<24*hour)?.at??null;
     if(g.end&&g.start&&(g.end<=g.start||g.end-g.start>24*hour))g.end=null
   }
   return [...out.values()].sort((a,b)=>a.sid<b.sid?-1:a.sid>b.sid?1:0).sort((a,b)=>day(a)<day(b)?-1:day(a)>day(b)?1:a.no-b.no)
 }
 // Split what was paid into groups. Late entries pay half the fee, so those are the last ones.
 function fees(g){
   const r=TS.rules[g.stake];
   if(!r||!whole(g.spend))return null;
   const off=g.groups*(r.buy+r.fee)-g.spend,step=r.fee-(r.halfFee??r.fee);
   const half=off===0?0:step?off/step:-1;
   if(!Number.isInteger(half)||half<0||half>g.groups)return null;
   // The half fee only exists in the last 50 minutes. Long before the end, the discount was something else.
   const at=half?g.buyins?.[g.groups-half]:0;
   if(at&&g.end&&g.end-at>110*60000)return null;
   return Array.from({length:g.groups},(_,i)=>i>=g.groups-half?r.halfFee:r.fee)
 }
 // A first guess for a form the owner still checks: whatever was waived comes off the earliest groups.
 function guess(g){
   const r=TS.rules[g.stake],paid=fees(g);
   if(paid||!r)return paid;
   let left=whole(g.spend)?g.spend-g.groups*r.buy:-1;
   if(left<0||left>g.groups*r.fee)return Array(g.groups).fill(r.fee);
   return Array.from({length:g.groups},()=>{const fee=Math.min(left,r.fee);left-=fee;return fee}).reverse()
 }
 // The fees when they add up to exactly what was paid, also with some of them waived.
 const split=g=>{const paid=guess(g);return paid&&whole(g.spend)&&g.groups*TS.rules[g.stake].buy+TS.sum(paid,x=>x)===g.spend?paid:null};
 const remark=g=>['協會紀錄',`第 ${g.no} 場`,g.players?g.players+' 人':'',g.rank?`第 ${g.rank} 名`:''].filter(Boolean).join(' · ');
 // The same shape the settlement form saves, or null when anything is unclear.
 function entry(g,times=g){
   const paid=fees(g),r=TS.rules[g.stake];
   if(!paid||!whole(g.payout)||!times.start||!times.end)return null;
   const start=TS.clock(times.start),end=TS.clock(times.end),mins=(TS.ms(end)-TS.ms(start))/60000;
   if(mins<=0||mins>1440)return null;
   const d={id:own(g.sid),kind:'cash',game:'',stake:g.stake,hph:TS.defaultHph,start,end,buy:r.buy,entry:paid[0],misc:0,
     cash:g.payout,chips:g.chips,rebuys:paid.slice(1).map((fee,i)=>({buy:r.buy,fee,...(g.buyins?.[i+1]?{at:g.buyins[i+1]}:{})})),note:remark(g),hands:[],log:[]};
   const e={...d,...TS.calc(d),mins};
   TS.setPace(e);
   return e
 }
 const cost=e=>e.buy+e.rb+e.fee-(e.misc||0);
 // What the association has differently. Times, notes, hands and tips stay the owner's.
 function differences(g,e){
   const rows=[];
   if(whole(g.payout)&&e.cash!==g.payout)rows.push(['cash',e.cash,g.payout]);
   if(1+e.n!==g.groups)rows.push(['groups',1+e.n,g.groups]);
   if(whole(g.spend)&&cost(e)!==g.spend&&split(g))rows.push(['cost',cost(e),g.spend]);
   if(rows.length&&whole(g.chips)&&e.chips!==g.chips)rows.push(['chips',e.chips??'',g.chips]);
   return rows
 }
 function corrected(e,g){
   const next={...e,cash:g.payout,chips:g.chips},paid=split(g);
   delete next.cashEstimated;delete next.payoutException;
   if(paid&&(1+e.n!==g.groups||cost(e)!==g.spend)){
     const r=TS.rules[g.stake];
     next.buy=r.buy;next.entry=paid[0];next.misc=e.misc||0;
     next.rebuys=paid.slice(1).map((fee,i)=>({...(e.rebuys?.[i]||(g.buyins?.[i+1]?{at:g.buyins[i+1]}:{})),buy:r.buy,fee}));
     Object.assign(next,TS.calc(next))
   }else next.net=next.cash-next.buy-next.rb-next.fee;
   return next
 }
 // Decide without touching anything. add and live are safe to do alone; check needs the owner.
 function plan({mine,rec,events,draft=null,marks={},seen={},clocks={},now=Date.now()}){
   const all=read(mine,rec),out={add:[],check:[],mark:{},seen:{},sure:[],drop:[],live:null,finish:null,sessions:all.length,hidden:rec?.money===false};
   const ids=new Set(events.map(e=>e.id)),linked=new Set(Object.values(marks));
   const open=all.filter(g=>!Object.hasOwn(marks,g.sid)||marks[g.sid]==='-');
   const free=new Set(events.filter(e=>TS.isGame(e)&&!linked.has(e.id)&&!e.id.startsWith(prefix)));
   const from=e=>TS.ms(e.start),to=e=>TS.ms(e.end);
   const same=(g,e)=>g.stake>0&&(e.kind??'cash')==='cash'&&!e.venueId&&e.stake===g.stake;
   const shared=(g,e)=>g.start&&g.end?Math.min(g.end,to(e))-Math.max(g.start,from(e)):0;
   const pairs=[],taken=new Map();
   const settled=open.filter(g=>g.settled);
   let waiting=[];
   const begins=g=>clocks[g.sid]<=now+60000&&clocks[g.sid]-g.start<14*hour?clocks[g.sid]:0;
   // Far beyond the usual length the times are off, for example when the desk settles the next day.
   const long=(g,e)=>e.mins>TS.rules[g.stake].mins+120;
   // The owner may open the table a little before or after signing up at the desk. With several entries in one
   // evening it belongs to the nearest, and never to one that is on record already.
   const gap=(g,e)=>Math.abs(from(e)-g.start),noted=g=>ids.has(own(g.sid))||(marks[g.sid]??'-')!=='-'||[...free].some(e=>same(g,e)&&to(e)>g.start&&gap(g,e)<gap(g,draft));
   const seat=!draft||draft.id.startsWith(prefix)?null:all.filter(g=>same(g,draft)&&g.start&&from(draft)>g.start-2*hour&&from(draft)<(g.end||g.start+4*hour)&&!noted(g)).sort((a,b)=>gap(a,draft)-gap(b,draft))[0]||null;
   const atTable=g=>!!draft&&(draft.id===own(g.sid)||g===seat);
   for(const g of settled)if(atTable(g)){
     const event=finished(draft,g);
     // Settling by itself may complete the table, never overrule a figure the owner entered.
     // Fees this app filled in by itself may follow the club: the usual fee of a table it opened, and groups marked auto.
     const ours=draft.id===own(g.sid);
     // Signed up a second time while the table was open: cancelled for a while, or only a slip at the desk.
     const again=ours&&draft.quick==='timed'&&g.start&&TS.clock(g.start)>draft.start&&g.firsts.some(t=>TS.clock(t)<=draft.start),late=!!event&&long(g,event);
     const agrees=event&&!again&&!late&&draft.cash===''&&draft.chips===''&&cost(event)===g.spend&&(ours?draft.rebuys.length<g.groups:draft.rebuys.length===g.groups-1)&&
       (draft.entry===event.entry||(ours||draft.quick)&&draft.entry===TS.rules[g.stake].fee)&&draft.rebuys.every((x,i)=>x.auto||x.fee===event.rebuys[i].fee);
     if(agrees)out.finish={g,event};else out.check.push({kind:'settle',g,...(again?{again}:{}),...(late?{long:true}:{})})
   }else waiting.push(g);
   for(const g of waiting)for(const e of free)if(same(g,e)){
     const common=shared(g,e);
     if(common>=Math.min(g.end-g.start,to(e)-from(e))/2&&common>0)pairs.push([common,g,e])
   }
   pairs.sort((a,b)=>b[0]-a[0]);
   const join=(g,e)=>{taken.set(g,e);free.delete(e)};
   // A table opened here and settled by hand still gets compared once the result is out.
   for(const g of waiting)if(ids.has(own(g.sid)))taken.set(g,events.find(e=>e.id===own(g.sid)));
   for(const [,g,e] of pairs)if(!taken.has(g)&&free.has(e))join(g,e);
   const near=g=>[...free].filter(e=>same(g,e)&&clubDay(from(e))===day(g)&&TS.pokerDay(e.start)===day(g)).sort((a,b)=>from(a)-from(b));
   // Without times, a day with equally many sessions on both sides still lines up in order.
   for(const g of waiting)if(!taken.has(g)&&!(g.start&&g.end)){
     const group=waiting.filter(x=>!taken.has(x)&&x.stake===g.stake&&day(x)===day(g)),events=near(g);
     if(group.length===events.length&&group.every(x=>!(x.start&&x.end)))group.forEach((x,i)=>join(x,events[i]))
   }
   // The ledger's day starts two hours later, so a record from that gap may carry the same night.
   const around=g=>[...free].filter(e=>same(g,e)&&[clubDay(from(e)),TS.pokerDay(e.start)].includes(day(g))).sort((a,b)=>from(a)-from(b));
   for(const g of waiting){
     const e=taken.get(g);
     if(e){
       const diff=differences(g,e);
       if(diff.length)out.check.push({kind:'match',g,e,diff});
       else{out.mark[g.sid]=e.id;if(e.cashEstimated&&e.cash===g.payout)out.sure.push(e.id)} // No longer an estimate.
       continue
     }
     const close=around(g),clash=[...free].filter(x=>!close.includes(x)&&shared(g,x)>0);
     if(!g.stake||!fees(g)||!whole(g.payout)){if(!out.hidden)out.check.push({kind:'manual',g});continue}
     if(close.length||clash.length||draft&&!seat&&!draft.id.startsWith(prefix)&&g.end&&from(draft)<g.end&&from(draft)>=(g.start||0)){out.check.push({kind:'unsure',g,near:close,clash});continue}
     const ready=entry(g);
     if(ready&&!long(g,ready))out.add.push(ready);else out.check.push({kind:'time',g,...(ready?{long:true}:{})})
   }
   for(const g of all){
     const now=figures(g),e=now&&marks[g.sid]&&seen[g.sid]!==now&&events.find(e=>e.id===marks[g.sid]);
     if(!e)continue;
     const diff=seen[g.sid]?differences(g,e):[];
     if(diff.length)out.check.push({kind:'match',g,e,diff,later:true});else out.seen[g.sid]=now
   }
   // The entry behind the open table is gone from both answers, so it was probably cancelled at the desk.
   const sid=draft?.id?.startsWith(prefix)?draft.id.slice(prefix.length):'',parts=/^P?\d{8}-.+-(\d+)$/.exec(sid);
   const absent=sid=>Array.isArray(mine?.games)&&Array.isArray(rec?.rows)&&!mine.games.some(x=>x?.sid===sid)&&!rec.rows.some(r=>r?.[0]===sid);
   // Cancelled and put away: the notice of that entry is there, the entry is not. Signing up again opens a table again.
   for(const [id,mark] of Object.entries(marks))if(mark==='-'&&known(id)&&draft?.id!==own(id)&&!ids.has(own(id))&&absent(id)){
     const [,tour,no]=/^P?\d{8}-(.+)-(\d+)$/.exec(id);
     if(entriesOf(notesOf(mine)).some(x=>x.name===title({tour:tour+'TLT',no:+no})&&clubDay(x.at)===day({sid:id})))out.drop.push(id)
   }
   if(parts&&marks[sid]==='-'&&absent(sid))
     out.check.push({kind:'gone',g:{sid,stake:draft.stake,tour:draft.stake+'TLT',no:+parts[1],groups:1+draft.rebuys.length}});
   // The newest entry that has not been settled is the table the owner is at.
   const live=open.filter(g=>!g.settled&&!marks[g.sid]&&!ids.has(own(g.sid))&&g.stake&&g.start&&now-g.start<14*hour&&now>=g.start-60000).sort((a,b)=>b.start-a.start)[0];
   if(live&&!draft){
     const begun=Math.max(live.start,begins(live)); // Signed up early: the cards are dealt when the club begins.
     if(![...free].some(e=>same(live,e)&&to(e)>begun)){
       const r=TS.rules[live.stake],start=TS.clock(begun);
       out.live={g:live,draft:{id:own(live.sid),kind:'cash',game:'',stake:live.stake,hph:TS.defaultHph,start,end:TS.shift(start,r.mins),buy:r.buy,entry:r.fee,misc:0,cash:'',chips:'',
         rebuys:live.buyins.slice(1).map(at=>({buy:r.buy,fee:r.fee,auto:true,...(at?{at}:{})})),note:'',hands:[],log:[],quick:'timed'}}
     }
   }else if(draft){
     const g=all.find(g=>!g.settled&&g.stake&&atTable(g));
     if(g&&g.groups>1+draft.rebuys.length){
       const r=TS.rules[g.stake];
       out.live={g,rebuys:g.buyins.slice(1+draft.rebuys.length).map(at=>({buy:r.buy,fee:r.fee,auto:true,...(at?{at}:{})}))}
     }else if(g&&draft.id===own(g.sid)&&draft.quick==='timed'&&g.start&&begins(g)>g.start&&g.firsts.some(t=>TS.clock(t)===draft.start)&&TS.clock(begins(g))>draft.start&&!draft.hands?.some(h=>h.at<begins(g)))
       // It opened with the entry and the club has begun since. A start the owner has changed stays, and no hand was dealt before it.
       out.live={g,begin:TS.clock(begins(g))}
   }
   return out
 }
 // An open table as it would be settled with the association's figures. Everything the owner
 // wrote during the session stays.
 function settledDraft(d,g){
   const paid=fees(g),r=TS.rules[g.stake];
   if(!paid||!whole(g.payout)||!g.end)return null;
   const w={...d,cash:g.payout,chips:g.chips,end:TS.clock(g.end),entry:paid[0],
     rebuys:paid.slice(1).map((fee,i)=>{const {auto,halfAuto,...x}=d.rebuys[i]||(g.buyins?.[i+1]?{at:g.buyins[i+1]}:{});return {...x,buy:r.buy,fee}})};
   if(d.quick==='later'&&g.start)w.start=TS.clock(g.start);
   delete w.cashEstimated;
   return w
 }
 function finished(d,g){
   const w=settledDraft(d,g);
   if(!w)return null;
   const e={...w,note:[w.note,remark(g)].filter(Boolean).join('\n')},mins=(TS.ms(e.end)-TS.ms(e.start))/60000;
   delete e.quick;
   // A lineup noted later counts from the start, as it does when the owner settles.
   if(!d.arrival)e.log=(e.log||[]).map(x=>x?.type==='seat'&&(x.source==='manual'||x.source==null&&x.title==='补记阵容')?{...x,at:TS.ms(e.start)}:x);
   if(!Number.isInteger(mins)||mins<=0||mins>1440)return null;
   Object.assign(e,TS.calc(e),{mins});
   TS.setPace(e);
   return e
 }
 // How much of an answer could not be understood. The site is still changing, so this is said aloud
 // and the rest keeps working.
 function unread(mine,rec){
   const got=new Set(read(mine,rec).map(g=>g.sid)),sids=[...list(rec?.rows).map(r=>r?.[0]),...list(mine?.games).map(g=>g?.sid)];
   return new Set(sids.map((sid,i)=>got.has(sid)?'':typeof sid==='string'?sid:i).filter(x=>x!=='')).size+(mine&&!Array.isArray(mine.games))+(rec&&!Array.isArray(rec.rows))
 }
 // ---- What is on at the club now: the public figures its own page shows to everyone. ----
 const count=n=>Number.isFinite(n)&&n>=0&&n<1e10?Math.floor(n):0,text=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
 // One odd level would put every later time wrong, so then there is no countdown at all.
 const levelsOf=a=>Array.isArray(a)&&a.length<=60&&a.every(l=>l&&Number.isFinite(l.min)&&l.min>0&&l.min<=600)?
   a.map(l=>l.brk?{brk:true,min:l.min}:{sb:count(l.sb),bb:count(l.bb),ante:count(l.ante),min:l.min}):[];
 const terms=p=>({name:text(p.name,40),table:text(p.table,20),prize:count(p.prize),chips:count(p.chips),levels:levelsOf(p.levels),closeM:count(p.closeM),discM:count(p.discM)});
 function clock(s,now){
   if(!s.levels.length||s.running&&!s.anchor)return null; // Running since an unknown time: no figure is better than a wrong one.
   let i=Math.min(s.levels.length-1,s.idx),t=s.into+(s.running?(now-s.anchor)/1000:0),over=false;
   while(t>=s.levels[i].min*60){
     if(i===s.levels.length-1){over=true;break}
     t-=s.levels[i].min*60;i++
   }
   const L=s.levels[i],left=over?0:L.min*60-t,sum=a=>a.reduce((n,l)=>n+l.min*60,0),rest=left+sum(s.levels.slice(i+1));
   const after=s.levels.slice(i+1).find(l=>!l.brk)||null;
   return {i,no:s.levels.slice(0,i+1).filter(l=>!l.brk).length,left,rest,gone:Math.max(0,sum(s.levels)-rest),cut:s.closeM?over?-1:rest-s.closeM*60:null,disc:s.discM?over?-1:rest-s.discM*60:null,
     state:over?'over':!s.running?'paused':L.brk?'break':'on',level:L.brk?after:L,next:L.brk?null:after}
 }
 // When each session on the screens began, by the club's own clock.
 function begun(state){
   const out={};
   for(const s of Object.values(mapOf(state?.clocks))){
     if(!s||!known(s.sid)||!moment(s.startAt))continue;
     // A clock hung up again half way says when that happened, not when the session began.
     const seen=s.running&&moment(s.anchor)?s.anchor:moment(state.now)?state.now:0;
     const played=TS.sum(levelsOf(s.levels).slice(0,count(s.idx)),l=>l.min*60000)+(Number.isFinite(s.into)?s.into*1000:0);
     if(seen&&played>seen-s.startAt+5*60000)continue;
     out[s.sid]=Math.min(out[s.sid]??Infinity,Math.round(s.startAt))
   }
   return out
 }
 // Changes whenever somebody books, cancels or is signed in, so a list is only read again then.
 const revOf=p=>[p.v,p.n,p.w].map(n=>Number.isFinite(n)?n:'').join('/');
 // Who has booked, as every signed-in member may see. Only the name and the state, nothing else is taken over.
 const people=raw=>Array.isArray(raw?.who)?raw.who.filter(x=>x&&text(x.n,40)).slice(0,300).map(x=>({name:text(x.n,40),me:!!x.me,state:x.in?'in':x.w?'wait':'booked'})):null;
 // Members see only how each other's names begin, such as 小○, and some not at all. Nothing tells two of them apart.
 const startOf=name=>{
   const n=text(name,40),key=/^(會員|会员|member)$/i.test(n)?'':n.replace(/[○◯〇●⭕＊*＿_]+.*$/u,'').trim();
   return {id:(key||n).toLowerCase(),key}
 };
 // The same beginnings together, those already in the session first.
 function starts(names){
   const out=new Map();
   for(const x of names||[]){
     if(x.me)continue;
     const {id,key}=startOf(x.name),y=out.get(id)||{key,label:x.name,count:0,in:0};
     y.count++;if(x.state==='in')y.in++;out.set(id,y)
   }
   return [...out.values()].sort((a,b)=>!!b.key-!!a.key||!!b.in-!!a.in)
 }
 function hall(state,mine,now){
   const clocks=state?.clocks&&typeof state.clocks==='object'?Object.entries(state.clocks):null,plans=Array.isArray(state?.plan)?state.plan:null;
   const out={running:[],coming:[],odd:(clocks?0:1)+(plans?0:1)},booked=mine?.bk&&typeof mine.bk==='object'?mine.bk:{};
   const mineOf=(sid,id)=>{
     const g=sid?list(mine?.games).find(x=>x?.sid===sid&&x.n>0):null;
     return g?{groups:count(g.n),seat:text(g.seat,20)}:id&&booked[id]?.in?{groups:0,seat:''}:null
   };
   const byId=new Map();
   for(const p of plans||[]){
     if(!p||typeof p.id!=='string'||!/^[\w-]{1,40}$/.test(p.id)||!text(p.name,40)||p.at&&!moment(p.at)){out.odd++;continue}
     const b=booked[p.id],g={key:p.id,id:p.id,sid:known(p.sid)?p.sid:'',at:p.at||0,...terms(p),fee:count(p.fee),adm:count(p.adm),cap:count(p.cap),n:count(p.n),w:count(p.w),on:!!p.on};
     g.my=mineOf(g.sid,g.id);
     g.plan=g.id;g.rev=revOf(p);
     g.seat=g.my?'in':b?b.w?g.n<g.cap?'free':'wait':'booked':p.shut?'shut':g.cap&&g.n>=g.cap?'full':'open';
     if(b)g.no=count(b.no);
     byId.set(g.id,g)
   }
   const taken=new Set();
   for(const [key,s] of clocks||[]){
     if(!s)continue;
     if(!/^\w{1,12}$/.test(key)||!text(s.name,40)||!Array.isArray(s.levels)){out.odd++;continue}
     const sid=known(s.sid)?s.sid:'',p=sid?[...byId.values()].find(p=>p.sid===sid):null;
     const g={key,sid,...terms(s),fee:p?.fee||0,adm:p?.adm||0,cap:p?.cap||0,plan:p?.id||'',rev:p?.rev||'',n:p?.n||0,w:p?.w||0,my:mineOf(sid,p?.id),idx:count(s.idx),into:Number.isFinite(s.into)?s.into:0,
       running:!!s.running,anchor:moment(s.anchor)?Math.round(s.anchor):0,players:count(s.players),groups:count(s.buyins),gone:count(s.out),msg:text(s.msg,60)};
     g.inn=Math.max(0,g.players-g.gone);
     // On the screen but not started: it belongs to the coming sessions, once.
     if(!s.running&&!s.startAt&&!g.idx&&!g.into){
       if(!p)out.coming.push({...g,at:moment(s.planAt)?s.planAt:0,n:g.players,w:0,seat:g.my?'in':'desk'});
       continue
     }
     if(p)taken.add(p.id);
     out.running.push(g)
   }
   for(const g of byId.values())if(!taken.has(g.id)&&!g.on)out.coming.push(g);
   out.running.sort((a,b)=>!!b.my-!!a.my);
   out.coming.sort((a,b)=>a.at-b.at);
   return out
 }
 // The club's notice board: news and events, and how it splits extra prizes for the leading places.
 const gameKey=s=>text(s,40).normalize('NFKC').toUpperCase().replace(/\s/g,'');
 const suits=(only,name)=>!list(only).length||list(only).some(n=>{
   const a=gameKey(name),b=gameKey(n),rest=a.slice(b.length);
   return !!b&&a.startsWith(b)&&!(/[A-Z]$/.test(b)?/^[A-Z]/:/^\d/).test(rest)
 });
 const pages=state=>list(state?.board?.pages).filter(p=>p&&p.on!==false);
 const webLink=u=>{
   try{const x=new URL(u);return typeof u==='string'&&u.length<=300&&x.protocol==='https:'&&!x.username&&!x.password&&!x.port&&/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x.hostname)?x:null}catch{return null}
 };
 function news(state,names,now){
   const today=TS.clock(now-6*hour).slice(0,10),date=s=>/^20\d\d-\d\d-\d\d$/.test(s||'')?s:'',time=s=>/^\d\d:\d\d$/.test(s||'')?s:'';
   return pages(state).filter(p=>['text','event','qr','img'].includes(p.k)&&(!names||!list(p.only).length||names.some(n=>suits(p.only,n)))).map((p,i)=>{
     const link=p.k==='qr'?webLink(p.url):null;
     return {key:String(i),qr:p.k==='qr',own:link?.hostname==='in52.app',link:link?.href||'',host:link?.hostname||'',pic:/^[\w-]{1,64}$/.test(p.img||'')?p.img:'',image:p.k==='img',
       title:text(p.t,80),body:text(p.x,2000),day:p.k==='event'?date(p.day):'',at:time(p.at),to:time(p.to),every:['day','week'].includes(p.rep)?p.rep:'',until:date(p.until)}
   // The code for the club's own member page is what this tab already is.
   }).filter(x=>(x.qr?x.link&&!x.own:x.image?x.pic:x.title||x.body||x.pic)&&!(x.until&&x.until<today)&&!(x.day&&!x.every&&x.day<today))
 }
 // Tells one notice from another, and from itself before an edit. The text cannot be read back from it.
 function noticeMark(x){
   let a=0xdeadbeef,b=0x41c6ce57;
   for(const c of JSON.stringify([x.title,x.body,x.link,x.pic,x.day,x.at,x.to,x.every])){const n=c.codePointAt(0);a=Math.imul(a^n,2654435761);b=Math.imul(b^n,1597334677)}
   return ((a^b>>>16)>>>0).toString(36)+((b^a>>>13)>>>0).toString(36)
 }
 function prizes(state,g){
   return pages(state).filter(p=>p.k==='prize'&&suits(p.only,g.name)).map(p=>{
     const split=list(p.split).filter(n=>Number.isFinite(n)&&n>0&&n<=100).slice(0,10),pct=Number.isFinite(p.pct)?Math.min(100,Math.max(0,p.pct)):0,pot=Math.floor(g.prize*g.groups*pct/100+count(p.add)+1e-6);
     const raw=split.map(x=>pot*x/100),out=raw.map(x=>Math.floor(x+1e-6));
     // Whatever rounding leaves over goes to the largest fractions, so the places add up.
     let left=Math.floor(raw.reduce((a,b)=>a+b,0)+1e-6)-out.reduce((a,b)=>a+b,0);
     for(const i of raw.map((_,i)=>i).sort((a,b)=>raw[b]-out[b]-raw[a]+out[a]||a-b)){if(left--<=0)break;out[i]++}
     return {title:text(p.t,40),places:out}
   }).filter(p=>p.places.some(n=>n>0))
 }
 // Seconds until the next look. Starts slip and last hands run over, so it looks closely from ten
 // minutes before a booked start until the entry is there, and from shortly before the clock runs
 // out until the result is. Nothing is missed in between: the answers keep the exact times.
 const minute=60000,close=15,playing=30,quiet=60;
 function pace({mine,state=null,draft=null,now,looking=false}){
   const mineOpen=list(mine?.games).filter(g=>g&&!g.res&&moment(g.at??g.t)&&now-(g.at??g.t)<14*hour),h=state?hall(state,mine,now):null;
   const booked=mapOf(mine?.bk);
   if(list(state?.plan).some(p=>p&&booked[p.id]&&!booked[p.id].in&&!mineOpen.some(g=>g.sid===p.sid)&&moment(p.at)&&now>p.at-10*minute&&now<p.at+120*minute))return close;
   if(mineOpen.length){
     const clocks=(h?.running||[]).filter(g=>g.my).map(g=>clock(g,now)).filter(Boolean);
     if(clocks.some(c=>c.state==='over'||c.state!=='paused'&&c.rest<6*60))return close;
     const end=!clocks.length&&draft?.end?TS.ms(draft.end):0;
     if(end&&now>end-6*minute&&now<end+60*minute)return close;
   }
   return mineOpen.length||draft||looking?playing:quiet
 }
 // No answer several times in a row: wait twice as long each time, up to five minutes.
 const backoff=(seconds,misses)=>misses?Math.max(seconds,Math.min(300,seconds*2**Math.min(misses,10))):seconds;
 const notices=mine=>list(mine?.log).filter(l=>l&&moment(l.at)&&text(l.t,80)).slice(0,20).map(l=>({at:l.at,title:text(l.t,80),body:text(l.b,160)}));
 return {backoff,people,startOf,starts,pace,read,plan,fees,guess,remark,entry,differences,corrected,settledDraft,finished,deleted,marksOf,seenOf,figures,own,day,title,unread,hall,clock,begun,news,noticeMark,prizes,notices}
})(typeof module!=='undefined'?require('./core.js'):TS);
if(typeof module!=='undefined')module.exports=Club;

const ClubSync=typeof document==='undefined'?null:(()=>{
 const word=I18n.word,w=(text,...a)=>a.reduce((s,x,i)=>s.replace('{'+i+'}',x),text);
 let status='',data=null,busy=false,waiting=false,asked=0,misses=0,hallMisses=0,news=[];
 const here=()=>typeof native!=='undefined'&&!!native?.clubSync;
 function load(){
   try{const x=JSON.parse(native.clubAnswer()||'null');data=x&&typeof x==='object'?x:null}catch{data=null}
 }
 // Somebody else signed in here: their sessions are theirs, so nothing is compared or recorded.
 const other=()=>!!data?.other;
 const look=()=>data&&!other()&&!storageIssue?Club.plan({mine:data.mine,rec:data.rec,events:db.events,draft:db.draft,marks:Club.marksOf(db),seen:Club.seenOf(db),clocks:Club.begun(live),now:now()}):null;
 // Never move the ledger under an open form, dialog, hand or half-typed note.
 const calm=()=>!storageIssue&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,textarea,select')&&
   (['home','list','stats','players','sessions'].includes(page)||page==='table'&&!!db.draft);
 const label=g=>[Club.day(g).slice(5).replace('-','/'),g.stake?fmt(g.stake):g.tour,w(word('第 {0} 场','第 {0} 場','#{0}','ván {0}'),g.no)].join(' · ');
 const finished=()=>({
   start:word('已按协会报名开始一场','已按協會報名開始一場','Started from the club entry','Đã mở bàn theo đăng ký'),
   begin:word('开始时间已改成协会开打的时间','開始時間已改成協會開打的時間','Start set to when the club began','Giờ bắt đầu đã theo giờ CLB bắt đầu'),
   rebuy:word('已补上协会的重购','已補上協會的重購','Added the club rebuy','Đã thêm lần mua lại'),
   finish:word('已按协会结果结算','已按協會結果結算','Settled with the club result','Đã kết toán theo kết quả'),
   add:word('已补记场次','已補記場次','Added missed sessions','Đã thêm ván còn thiếu')
 });
 let unsafe=false;
 // A full table on the screen is being used, so its result waits until that page is left. A lineup the owner
 // has prepared is theirs to open.
 const inUse=()=>page==='table'&&!!db.draft&&!isQuick(db.draft);
 const due=()=>{
   const p=look();
   if(p?.finish&&inUse()){p.finish=null;waiting=true}
   if(p?.live?.draft&&db.setup)p.live=null;
   return p
 };
 // The ledger may move on while its copy waits, for example with a note. Then the newer one is copied.
 async function point(){
   for(let i=0;i<3;i++){
     const was=loadedBook;
     await Vault.capture('c');
     unsafe=!Vault.safe();
     if(!unsafe||was===loadedBook)break
   }
   return !unsafe
 }
 // Everything that only adds: a new table, its extra groups, its result, and sessions nobody recorded.
 async function settle(){
   if(!calm()){waiting=true;return refresh()}
   waiting=false;
   const busyWith=p=>p&&(p.add.length||p.live||p.finish),idle=p=>!p||!busyWith(p)&&!p.drop.length&&!Object.keys(p.mark).length&&!Object.keys(p.seen).length;
   let p=due();
   if(idle(p))return refresh();
   const table=page==='table',done=[];
   try{
     flushLiveNote();
     // No restore point, no writing. It tries again by itself.
     if(!await point()){waiting=true;return refresh()}
     if(!calm()){waiting=true;return refresh()}
     // Another answer may have been applied while the restore point was written.
     p=due();
     if(idle(p))return refresh();
     change(()=>{
       // One evening can hold several steps: settle the open table, then start the next one.
       for(let i=0;i<12;i++){
         p=due();
         if(idle(p))break;
         db.club={...Club.marksOf(db),...p.mark};
         for(const sid of p.drop)delete db.club[sid];
         for(const e of db.events)if(p.sure.includes(e.id))delete e.cashEstimated;
         if(Object.keys(p.seen).length)db.clubSeen={...Club.seenOf(db),...p.seen};
         for(const e of p.add){db.events.push(e);db.club[e.id.slice(5)]=e.id;done.push(['add',e])}
         if(p.finish){db.events.push(p.finish.event);db.draft=null;db.club[p.finish.g.sid]=p.finish.event.id;done.push(['finish',p.finish.event])}
         else if(p.live?.draft){db.draft=p.live.draft;db.club[p.live.g.sid]='-';done.push(['start',db.draft])}
         else if(p.live?.rebuys){
           db.draft.rebuys.push(...p.live.rebuys);
           // The full table keeps a line for every group, and taking back the last line takes back the last group.
           if(!isQuick(db.draft))for(const r of p.live.rebuys)db.draft.log.push({type:'buy',at:Math.max(r.at||Date.now(),TS.ms(db.draft.start)),title:'重购 · 行政费 '+r.fee});
           done.push(['rebuy',db.draft])
         }else if(p.live?.begin){
           const d=db.draft,mins=TS.rules[d.stake].mins;
           if(d.end===TS.shift(d.start,mins))d.end=TS.shift(p.live.begin,mins);
           d.start=p.live.begin;done.push(['begin',d])
         }
       }
     })
   }catch(e){toast(T(e.message));return refresh()}
   if(!done.length)return refresh();
   news=[...done,...news].slice(0,12);
   const top=root.scrollTop;
   if(table&&!db.draft)go('home');else{render();root.scrollTo(0,top)}
   const names=finished();
   toast([...new Set(done.map(([k])=>k))].map(k=>names[k]+(k==='add'?' '+done.filter(x=>x[0]==='add').length:'')).join(' · '))
 }
 function poll(force=false){
   if(!here()||busy||storageIssue||!force&&Date.now()-asked<12000)return;
   if(!native.clubReady()){if(data&&status!=='none'){status='none';refresh()}return}
   asked=Date.now();busy=true;native.clubSync();
   setTimeout(()=>{busy=false},30000)
 }
 const checks=()=>here()?look()?.check||[]:[];
 const signedOut=()=>here()&&!!data&&status==='none';
 function card(){
   if(!here())return '';
   const n=checks().length,names=finished(),seats=db.setup&&!db.draft&&look()?.live?.draft?look().live.g:null;
   const line=(text,buttons)=>`<div class="vaultCard clubCard"><small>${text}</small><div class="row">${buttons}</div></div>`;
   return (other()&&!signedOut()?line(stranger(),btn(word('改记这个账号','改記這個帳號','Record this account','Ghi tài khoản này'),'club:own','outline smallbtn')+btn(word('登出','登出','Sign out','Đăng xuất'),'club:forget','sub small')):'')+
     (seats?line(w(word('协会已报名 {0}。你排好的座位还没开桌。','協會已報名 {0}。你排好的座位還沒開桌。','You are entered: {0}. Your lineup is not open yet.','Đã đăng ký {0}. Sơ đồ chỗ ngồi của bạn chưa mở bàn.'),esc(label(seats))),btn(word('用排好的座位','用排好的座位','Use my lineup','Dùng sơ đồ này'),'club:table','outline smallbtn accent')+btn(word('直接开始','直接開始','Just start','Bắt đầu ngay'),'club:begin','sub small')):'')+
     (unsafe?line(word('没能先留恢复点，自动记录先停下，账本没有改动。','沒能先留恢復點，自動記錄先停下，帳本沒有改動。','No restore point could be kept, so automatic records are paused. The ledger is unchanged.','Không tạo được điểm khôi phục nên tạm dừng tự ghi. Sổ không đổi.'),btn(word('再试一次','再試一次','Try again','Thử lại'),'club:retry','outline smallbtn accent')):'')+(signedOut()?line(word('协会登录已失效，暂停自动记录。','協會登入已失效，暫停自動記錄。','Club sign-in expired. Automatic records are paused.','Đăng nhập CLB đã hết hạn. Tạm dừng tự ghi.'),btn(word('重新登录','重新登入','Sign in','Đăng nhập'),'club:open','outline smallbtn accent')):'')+
     (n?line(w(word('协会记录有 {0} 场要你确认','協會記錄有 {0} 場要你確認','{0} club sessions need your answer','{0} ván cần bạn xác nhận'),n),btn(word('核对','核對','Review','Kiểm tra'),'club:review','outline smallbtn accent')):'')+
     (news.length?line(news.slice(0,3).map(([k,e])=>`${names[k]} · ${e.start.slice(5,16).replace('-','/').replace('T',' ')} · ${fmt(e.stake)}${k==='add'||k==='finish'?' · '+amt(e.net):''}`).join('<br>')+(news.length>3?'<br>…':''),btn(word('知道了','知道了','OK','OK'),'club:seen','sub small')):'')
 }
 function refresh(){
   for(const node of document.querySelectorAll('.clubPanel'))node.innerHTML=rows();
   if(page==='sessions')return drawHall();
   const main=document.querySelector('.shell.home main');
   if(!main)return;
   for(const old of main.querySelectorAll(':scope>.clubCard'))old.remove();
   const live=main.querySelector(':scope>.liveBanner');
   if(live)live.insertAdjacentHTML('afterend',card());else main.insertAdjacentHTML('afterbegin',card())
 }
 const stranger=()=>word('现在登录的是另一个协会账号，自动记录先暂停，账本没有改动。','現在登入的是另一個協會帳號，自動記錄先暫停，帳本沒有改動。','Another member is signed in, so automatic records are paused. The ledger is unchanged.','Đang đăng nhập tài khoản CLB khác nên tạm dừng tự ghi. Sổ không thay đổi.');
 function stateText(){
   const on=data&&!signedOut();
   return status==='wait'?word('等柜台核对。','等櫃檯核對。','Waiting for the desk.','Đang chờ quầy xác nhận.'):
     signedOut()?word('登录已失效，请重新登录。','登入已失效，請重新登入。','Signed out. Sign in again.','Đã hết phiên. Hãy đăng nhập lại.'):
     on&&other()?stranger():
     on?w(word('自动记录已开启 · 上次读取 {0}','自動記錄已開啟 · 上次讀取 {0}','Automatic · last read {0}','Tự ghi đang bật · đọc lúc {0}'),TS.clock(data.at).slice(5).replace('-','/').replace('T',' ')):
     word('登录一次，之后报名自动开场，结算自动记入。','登入一次，之後報名自動開場，結算自動記入。','Sign in once. Entries then start a table and results are recorded by themselves.','Đăng nhập một lần. Sau đó tự mở bàn và tự ghi kết quả.');
 }
 function rows(){
   const on=data&&!signedOut(),hidden=look()?.hidden;
   return `<small>${stateText()}</small>${status==='offline'?`<small class="gold">${word('刚才没有连上，稍后会再试。','剛才沒有連上，稍後會再試。','Could not connect. It will try again.','Chưa kết nối được. Sẽ thử lại.')}</small>`:''}
     ${hidden?`<small class="gold">${word('协会没有开放金额，无法自动记入。','協會沒有開放金額，無法自動記入。','The club does not show amounts, so nothing can be recorded.','CLB không hiện số tiền nên không thể tự ghi.')}</small>`:''}
     <div class="two">${btn(on||status==='wait'?word('打开协会页面','開啟協會頁面','Open the club page','Mở trang CLB'):word('登录协会','登入協會','Sign in to the club','Đăng nhập CLB'),'club:open',on?'outline':'primary')}${on?btn(word('停用','停用','Turn off','Tắt'),'club:forget','outline'):''}</div>
     <small>${word('只读取协会记录，不上传账本。你填过的内容有差异时只提示，不会自动改，也不会删除任何记录。','只讀取協會記錄，不上傳帳本。你填過的內容有差異時只提示，不會自動改，也不會刪除任何記錄。','It only reads the club records and never uploads the ledger. What you entered is never changed or deleted by itself.','Chỉ đọc dữ liệu CLB, không tải sổ lên. Không tự sửa hay xóa những gì bạn đã nhập.')}</small>${tabRow()}`
 }
 const panel=()=>here()?`<h3>${word('协会 · TS 淡水','協會 · TS 淡水','Club · TS Tamsui','CLB · TS Tamsui')}</h3><div class="box stack clubPanel">${rows()}</div>`:'';
 const names=()=>({cash:T('实领金额'),chips:T('结算码量'),groups:word('买入组数','買入組數','Groups','Số nhóm'),cost:word('本金和行政费','本金和行政費','Buy-ins and fees','Tiền vào và phí')});
 const shown=diff=>diffPreview(diff.map(([k,a,b])=>[names()[k],a===''?T('空'):fmt(a),fmt(b)]));
 const overlong=()=>word('从报名到结算的时间比平常长很多，请核对开始和结束。','從報名到結算的時間比平常長很多，請核對開始和結束。','Entry and result are much further apart than usual. Check the start and end.','Từ lúc đăng ký đến lúc kết toán dài hơn bình thường nhiều. Hãy kiểm tra giờ.');
 const times=e=>`${e.start.slice(11)}–${e.end.slice(11)} · ${T('实领金额')} ${fmt(e.cash)}`;
 function item(c){
   const {g,kind}=c,facts=[g.start&&g.end?TS.clock(g.start).slice(11)+'–'+TS.clock(g.end).slice(11):'',g.players?g.players+' '+T('人'):'',Number.isFinite(g.payout)?T('实领金额')+' '+fmt(g.payout):''].filter(Boolean).join(' · ');
   const skip=btn(word('不记这场','不記這場','Leave out','Bỏ qua'),'club:skip:'+g.sid,'sub small');
   const why=({
     match:c.later?word('协会后来更正了这一场：','協會後來更正了這一場：','The club corrected this session later:','CLB đã sửa ván này sau đó:'):word('协会的数字和你的记录不同：','協會的數字和你的記錄不同：','The club has different figures:','Số liệu CLB khác với sổ:'),
     gone:word('协会那边已经没有这一场的报名，可能取消了。牌局还开着，要不要留由你决定。','協會那邊已經沒有這一場的報名，可能取消了。牌局還開著，要不要留由你決定。','The club no longer has this entry, so it may have been cancelled. The table is still open. Keep it or not, as you decide.','CLB không còn đăng ký này, có thể đã hủy. Bàn vẫn đang mở, bạn quyết định giữ hay không.'),
     settle:c.again?word('这一场中途重新报名过，请核对开始时间。','這一場中途重新報名過，請核對開始時間。','You were signed up again for this session. Check the start.','Ván này đã đăng ký lại giữa chừng. Hãy kiểm tra giờ bắt đầu.'):c.long?overlong():word('这一场已结算，但和进行中的牌局对不上，请确认。','這一場已結算，但和進行中的牌局對不上，請確認。','This session is settled but does not fit the open table.','Ván này đã kết toán nhưng không khớp bàn đang mở.'),
     unsure:kind==='unsure'&&!c.near.length&&!c.clash.length?word('可能就是现在开着的这一桌。先结算那一桌，这里会再比对。','可能就是現在開著的這一桌。先結算那一桌，這裡會再比對。','This may be the open table. Settle it first and it is compared again.','Có thể là bàn đang mở. Hãy kết toán bàn đó trước rồi so lại.'):word('可能和你的某一笔是同一场：','可能和你的某一筆是同一場：','This may be one of your records:','Có thể trùng với một mục của bạn:'),
     time:c.long?overlong():word('协会没有留下时间，请补上开始和结束。','協會沒有留下時間，請補上開始和結束。','The club kept no times. Fill in the start and end.','CLB không lưu giờ. Hãy điền giờ bắt đầu và kết thúc.'),
     manual:word('级别或费用无法自动判断，请自己记这一场。','級別或費用無法自動判斷，請自己記這一場。','The stake or fee is unclear. Record this one yourself.','Không xác định được mức hoặc phí. Hãy tự ghi ván này.')+(g.stake?'':word('点下面的按钮后不再提示。','點下面的按鈕後不再提示。',' The button below stops this reminder.',' Nút bên dưới sẽ tắt lời nhắc này.'))
   })[kind];
   const buttons=({
     match:()=>`${shown(c.diff)}<div class="two">${btn(word('保留我的','保留我的','Keep mine','Giữ của tôi'),'club:keep:'+g.sid,'outline')}${btn(word('用协会的','用協會的','Use the club’s','Dùng của CLB'),'club:use:'+g.sid,'primary')}</div>`,
     settle:()=>btn(word('填入协会数字并核对','填入協會數字並核對','Fill in and review','Điền số liệu và kiểm tra'),'club:form:'+g.sid,'primary'),
     unsure:()=>[...c.near,...c.clash].map(e=>c.near.includes(e)?btn(w(word('就是这场：{0}','就是這場：{0}','This one: {0}','Là ván này: {0}'),esc(times(e))),`club:pick:${g.sid}:${e.id}`,'outline full'):`<small>${esc(nameOf(e))} · ${esc(times(e))}</small>`).join('')+
       (Club.entry(g)?btn(word('不是，另建一场','不是，另建一場','No, add it','Không, thêm mới'),'club:new:'+g.sid,'outline full'):btn(word('不是，补时间另建','不是，補時間另建','No, add it with times','Không, thêm kèm giờ'),'club:time:'+g.sid,'outline full'))+skip,
     time:()=>btn(word('补时间','補時間','Add times','Điền giờ'),'club:time:'+g.sid,'primary')+skip,
     gone:()=>btn(word('去看牌局','去看牌局','Open the table','Xem bàn'),'club:table','primary'),
     manual:()=>g.stake?btn(word('记这一场','記這一場','Record it','Ghi ván này'),'club:time:'+g.sid,'primary')+skip:btn(word('知道了，不再提示','知道了，不再提示','OK, do not ask again','Đã hiểu, không nhắc nữa'),'club:skip:'+g.sid,'outline')
   })[kind]();
   return `<div class="box stack clubItem" data-sid="${g.sid}"><div><b>${esc(label(g))}</b><br><small>${esc(facts)}</small></div><small>${why}</small>${buttons}</div>`
 }
 // Someone who starts with this app late has a long history at the club without times.
 const old=()=>checks().filter(c=>['time','manual'].includes(c.kind)&&Club.day(c.g)<TS.addDays(TS.clock(Date.now()).slice(0,10),-7));
 function review(){
   const all=checks(),same=all.filter(c=>c.kind==='match');
   if(!all.length){if(modal.open)closeSheet();return refresh()}
   sheet(word('核对协会记录','核對協會記錄','Club records','Kiểm tra dữ liệu CLB'),(same.length>1?btn(w(word('{0} 场都用协会的数字','{0} 場都用協會的數字','Use the club’s figures for all {0}','Dùng số liệu CLB cho cả {0} ván'),same.length),'club:all','primary full'):'')+
     (old().length>2?btn(w(word('{0} 场一周前的旧记录都不记','{0} 場一週前的舊記錄都不記','Leave out {0} sessions older than a week','Bỏ qua {0} ván cũ hơn một tuần'),old().length),'club:old','outline full'):'')+all.map(item).join(''))
 }
 async function write(fn){
   if(!await point()){closeSheet();return refresh()}
   change(()=>{db.club={...Club.marksOf(db)};db.clubSeen={...Club.seenOf(db)};fn()});
   const top=root.scrollTop;render();root.scrollTo(0,top);review()
 }
 const link=(g,id)=>{db.club[g.sid]=id;const f=Club.figures(g);if(f)db.clubSeen[g.sid]=f};
 const correct=c=>{db.events=db.events.map(e=>e.id===c.e.id?Club.corrected(e,c.g):e);link(c.g,c.e.id)};
 async function handle(k,sid,id){
   if(k==='open')return native.clubOpen(word('返回牌账','返回牌帳','Back to the ledger','Về sổ'));
   if(k==='tab'){
     change(()=>{if(sid==='off')db.sessionsTab=false;else delete db.sessionsTab});
     if(page==='sessions'&&!tab())page='home';
     const top=modal.scrollTop;
     render();act('settings');modal.scrollTop=top;return
   }
   if(k==='review')return review();
   if(k==='hall')return openHall('h'+sid);
   if(k==='mine')return openHall('m'+sid);
   if(k==='more'){allPlayed=true;return drawHall()}
   if(k==='again')return askHall(true);
   if(k==='retry')return settle();
   if(k==='table'){modal.close();return go('table')}
   if(k==='span'){span=sid;return drawHall()}
   if(k==='link'){const x=boardNews().find(x=>x.link&&x.key===sid);return x&&native.clubLink?.(x.link)}
   if(k==='book'||k==='unbook')return press(k==='book',sid);
   if(k==='seen'){news=[];return refresh()}
   if(k==='forget'){
     if(await ask(word('停用协会自动记录？','停用協會自動記錄？','Turn off club records?','Tắt tự ghi từ CLB?'),word('牌账会登出协会，已有的记录都保留。再次使用要重新登录。','牌帳會登出協會，已有的記錄都保留。再次使用要重新登入。','The ledger signs out of the club. All records stay. You need to sign in again to use it.','Sổ sẽ đăng xuất khỏi CLB. Mọi bản ghi vẫn giữ. Muốn dùng lại phải đăng nhập.'),word('停用','停用','Turn off','Tắt')))native.clubForget();
     return
   }
   if(k==='own'){
     if(await ask(word('改记这个账号？','改記這個帳號？','Record this account?','Ghi tài khoản này?'),word('之后会自动记入现在登录的协会账号，它以前的场次也会补进来。已有的记录都保留。','之後會自動記入現在登入的協會帳號，它以前的場次也會補進來。已有的記錄都保留。','From now on the sessions of the member signed in now are recorded, including earlier ones. All records stay.','Từ nay sẽ tự ghi tài khoản CLB đang đăng nhập, gồm cả các ván trước đó. Mọi bản ghi vẫn giữ.'),word('改记这个账号','改記這個帳號','Record this account','Ghi tài khoản này'))){busy=true;native.clubOwn();setTimeout(()=>{busy=false},30000)}
     return
   }
   if(k==='begin'){
     const live=look()?.live;
     return live?.draft?write(()=>{db.draft=live.draft;db.club[live.g.sid]='-'}):refresh()
   }
   if(k==='old'){
     const n=old().length;
     if(n&&await ask(w(word('{0} 场旧记录都不记？','{0} 場舊記錄都不記？','Leave out {0} old sessions?','Bỏ qua {0} ván cũ?'),n),word('这些是一周前、协会没有留下时间或费用看不懂的场次。账本已有的记录不受影响。','這些是一週前、協會沒有留下時間或費用看不懂的場次。帳本已有的記錄不受影響。','They are older than a week and lack times or a clear fee. Records in the ledger are not affected.','Các ván này cũ hơn một tuần, thiếu giờ hoặc phí không rõ. Bản ghi trong sổ không bị ảnh hưởng.'),word('都不记','都不記','Leave out','Bỏ qua')))return write(()=>{for(const c of old())db.club[c.g.sid]='x'});
     return review()
   }
   if(k==='all')return write(()=>{for(const c of checks().filter(c=>c.kind==='match'))correct(c)});
   const c=checks().find(c=>c.g.sid===sid);
   if(!c)return review();
   const {g}=c;
   if(k==='use')return write(()=>correct(c));
   if(k==='keep')return write(()=>link(g,c.e.id));
   if(k==='skip')return write(()=>{db.club[sid]='x'});
   if(k==='new')return write(()=>{const e=Club.entry(g);db.events.push(e);link(g,e.id)});
   if(k==='pick'){
     const e=c.near.find(e=>e.id===id),diff=e&&Club.differences(g,e);
     if(!e)return review();
     if(!diff.length)return write(()=>link(g,id));
     const choice=await decisionDialog(label(g),word('协会的数字和这笔不同。','協會的數字和這筆不同。','The club has different figures for this record.','Số liệu CLB khác với mục này.'),
       `<div class="choiceStack"><button type="button" class="primary full" data-choice="use">${word('用协会的','用協會的','Use the club’s','Dùng của CLB')}</button><button type="button" class="outline full" data-choice="keep">${word('保留我的','保留我的','Keep mine','Giữ của tôi')}</button><button type="button" class="outline full" data-choice="" id="decline">${T('取消')}</button></div>`,'',shown(diff));
     if(choice==='use')return write(()=>correct({g,e}));
     if(choice==='keep')return write(()=>link(g,id));
     return
   }
   // Whatever is saved from these forms is this session, also after the owner changed the figures, time or venue.
   const bind=()=>{sessionOrigin.club={sid,figures:Club.figures(g)}};
   if(k==='form'){
     const d=Club.settledDraft(db.draft,g),later=db.draft?.quick==='later';
     modal.close();
     if(!d)await act('settle');else begin(d,'live');
     if(!d){
       // Without a clear fee or end, the owner's own stay and only the result is filled in.
       if(Number.isSafeInteger(g.payout))working.cash=g.payout;
       if(Number.isSafeInteger(g.chips))working.chips=g.chips;
       if(later&&g.start)working.start=TS.clock(g.start);
       if(g.end&&g.end>TS.ms(working.start))working.end=TS.clock(g.end);
       sessionOrigin.autoZero=false;render()
     }
     return bind()
   }
   if(k==='time'){
     // Start and end are the same when unknown, so the form cannot be saved before both are filled in.
     const blank=Club.day(g)+'T20:00',paid=Club.guess(g),r=TS.rules[g.stake],both=g.start&&g.end;
     modal.close();
     // The club's sessions are always this club's, whichever venue is chosen at the moment.
     begin({kind:'cash',game:'',hph:TS.defaultHph,misc:0,hands:[],log:[],...(Club.entry(g,{start:TS.ms(blank),end:TS.ms(blank)+60000})||{}),id:Club.own(sid),stake:g.stake,buy:r.buy,entry:paid[0],
       rebuys:paid.slice(1).map((fee,i)=>({buy:r.buy,fee,...(g.buyins?.[i+1]?{at:g.buyins[i+1]}:{})})),cash:Number.isSafeInteger(g.payout)?g.payout:'',chips:g.chips??'',note:Club.remark(g),
       start:both?TS.clock(g.start):blank,end:both?TS.clock(g.end):blank},'new');
     bind()
   }
 }
 function start(){
   if(!here()||storageIssue)return;
   load();
   window.clubSynced=s=>{busy=false;status=s;misses=s==='offline'?misses+1:0;load();if(s==='none')lists.clear();if(checking?.asked)checked(s);if(s==='on')settle();else refresh()}; // After switching it off nothing is kept, so only a lost sign-in is announced.
   window.clubClosed=()=>poll(true);
   window.clubResume=()=>{load();settle();poll();if(page==='sessions')askHall(true)};
   window.clubHall=gotHall;window.clubBooked=gotSeat;window.clubPicture=gotPicture;window.clubNames=gotWho;
   setInterval(tick,1000);
   if(native.clubReady())settle();
   poll(true);
   setInterval(()=>{
     if(document.hidden)return;
     if(waiting)settle();
     if(page==='sessions')askHall();
   },15000);
   setInterval(()=>{
     if(document.hidden||!native.clubReady())return;
     const mine=data?.mine,open=mine?.games?.some?.(g=>g&&!g.res)||Object.keys(mine?.bk||{}).length;
     // Away from the tab, the club's clock is still needed to know when something is about to happen.
     if(open&&Date.now()-hallAsked>240000)askHall();
     if(Date.now()-asked>=1000*Club.backoff(Club.pace({mine,state:live,draft:db.draft,now:now(),looking:page==='sessions'}),misses))poll()
   },5000)
 }
 // ---- The Android tab: what is on at the club, whether or not the owner plays. ----
 const name=()=>word('场次','場次','Sessions','Ván');
 let live=null,gap=0,hallAt=0,hallAsked=0,hallBusy=false,hallLost=false,hallKey='',booking='',checking=null,seatTimer=0,told='',toldAt='',armed=null;
 const now=()=>Date.now()+gap,hall=()=>live&&Club.hall(live,signedOut()?null:data?.mine,now());
 const clockText=s=>{s=Math.max(0,Math.ceil(s));const h=Math.floor(s/3600),p=n=>String(n).padStart(2,'0');return (h?h+':'+p(Math.floor(s%3600/60)):p(Math.floor(s/60)))+':'+p(s%60)};
 const wall=t=>TS.clock(t).slice(11),stakes=l=>l.sb===l.bb?fmt(l.bb):fmt(l.sb)+'/'+fmt(l.bb),blinds=l=>!l?'—':stakes(l)+(l.ante?` (${fmt(l.ante)})`:'');
 const passed=s=>{const m=Math.floor(s/60),h=Math.floor(m/60);return !h?w(word('{0} 分','{0} 分','{0} min','{0} phút'),m):w(m%60?word('{0} 小时 {1} 分','{0} 小時 {1} 分','{0} h {1} min','{0} giờ {1} phút'):word('{0} 小时','{0} 小時','{0} h','{0} giờ'),h,m%60)};
 const table=g=>!g.table?'':/^\d+(\s*[、,，.\s\-~～]\s*\d+)*$/.test(g.table)?w(word('{0} 桌','{0} 桌','Table {0}','Bàn {0}'),g.table):g.table;
 // The club's day turns at 06:00, so a start after midnight still belongs to tonight.
 function when(at){
   if(!at)return word('待定','待定','Soon','Sắp mở');
   const d=t=>TS.clock(t-6*3600000).slice(0,10),on=d(at);
   return (on<=d(now())?'':on===d(now()+86400000)?word('明天','明天','Tomorrow','Ngày mai')+' ':on.slice(5).replace('-','/')+' ')+wall(at)
 }
 const states=()=>({on:word('进行中','進行中','Running','Đang đấu'),paused:word('暂停','暫停','Paused','Tạm dừng'),break:word('休息中','休息中','Break','Đang nghỉ'),over:word('时间到','時間到','Time is up','Hết giờ')});
 const mark=(text='')=>`<span class="hallMe"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.3l-5.9 3.2 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>${text}</span>`;
 const mineText=m=>[word('我参加','我參加','I’m in','Tôi tham gia'),m.groups?w(word('{0} 组','{0} 組','{0} groups','{0} nhóm'),m.groups):''].filter(Boolean).join(' · ');
 const seats=()=>({in:['me',word('已报名','已報名','Entered','Đã đăng ký')],booked:['me',word('已预约','已預約','Booked','Đã đặt')],free:['me',word('有空位了','有空位了','Seat free','Có chỗ trống')],wait:['wait',word('候补中','候補中','Waiting list','Đang chờ')],
   shut:['',word('不收预约','不收預約','Bookings closed','Ngừng nhận đặt')],full:['wait',word('满了','滿了','Full','Đã đầy')],open:['open',word('可预约','可預約','Open','Còn chỗ')],desk:['',word('柜台报名','櫃檯報名','At the desk','Đăng ký tại quầy')]});
 const seatText=g=>seats()[g.seat][1]+(g.no&&['booked','wait'].includes(g.seat)?' · '+w(word('第 {0} 位','第 {0} 位','#{0}','số {0}'),g.no):'');
 const ticking=(g,k)=>`<span data-hall="${esc(g.key)}:${k}">${ticks(g)[k]}</span>`;
 // Every moving figure of one session, worked out from the same clock the club's own screens use.
 function ticks(g){
   const c=Club.clock(g,now()),cut=c?.cut;
   return {left:c?clockText(c.left):'—',gone:c?passed(c.gone):'—',rest:c?clockText(c.rest)+(c.state==='over'||c.state==='paused'?'':` (${wall(now()+c.rest*1000)})`):'—',
     disc:c?.disc==null?'—':c.disc<=0?word('已开始','已開始','Started','Đã bắt đầu'):clockText(c.disc)+(c.state==='paused'?'':` (${wall(now()+c.disc*1000)})`),
     cut:cut==null?'—':cut<=0?word('已截止','已截止','Closed','Đã đóng'):clockText(cut)+(c.state==='paused'?'':` (${wall(now()+cut*1000)})`),step:c?c.i+c.state:''}
 }
 const shownSteps=new Map();
 // First level green, the last one red, anything between gold. During a break it is the level that follows.
 function levelTag(g,c){
   const no=c.state==='break'?c.no+1:c.no,last=g.levels.filter(l=>!l.brk).length;
   return `<div class="hallLevel"><span class="${no>=last?'last':no===1?'first':''}">LVL ${no}</span><b>${stakes(c.level)}</b></div>`
 }
 function runningRow(g){
   const c=Club.clock(g,now()),under=whoUnder(g,!!g.my);shownSteps.set(g.key,ticks(g).step);
   return btn(`<div class="grow"><div class="hallName"><b>${esc(g.name)}</b>${table(g)?`<small>${esc(table(g))}</small>`:''}${g.my?mark(mineText(g.my)):''}</div>
     ${c?.level?levelTag(g,c):''}<small>${w(word('场上 {0} 人','場上 {0} 人','{0} playing','{0} người'),`<b>${g.inn}</b>`)} · ${w(word('共 {0} 组','共 {0} 組','{0} groups','{0} nhóm'),`<b>${g.groups}</b>`)}</small>${g.msg?`<small class="gold">${esc(g.msg)}</small>`:''}</div>
     <div class="right"><small>${!c?'':c.state==='on'?word('已进行','已進行','Running for','Đã đấu'):states()[c.state]}</small><b>${ticking(g,'gone')}</b></div>`,'club:hall:'+g.key,'line hallRow'+(g.my?' mine':'')+(under?' joined':''))+under
 }
 // The button on the right books or takes it back. The rest of the row opens the session.
 const act2=g=>({open:[true,word('可预约','可預約','Book','Đặt chỗ'),word('确认预约','確認預約','Confirm','Xác nhận')],full:[true,word('排候补','排候補','Join queue','Xếp chờ'),word('确认候补','確認候補','Confirm','Xác nhận')],free:[true,word('有空位了','有空位了','Seat free','Có chỗ'),word('确认补位','確認補位','Take it','Nhận chỗ')],
   booked:[false,seatText(g),word('确认取消','確認取消','Cancel it','Xác nhận hủy')],wait:[false,seatText(g),word('确认不排','確認不排','Leave queue','Rời hàng chờ')]})[g.seat];
 const armedOn=(g,on)=>!!armed&&armed.id===g.id&&armed.on===on&&armed.seat===g.seat;
 const sending=g=>!!booking&&booking.slice(1)===g.id;
 // The booking lists live on the screen only. They are never written to the ledger, a backup or the phone.
 const lists=new Map();
 function askWho(g){
   if(!g.plan||!native.clubWho||!data||signedOut())return;
   const x=lists.get(g.plan);
   if(x&&x.rev===g.rev&&(!x.failed||Date.now()-x.at<60000))return;
   lists.set(g.plan,{names:x?.names||null,rev:g.rev,at:Date.now(),failed:false});
   native.clubWho(g.plan)
 }
 function gotWho(id,raw){
   const x=lists.get(id);
   if(!x||signedOut())return;
   let names=null;
   try{names=Club.people(JSON.parse(raw||'null'))}catch{}
   if(names)x.names=names;else x.failed=true;
   drawHall();ClubTable.draw()
 }
 const nameList=names=>`<ol class="hallNames">${names.map(x=>`<li class="${x.me?'me':x.state==='wait'?'wait':''}"><b>${esc(x.name)}</b>${x.me?`<small>${word('你','你','You','Bạn')}</small>`:''}${x.state==='in'?`<small>${word('已报名','已報名','Entered','Đã đăng ký')}</small>`:x.state==='wait'?`<small>${word('候补','候補','Waiting','Chờ')}</small>`:''}</li>`).join('')}</ol>`;
 const whoTitle=()=>word('预约名单','預約名單','Booked','Đã đặt chỗ');
 // Five in a row, so ten people take two lines. Long names are cut here and complete in the details.
 const stateWord=x=>x.state==='in'?word('已报名','已報名','Entered','Đã đăng ký'):x.state==='wait'?word('候补','候補','Waiting','Chờ'):word('已预约','已預約','Booked','Đã đặt');
 const nameGrid=names=>`<ol class="hallGrid">${names.map(x=>`<li class="${[x.me?'me':'',x.state].filter(Boolean).join(' ')}" aria-label="${esc(x.name)} · ${stateWord(x)}">${esc(x.name)}</li>`).join('')}</ol>`;
 const howMany=names=>{
   const n=k=>names.filter(x=>x.state===k).length;
   return [`${names.length} ${T('人')}`,n('in')?`<i class="in">${word('已报名','已報名','Entered','Đã đăng ký')} ${n('in')}</i>`:'',n('wait')?`<i class="wait">${word('候补','候補','Waiting','Chờ')} ${n('wait')}</i>`:''].filter(Boolean).join(' · ')
 };
 // Under each session, always in full.
 function whoUnder(g,mine){
   if(!native.clubWho||!data||signedOut()||!g.plan||!(g.n+g.w))return '';
   const x=lists.get(g.plan),names=x?.names;
   return `<div class="hallWho${mine?' mine':''}"><p><span>${whoTitle()} ${names?howMany(names):`${g.n+g.w} ${T('人')}`}</span>${names?'':`<span>${x?.failed?word('读不到，稍后再试','讀不到，稍後再試','Not available now','Chưa đọc được'):word('读取中…','讀取中…','Loading…','Đang tải…')}</span>`}</p>${names?nameGrid(names):''}</div>`
 }
 // The names of the session this table belongs to. Without one there is nothing to offer.
 function tonight(d){
   if(!tab()||!native.clubWho||!data||signedOut()||other())return null;
   if(!live||Date.now()-hallAt>120000)askHall();
   const h=live?hall():null,all=h?[...h.running,...h.coming].filter(g=>g.plan&&g.n+g.w):[],sid=all.find(g=>g.sid&&Club.own(g.sid)===d.id);
   const g=sid||all.find(g=>g.my&&(d.kind??'cash')==='cash'&&!d.venueId&&g.name.startsWith(d.stake+'TLT'));
   if(!g)return null;
   askWho(g);
   return Club.starts(lists.get(g.plan)?.names)
 }
 // In the details of a session, always in full.
 function whoBody(g){
   if(!native.clubWho||!g.plan)return '';
   if(!data||signedOut())return `<h3>${whoTitle()}</h3><small>${word('登录协会后看得到有谁预约。','登入協會後看得到有誰預約。','Sign in to the club to see who has booked.','Đăng nhập CLB để xem ai đã đặt chỗ.')}</small>`;
   setTimeout(()=>askWho(g));
   const x=lists.get(g.plan),names=x?.names;
   return `<h3>${whoTitle()}${names?` ${names.length} ${T('人')}`:''}</h3>${'seat' in g?'':`<small>${word('只有预约过的人，直接到现场报名的不一定在里面。','只有預約過的人，直接到現場報名的不一定在裡面。','Only people who booked. Walk-ins may be missing.','Chỉ gồm người đã đặt chỗ. Người đến trực tiếp có thể không có.')}</small>`}${names?names.length?nameList(names):`<small>${word('还没有人预约，你可以当第一个。','還沒有人預約，你可以當第一個。','Nobody has booked yet. You can be the first.','Chưa ai đặt chỗ. Bạn có thể là người đầu tiên.')}</small>`:`<small>${x?.failed?word('读不到名单，稍后会再试。','讀不到名單，稍後會再試。','The list is not available now. It will try again.','Chưa đọc được danh sách. Sẽ thử lại.'):word('读取中…','讀取中…','Loading…','Đang tải…')}</small>`}`
 }
 function comingRow(g){
   const [cls]=seats()[g.seat],a=g.id&&data&&!signedOut()&&act2(g),sure=a&&armedOn(g,a[0]),mine=g.my||['booked','free','wait'].includes(g.seat),under=whoUnder(g,mine);
   const info=`<div class="hallTime">${when(g.at)}</div><div class="grow"><div class="hallName"><b>${esc(g.name)}</b>${table(g)?`<small>${esc(table(g))}</small>`:''}${mine?mark():''}</div>
     <small>${[g.fee?word('报名费','報名費','Entry','Phí')+' '+fmt(g.fee):'',g.cap?`${g.n}/${g.cap} ${T('人')}`:'',g.w?w(word('候补 {0}','候補 {0}','{0} waiting','Chờ {0}'),g.w):''].filter(Boolean).join(' · ')}</small></div>`;
   if(!a)return btn(`${info}<div class="right"><span class="hallPill ${cls}">${seatText(g)}</span></div>`,'club:hall:'+g.key,'line hallRow'+(mine?' mine':'')+(under?' joined':''))+under;
   return `<div class="line hallRow hallSplit${mine?' mine':''}${under?' joined':''}">${btn(info,'club:hall:'+g.key,'hallInfo')}${btn(`<span class="hallPill ${cls}${sure?' sure':''}">${sending(g)?checking?word('确认中…','確認中…','Checking…','Đang xác nhận…'):word('送出中…','送出中…','Sending…','Đang gửi…'):sure?a[2]:a[1]}</span>`,`club:${a[0]?'book':'unbook'}:${g.id}`,'hallAct'+(booking?' busy':''))}${told&&toldAt===g.id&&!sending(g)?`<small class="gold" role="status">${told}</small>`:''}</div>${under}`
 }
 const played=()=>data&&!signedOut()?Club.read(data.mine,data.rec).filter(g=>g.settled).reverse():[];
 const profit=g=>Number.isFinite(g.payout)&&Number.isFinite(g.spend)?g.payout-g.spend:null;
 const place=g=>g.rank>0&&g.players>0?w(word('第 {0} 名 / {1} 人','第 {0} 名 / {1} 人','#{0} of {1}','Hạng {0}/{1}'),g.rank,g.players):'';
 function playedRow(g){
   const net=profit(g);
   return btn(`<div class="hallTime">${Club.day(g).slice(5).replace('-','/')}${g.start?`<br>${wall(g.start)}`:''}</div><div class="grow"><div class="hallName"><b>${esc(Club.title(g))}</b></div>
     <small>${[w(word('{0} 组','{0} 組','{0} groups','{0} nhóm'),g.groups),place(g)].filter(Boolean).join(' · ')}</small></div><div class="right"><b>${net==null?'—':amt(net)}</b></div>`,'club:mine:'+g.sid,'line hallRow')
 }
 // A picture is fetched once, without the sign-in, and only shown when it really is one.
 const pictures=new Map();
 function picture(v){
   if(!v||!native.clubImage)return '';
   if(!pictures.has(v)){pictures.set(v,'');native.clubImage(v)}
   return pictures.get(v)?`<img class="hallPic" alt="" src="${pictures.get(v)}">`:''
 }
 function gotPicture(v,src){
   if(!pictures.has(v))return;
   pictures.set(v,/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src||'')?src:null);drawHall()
 }
 function boardNews(){
   const h=hall();
   return live?Club.news(live,h?[...h.running,...h.coming].map(g=>g.name):[],now()):[]
 }
 function noticeItem(x){
   const time=[x.day&&!x.every?x.day.slice(5).replace('-','/'):'',x.every==='day'?word('每天','每天','Daily','Hằng ngày'):x.every==='week'?word('每周','每週','Weekly','Hằng tuần'):'',x.at?x.at+(x.to?'–'+x.to:''):''].filter(Boolean).join(' ');
   return `<div>${x.title?`<b>${esc(x.title)}</b>`:''}${time?`<small>${time}</small>`:''}${x.body&&!x.link?`<p>${esc(x.body).replaceAll('\n','<br>')}</p>`:''}${picture(x.pic)}${x.link&&native.clubLink?btn(word('打开','開啟','Open','Mở')+' '+esc(x.host),'club:link:'+x.key,'outline smallbtn'):''}</div>`
 }
 // When a notice is new or was changed, the whole board is shown once, while this tab is being looked at. Only
 // a mark of each one is remembered, on this phone. What already hangs there at the first look counts as known.
 function announce(){
   if(page!=='sessions'||!Array.isArray(live?.board?.pages)||hallLost||document.hidden||booking||armed||!calm())return;
   const known=Vault.notices();
   if(!known)return Vault.keepNotices(Club.news(live,null,now()).map(Club.noticeMark));
   const all=boardNews();
   for(const x of all)picture(x.pic);
   if(all.some(x=>x.pic&&pictures.get(x.pic)===''))return; // A picture is on the way, and brings us back here.
   const show=all.filter(x=>x.title||x.body||x.link||pictures.get(x.pic));
   if(show.every(x=>known.includes(Club.noticeMark(x))))return;
   decisionDialog(word('协会公告更新了','協會公告更新了','Club notices updated','Thông báo CLB đã cập nhật'),'',`<button type="button" class="primary full" id="decline" autofocus>${word('已阅','已閱','OK','Đã xem')}</button>`,false,`<div class="stack hallNews">${show.map(noticeItem).join('')}</div>`)
     .then(()=>{Vault.keepNotices([...known,...show.map(Club.noticeMark)]);settle()})
 }
 function notes(){
   const list=boardNews().filter(x=>x.title||x.body||x.link||picture(x.pic)),mail=data&&!signedOut()?Club.notices(data.mine):[];
   return (mail.length?`<div class="hallHead"><h3>${word('协会给我的通知','協會給我的通知','My messages from the club','Tin nhắn từ CLB')} <span>${mail.length}</span></h3></div><section class="box hallMail">${mail.map(x=>`<div><small>${TS.clock(x.at).slice(5).replace('-','/').replace('T',' ')}</small><b>${esc(x.title)}</b>${x.body?`<small>${esc(x.body)}</small>`:''}</div>`).join('')}</section>`:'')+
     (list.length?`<div class="hallHead"><h3>${word('协会公告','協會公告','Club notices','Thông báo CLB')}</h3></div><section class="box stack hallNews">${list.map(noticeItem).join('')}</section>`:'')
 }
 let allPlayed=false,span='all';
 // The club's own "my record", for a month, a year or everything it keeps.
 function totals(list){
   const today=TS.clock(now()-6*3600000),these=list.filter(g=>span==='all'||Club.day(g).startsWith(today.slice(0,span==='month'?7:4))),paid=these.filter(g=>profit(g)!=null);
   const sum=k=>paid.reduce((n,g)=>n+g[k],0),ranks=these.map(g=>g.rank).filter(n=>n>0),net=sum('payout')-sum('spend');
   return `<div class="hallHead"><h3>${word('我的战绩汇总','我的戰績彙總','My totals','Tổng kết của tôi')}</h3></div><section class="box hallSum">${seg('club:span',span,[['month',word('本月','本月','Month','Tháng')],['year',word('今年','今年','Year','Năm')],['all',word('全部','全部','All','Tất cả')]])}
     ${facts([[word('输赢','輸贏','Result','Kết quả'),paid.length?amt(net):'—'],[word('场次 / 组数','場次 / 組數','Sessions / groups','Ván / nhóm'),these.length+' / '+these.reduce((n,g)=>n+g.groups,0)],[word('花费','花費','Paid','Đã chi'),paid.length?fmt(sum('spend')):'—'],[word('拿回','拿回','Received','Nhận lại'),paid.length?fmt(sum('payout')):'—'],
       [word('最好名次','最好名次','Best place','Hạng cao nhất'),ranks.length?w(word('第 {0} 名','第 {0} 名','#{0}','Hạng {0}'),Math.min(...ranks)):'—'],[word('进前三名','進前三名','Top three','Vào top 3'),ranks.filter(n=>n<=3).length+' '+word('次','次','×','lần')]])}</section>`
 }
 // One button for anyone who has not signed in yet. The page itself also takes new members.
 function join(){
   if(data&&!signedOut())return '';
   const steps=[word('点下面的按钮，填会员编号','點下面的按鈕，填會員編號','Tap the button and type your member number','Bấm nút và nhập số hội viên'),word('把画面上的两个数字给柜台看','把畫面上的兩個數字給櫃檯看','Show the two digits to the desk','Cho quầy xem hai chữ số'),word('确认后自动回到这里，以后不用再登录','確認後自動回到這裡，以後不用再登入','You return here by yourself and stay signed in','Tự quay lại đây và không cần đăng nhập lại')];
   return `<section class="box stack hallJoin"><b>${mark()}${word('把我的场次接进来','把我的場次接進來','Connect my sessions','Kết nối ván của tôi')}</b><small>${word('报名自动开场、结算自动记账，还能直接预约。','報名自動開場、結算自動記帳，還能直接預約。','Entries start a table, results are recorded, and you can book a seat.','Đăng ký tự mở bàn, kết quả tự ghi, và có thể đặt chỗ.')}</small>
     ${signedOut()?`<small class="gold">${word('登录已失效，再登录一次就会继续。','登入已失效，再登入一次就會繼續。','Your sign-in has ended. Sign in once to go on.','Phiên đã hết. Đăng nhập lại để tiếp tục.')}</small>`:''}${status==='wait'?`<small class="gold">${word('等柜台核对那两个数字。','等櫃檯核對那兩個數字。','Waiting for the desk to check the digits.','Đang chờ quầy kiểm tra hai chữ số.')}</small>`:`<ol>${steps.map(x=>`<li>${x}</li>`).join('')}</ol>`}
     ${btn(status==='wait'?word('打开协会页面','開啟協會頁面','Open the club page','Mở trang CLB'):word('登录协会','登入協會','Sign in to the club','Đăng nhập CLB'),'club:open','primary full')}<small>${word('还不是会员，也可以在同一页申请加入。','還不是會員，也可以在同一頁申請加入。','Not a member yet? You can apply on the same page.','Chưa là hội viên? Có thể đăng ký trên cùng trang.')}</small></section>`
 }
 function mine(){
   const list=played();
   if(!data||signedOut())return '';
   if(!list.length)return '';
   const month=TS.clock(now()-6*3600000).slice(0,7),these=list.filter(g=>Club.day(g).startsWith(month)&&profit(g)!=null),sum=k=>these.reduce((n,g)=>n+g[k],0);
   const more=list.length>8&&!allPlayed;
   return `<div class="spread hallHead"><h3>${word('我参加过的','我參加過的','My sessions','Ván của tôi')}</h3><small>${these.length?`${word('本月','本月','This month','Tháng này')} ${these.length} ${word('场','場',these.length===1?'session':'sessions','ván')} · ${amt(sum('payout')-sum('spend'))}`:''}</small></div>
     <section class="day">${(more?list.slice(0,8):list).map(playedRow).join('')}</section>${more?btn(w(word('显示全部 {0} 场','顯示全部 {0} 場','Show all {0}','Xem cả {0} ván'),list.length),'club:more','sub full'):''}${totals(list)}`
 }
 // How old the picture is, in steps of ten seconds so that it does not flicker.
 const age=()=>{
   const s=Math.max(0,Math.floor((Date.now()-hallAt)/10000)*10),m=Math.floor(s/60);
   return !s?word('刚刚更新','剛剛更新','Updated just now','Vừa cập nhật'):m<1?w(word('{0} 秒前更新','{0} 秒前更新','Updated {0} s ago','Cập nhật {0} giây trước'),s):m<60?w(word('{0} 分钟前更新','{0} 分鐘前更新','Updated {0} min ago','Cập nhật {0} phút trước'),m):w(word('{0} 更新','{0} 更新','Updated {0}','Cập nhật {0}'),wall(hallAt))
 };
 function view(){
   setTimeout(askHall);setTimeout(announce);
   setTimeout(()=>{const h=page==='sessions'&&hall();for(const g of h?[...h.running,...h.coming]:[])if(g.n+g.w)askWho(g)});
   shownSteps.clear();
   const h=hall(),on=word('进行中','進行中','On now','Đang diễn ra'),next=word('可预约','可預約','Coming up','Sắp tới');
   const none=text=>`<p class="hallNone">${text}</p>`,odd=(h?.odd||0)+(data&&!signedOut()?Club.unread(data.mine,data.rec):0);
   const stamp=hallLost?word('现在连不上协会','現在連不上協會','Cannot reach the club','Không kết nối được CLB')+(hallAt?' · '+w(word('{0} 的资料','{0} 的資料','as of {0}','lúc {0}'),wall(hallAt)):''):hallAt?'':word('读取中…','讀取中…','Loading…','Đang tải…');
   return `<div class="clubState"><small class="${hallLost?'gold':''}">${[word('TS 淡水','TS 淡水','TS Tamsui','TS Tamsui'),stamp].filter(Boolean).join(' · ')}</small>${hallLost?btn(word('重试','重試','Retry','Thử lại'),'club:again','sub small'):''}${btn(word('协会页面','協會頁面','Club page','Trang CLB'),'club:open','sub small')}</div>
     ${odd?`<div class="vaultCard hallOdd"><small>${w(word('协会页面可能改版了，有 {0} 项读不懂，已跳过。账本没有改动。','協會頁面可能改版了，有 {0} 項讀不懂，已跳過。帳本沒有改動。','The club page may have changed. {0} items were skipped. The ledger is untouched.','Trang CLB có thể đã thay đổi. Đã bỏ qua {0} mục. Sổ không bị đổi.'),odd)}</small></div>`:''}${join()}${data&&!signedOut()?card():''}
     ${h?`<div class="spread hallHead"><h3>${on}${h.running.length?` <span>${h.running.length}</span>`:''}</h3><small data-hall-age>${age()}</small></div>${h.running.length?`<section class="day">${h.running.map(runningRow).join('')}</section>`:none(word('现在没有进行中的场次。','現在沒有進行中的場次。','Nothing is running now.','Hiện không có ván nào.'))}
     <div class="hallHead"><h3>${next}${h.coming.length?` <span>${h.coming.length}</span>`:''}</h3></div>${h.coming.length?`<section class="day">${h.coming.map(comingRow).join('')}</section>`:none(word('协会还没有开放下一场。','協會還沒有開放下一場。','No session has been announced yet.','CLB chưa mở ván tiếp theo.'))}`:hallLost?none(word('稍后会自动再试，也可以打开协会页面看。','稍後會自動再試，也可以開啟協會頁面看。','It will try again by itself. The club page may still open.','Sẽ tự thử lại. Bạn cũng có thể mở trang CLB.')):''}
     ${mine()}${notes()}`
 }
 // ---- One session, in full ----
 const facts=list=>`<div class="hallFacts">${list.filter(Boolean).map(([k,v])=>`<span><small>${k}</small><b>${v}</b></span>`).join('')}</div>`;
 function levelList(g){
   const c=g.running!==undefined&&!('seat' in g)?Club.clock(g,now()):null;let n=0,at=c?now()+c.left*1000:0;
   return g.levels.length?`<h3>${word('盲注','盲注','Blinds','Mức cược')}</h3><ol class="hallLevels">${g.levels.map((l,i)=>{
     const begins=c&&c.state!=='paused'&&i>c.i?wall(at):'';
     if(c&&i>c.i)at+=l.min*60000;
     return `<li class="${c?i<c.i||c.state==='over'?'past':i===c.i?'now':'':''}"><span>${l.brk?'':++n}</span><b>${l.brk?word('休息','休息','Break','Nghỉ'):blinds(l)}</b><small>${c&&i===c.i&&c.state!=='over'?word('现在','現在','Now','Hiện tại'):begins||l.min+' '+T('分钟')}</small></li>`}).join('')}</ol>`:''
 }
 const costs=g=>[g.fee?[word('报名费','報名費','Entry','Phí đăng ký'),fmt(g.fee)]:null,g.fee&&g.adm?[T('行政费'),fmt(g.adm)]:null,g.prize?[word('每组进奖池','每組進獎池','To the pool','Vào quỹ thưởng'),fmt(g.prize)]:null,g.chips?[word('起始码','起始碼','Start stack','Stack đầu'),fmt(g.chips)]:null];
 const clubPage=()=>btn(word('打开协会页面','開啟協會頁面','Open the club page','Mở trang CLB'),'club:open','outline full');
 function runningBody(g){
   const c=Club.clock(g,now());shownSteps.set(g.key,ticks(g).step);
   return `${g.my?`<div class="hallMine">${mark(mineText(g.my))}${g.my.seat?`<small>${esc(g.my.seat)}</small>`:''}</div>`:''}${g.msg?`<small class="gold">${esc(g.msg)}</small>`:''}
     ${facts([c&&[c.state==='on'?w(word('第 {0} 级剩','第 {0} 級剩','Level {0} ends in','Cấp {0} còn'),c.no):states()[c.state],ticking(g,'left')],c&&[word('盲注','盲注','Blinds','Mức cược'),blinds(c.level)],c?.next&&[word('下一级','下一級','Next','Tiếp theo'),blinds(c.next)],
       [word('场上 / 总组数','場上 / 總組數','Playing / groups','Đang chơi / nhóm'),g.inn+' / '+g.groups],c&&g.closeM&&[word('截止买入','截止買入','Late entry closes','Đóng mua vào'),ticking(g,'cut')],c&&g.discM&&[word('时间递减','時間遞減','Shorter levels from','Giảm thời gian từ'),ticking(g,'disc')],c&&[word('已进行','已進行','Running for','Đã đấu'),ticking(g,'gone')],c&&[word('比赛剩余','比賽剩餘','Time left','Còn lại'),ticking(g,'rest')],
       g.chips&&g.inn?[word('平均码量','平均碼量','Average stack','Stack trung bình'),fmt(Math.round(g.groups*g.chips/g.inn))]:null,g.prize&&g.groups?[word('总奖池','總獎池','Prize pool','Tổng quỹ thưởng'),fmt(g.prize*g.groups)]:null,...costs(g)])}
     ${Club.prizes(live,g).map(p=>`<div class="hallPrize"><small>${esc(p.title)}</small>${p.places.map((n,i)=>`<span>${w(word('第 {0} 名','第 {0} 名','#{0}','Hạng {0}'),i+1)} <b>${fmt(n)}</b></span>`).join('')}</div>`).join('')}
     ${g.my&&db.draft?btn(T('继续记录'),'nav:table','primary full'):''}${clubPage()}${whoBody(g)}${levelList(g)}`
 }
 function comingBody(g){
   const minutes=g.levels.reduce((n,l)=>n+l.min,0),on=data&&!signedOut(),go=(k,text,cls='primary full')=>btn(armedOn(g,k==='book')?k==='book'?word('再点一次，确认送出','再點一次，確認送出','Tap again to confirm','Bấm lần nữa để xác nhận'):word('再点一次，确认取消','再點一次，確認取消','Tap again to cancel it','Bấm lần nữa để hủy'):text,'club:'+k+':'+g.id,cls+(armedOn(g,k==='book')?' sure':'')+(booking?' busy':''));
   const book=word('预约位子','預約位子','Book a seat','Đặt chỗ'),off=word('取消预约','取消預約','Cancel booking','Hủy đặt chỗ');
   const acts=!g.id||g.seat==='in'||g.seat==='shut'?'':!on?btn(word('登录协会后预约','登入協會後預約','Sign in to book','Đăng nhập để đặt chỗ'),'club:open','primary full'):
     g.seat==='booked'?go('unbook',off,'outline full'):g.seat==='wait'?go('unbook',word('不排了','不排了','Leave the waiting list','Rời danh sách chờ'),'outline full'):g.seat==='free'?go('book',word('补上这个位子','補上這個位子','Take the seat','Nhận chỗ này'))+go('unbook',word('不排了','不排了','Leave the waiting list','Rời danh sách chờ'),'outline full'):
     g.seat==='full'?go('book',word('排候补','排候補','Join the waiting list','Vào danh sách chờ')):go('book',book);
   const note={in:word('已经报名了，要取消请找柜台。','已經報名了，要取消請找櫃檯。','You are entered. Ask the desk to cancel.','Bạn đã đăng ký. Muốn hủy hãy gặp quầy.'),shut:word('不收预约了，请直接到柜台报名。','不收預約了，請直接到櫃檯報名。','Bookings are closed. Enter at the desk.','Đã ngừng nhận đặt chỗ. Hãy đăng ký tại quầy.'),desk:word('请到柜台报名。','請到櫃檯報名。','Enter at the desk.','Hãy đăng ký tại quầy.')}[g.seat]||word('不用先付钱，到店再跟柜台报名。','不用先付錢，到店再跟櫃檯報名。','Nothing to pay now. Enter at the desk when you arrive.','Chưa cần trả tiền. Đến nơi hãy đăng ký tại quầy.');
   return `<div class="hallMine"><span class="hallPill ${seats()[g.seat][0]}">${seatText(g)}</span></div>
     ${facts([[word('开赛','開賽','Starts','Bắt đầu'),when(g.at)],g.cap?[word('已预约','已預約','Booked','Đã đặt'),g.n+' / '+g.cap]:null,g.w?[word('候补','候補','Waiting','Chờ'),g.w]:null,...costs(g),minutes?[word('比赛时间','比賽時間','Length','Thời lượng'),minutes+' '+T('分钟')]:null,g.closeM?[word('截止买入','截止買入','Late entry closes','Đóng mua vào'),w(word('剩 {0} 分钟时','剩 {0} 分鐘時','{0} min before the end','còn {0} phút'),g.closeM)]:null])}
     ${acts}<small>${note}</small>${told&&toldAt===g.id?`<small class="gold" role="status">${told}</small>`:''}${clubPage()}${whoBody(g)}${levelList(g)}`
 }
 function playedBody(g){
   const net=profit(g),id=Club.marksOf(db)[g.sid],e=db.events.find(e=>e.id===(id||Club.own(g.sid)));
   return `${facts([[word('输赢','輸贏','Result','Kết quả'),net==null?'—':amt(net)],Number.isFinite(g.spend)?[word('花费','花費','Paid','Đã chi'),fmt(g.spend)]:null,Number.isFinite(g.payout)?[word('拿回','拿回','Received','Nhận lại'),fmt(g.payout)]:null,[names().groups,g.groups],place(g)?[word('名次','名次','Place','Thứ hạng'),place(g)]:null,Number.isFinite(g.chips)?[T('结算码量'),fmt(g.chips)]:null,g.start?[word('报名','報名','Entered','Đăng ký'),wall(g.start)]:null,g.end?[word('结算','結算','Settled','Kết toán'),wall(g.end)]:null])}
     ${g.buyins.length>1&&g.buyins.every(Boolean)?`<small>${word('买入时间','買入時間','Buy-in times','Giờ mua vào')} ${g.buyins.map(wall).join(' · ')}</small>`:''}
     ${e?btn(word('看账本里的这一场','看帳本裡的這一場','Open it in the ledger','Mở trong sổ'),'entry:'+e.id,'primary full'):`<small>${word('账本里没有这一场。','帳本裡沒有這一場。','It is not in the ledger.','Không có trong sổ.')}</small>`}${clubPage()}`
 }
 function openHall(key,again=false){
   const [kind,id]=[key.slice(0,1),key.slice(1)],h=hall();
   const g=kind==='m'?played().find(g=>g.sid===id):h&&[...h.running,...h.coming].find(g=>g.key===id);
   if(!g){hallKey='';if(again&&modal.open)modal.close();return again?undefined:toast(word('这一场已经收掉了。','這一場已經收掉了。','This session is gone.','Ván này đã đóng.'))}
   const top=again?modal.scrollTop:0;
   if(!again){told='';disarm()}
   hallKey=key;
   sheet([kind==='m'?Club.title(g):g.name,kind==='m'?Club.day(g).slice(5).replace('-','/'):table(g)].filter(Boolean).join(' · '),`<div class="stack hallSheet">${kind==='m'?playedBody(g):'seat' in g?comingBody(g):runningBody(g)}</div>`);
   modal.scrollTop=top
 }
 const hallOpen=()=>!!hallKey&&modal.open&&!!modal.querySelector('.hallSheet');
 function drawHall(){
   if(page!=='sessions'||document.querySelector('dialog[open]')&&!hallOpen())return;
   const top=root.scrollTop;render();root.scrollTo(0,top);
   if(hallOpen())openHall(hallKey,true)
 }
 function askHall(force=false){
   if(!here()||!native.clubHall||hallBusy||document.hidden||!force&&Date.now()-hallAsked<1000*Club.backoff(25,hallMisses))return;
   hallAsked=Date.now();hallBusy=true;native.clubHall();
   setTimeout(()=>{hallBusy=false},25000)
 }
 function gotHall(raw){
   hallBusy=false;
   let x=null;
   try{x=JSON.parse(raw||'null')}catch{}
   if(x&&typeof x==='object'){
     live=x;hallLost=false;hallMisses=0;hallAt=Date.now();
     // The club's clock decides the countdown, however wrong the phone's own is.
     gap=Number.isFinite(x.now)&&Math.abs(x.now-Date.now())<86400000?x.now-Date.now():0
   }else{hallLost=true;hallMisses++}
   drawHall();ClubTable.draw();
   if(look()?.live?.begin)settle()
 }
 function tick(){
   if(page!=='sessions'||!live||document.hidden)return;
   const h=hall(),all=new Map(h.running.map(g=>[g.key,g]));
   if([...shownSteps].some(([k,step])=>!all.has(k)||ticks(all.get(k)).step!==step))return drawHall();
   for(const node of document.querySelectorAll('[data-hall]')){
     const [key,k]=node.dataset.hall.split(':'),g=all.get(key),text=g&&ticks(g)[k];
     if(text&&node.textContent!==text)node.textContent=text
   }
   const old=document.querySelector('[data-hall-age]'),since=age();
   if(old&&old.textContent!==since)old.textContent=since
 }
 const refusals=()=>({gone:word('这一场已经收掉了。','這一場已經收掉了。','This session is gone.','Ván này đã đóng.'),shut:word('不收预约了，请直接到柜台报名。','不收預約了，請直接到櫃檯報名。','Bookings are closed. Enter at the desk.','Đã ngừng nhận đặt chỗ. Hãy đăng ký tại quầy.'),
   on:word('已经开打了，要报名请找柜台。','已經開打了，要報名請找櫃檯。','It has started. Ask the desk.','Đã bắt đầu. Hãy gặp quầy.'),full:word('晚了一步，位子刚被补走。','晚了一步，位子剛被補走。','Someone just took that seat.','Chỗ vừa có người nhận.'),many:word('候补太多人了，请直接问柜台。','候補太多人了，請直接問櫃檯。','The waiting list is full. Ask the desk.','Danh sách chờ đã đầy. Hãy hỏi quầy.'),
   busy:word('协会现在太忙，请过几分钟再试。','協會現在太忙，請過幾分鐘再試。','The club is busy. Try again in a few minutes.','CLB đang bận. Hãy thử lại sau vài phút.'),closed:word('协会现在不收预约，请问柜台。','協會現在不收預約，請問櫃檯。','The club is not taking bookings now. Ask the desk.','CLB hiện không nhận đặt chỗ. Hãy hỏi quầy.'),taken:word('这个编号在别的手机登录了，请找柜台。','這個編號在別支手機登入了，請找櫃檯。','This number is signed in on another phone. Ask the desk.','Số này đã đăng nhập trên máy khác. Hãy gặp quầy.'),
   here:word('你已经报名了，要取消请找柜台。','你已經報名了，要取消請找櫃檯。','You are entered. Ask the desk to cancel.','Bạn đã đăng ký. Muốn hủy hãy gặp quầy.'),none:word('登录已失效，请重新登录。','登入已失效，請重新登入。','Signed out. Sign in again.','Đã hết phiên. Hãy đăng nhập lại.')});
 // Two taps on the same button. The first only changes its wording, and that wears off by itself.
 function disarm(){clearTimeout(armed?.timer);armed=null}
 function press(on,id){
   const g=hall()?.coming.find(g=>g.id===id);
   if(!g||booking||!native.clubBook)return;
   if(!armedOn(g,on)){
     disarm();told='';
     const mine=armed={id,on,seat:g.seat,at:performance.now()};
     mine.timer=setTimeout(()=>{if(armed===mine){armed=null;drawHall()}},5000);
     return drawHall()
   }
   if(performance.now()-armed.at<350)return; // A quick double tap is still one tap.
   disarm();seat(on,id)
 }
 // A booking leaves the phone only from here.
 function seat(on,id){
   booking=(on?'+':'-')+id;
   told=word('送出中…','送出中…','Sending…','Đang gửi…');toldAt=id;drawHall();native.clubBook(id,on);
   clearTimeout(seatTimer);seatTimer=setTimeout(()=>gotSeat(''),25000)
 }
 function gotSeat(raw){
   if(!booking||checking)return;
   clearTimeout(seatTimer);
   const on=booking[0]==='+',id=booking.slice(1);
   let x=null;
   try{x=JSON.parse(raw||'null')}catch{}
   if(x&&(x.error||x.ok===false)){
     told=refusals()[x.error]||word('协会没有接受，请打开协会页面再试。','協會沒有接受，請開啟協會頁面再試。','The club did not accept it. Try on the club page.','CLB không chấp nhận. Hãy thử trên trang CLB.')+(/^\w{1,24}$/.test(x.error||'')?` (${x.error})`:'');
     return seatDone()
   }
   const bk=x?.bk&&typeof x.bk==='object'?x.bk:null;
   if(bk&&!!bk[id]===on){if(data?.mine)data.mine.bk=bk;return seated(on,id,bk)}
   // No clear answer. The request may still have arrived, so the club's own record decides, not this phone.
   const mine=checking={on,id,tries:0,asked:false};
   told=word('正在向协会确认…','正在向協會確認…','Checking with the club…','Đang xác nhận với CLB…');drawHall();verify();
   setTimeout(()=>{if(checking===mine)unclear()},45000)
 }
 function seated(on,id,bk){
   told=!on?word('预约取消了。','預約取消了。','Booking cancelled.','Đã hủy đặt chỗ.'):(bk||data?.mine?.bk)?.[id]?.w?word('排上候补了，有空位协会会通知你。','排上候補了，有空位協會會通知你。','You are on the waiting list.','Bạn đã vào danh sách chờ.'):word('预约成功。','預約成功。','Booked.','Đã đặt chỗ.');
   seatDone()
 }
 function seatDone(){
   booking='';checking=null;drawHall();
   // Read both again, so the screen shows what the club really has.
   askHall(true);poll(true)
 }
 function unclear(){told=word('没有收到回复，请打开协会页面确认有没有预约到。','沒有收到回覆，請開啟協會頁面確認有沒有預約到。','No answer came back. Check on the club page whether it was booked.','Không có phản hồi. Hãy kiểm tra trên trang CLB.');seatDone()}
 function verify(){
   const c=checking;
   if(!c)return;
   if(!native.clubReady()){told=refusals().none;return seatDone()}
   // A reading already on its way may be older than the request.
   if(busy)return void setTimeout(()=>{if(checking===c)verify()},400);
   c.asked=true;poll(true)
 }
 function checked(s){
   const c=checking,known=s==='on'&&!!data?.mine;
   c.asked=false;
   if(known&&!!data.mine.bk?.[c.id]===c.on)return seated(c.on,c.id);
   if(s!=='none'&&++c.tries<3)return void setTimeout(()=>{if(checking===c)verify()},2500);
   if(s==='none')told=refusals().none;
   else if(!known)return unclear();
   else told=c.on?word('协会那边没有这个预约。要预约请再按一次。','協會那邊沒有這個預約。要預約請再按一次。','The club has no such booking. Tap again to book.','CLB chưa có đặt chỗ này. Hãy bấm lại để đặt.'):word('协会那边还留着这个预约。要取消请再按一次。','協會那邊還留著這個預約。要取消請再按一次。','The club still has this booking. Tap again to cancel.','CLB vẫn còn đặt chỗ này. Hãy bấm lại để hủy.');
   seatDone()
 }
 // Switched off, the bottom bar is the same as on iPhone: hands and players apart. Records go on.
 const tab=()=>here()&&db.sessionsTab!==false;
 const tabRow=()=>`<button type="button" class="setSwitch" role="switch" aria-checked="${tab()}" data-do="club:tab:${tab()?'off':'on'}"><span>${word('显示「场次」页','顯示「場次」頁','Show the Sessions tab','Hiện tab Ván')}<small>${tab()?word('手牌和玩家合并成一页。','手牌和玩家合併成一頁。','Hands and players share one tab.','Ván bài và người chơi dùng chung một tab.'):word('手牌和玩家分开。','手牌和玩家分開。','Hands and players are apart.','Ván bài và người chơi tách riêng.')}</small></span><i></i></button>`;
 return {start,card,panel,handle,review,here,tab,tonight,name,page:view}
})();
